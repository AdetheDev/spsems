"""ERP Phase 4 test suite: Assets & Renewals, SLA Uptime Compliance, One-Click Offboarding,
Isolated Client Portal (token hashing, milestone sign-off, CR decisions, revocation), and RLS lockdown.
"""

from datetime import timedelta
from pathlib import Path

import pytest
from django.utils import timezone
from pydantic import ValidationError

from core.models import AppSession, DeviceNotificationToken, Task
from erp.models import AssetLicense, ChangeRequest, ClientPortalLink, Milestone, SlaPolicy
from erp.phase4_views import AssetBody, PortalLinkCreateBody, SlaPolicyBody, _token_hash
from labs.models import Environment, LabsMember, Project, ProjectMember, UptimeCheck

from .fakes import client as anon_client
from .fakes import error_code, make_user, post, sign_in

# ---------------------------------------------------------------------------
# Pure unit tests (run offline without Postgres)
# ---------------------------------------------------------------------------


def test_phase4_pydantic_validation_and_token_hash():
    a = AssetBody(name="MacBook Pro M3", kind="hardware", currency="USD", costMinor=2500_00)
    assert a.status == "active"

    pol = SlaPolicyBody(
        priority="urgent", firstResponseMinutes=30, resolutionMinutes=120, uptimeTargetBps=9990
    )
    assert pol.uptime_target_bps == 9990

    with pytest.raises(ValidationError):
        SlaPolicyBody(priority="high", firstResponseMinutes=120, resolutionMinutes=60)

    pl = PortalLinkCreateBody(label="Executive View", expiresInDays=60)
    assert pl.expires_in_days == 60

    h1 = _token_hash("sample-secret-token")
    assert len(h1) == 64
    assert h1 == _token_hash("sample-secret-token")


def test_phase4_lockdown_migration_covers_all_phase4_tables():
    from erp.migrations import __path__ as mig_path

    lockdown_sql = (Path(mig_path[0]) / "0008_phase4_lockdown.py").read_text(encoding="utf-8")
    for model in (SlaPolicy, AssetLicense, ClientPortalLink):
        table = model._meta.db_table
        assert table in lockdown_sql, f"{table} missing from erp/migrations/0008_phase4_lockdown.py"


# ---------------------------------------------------------------------------
# Full Django DB + API RBAC, SLA, Assets, Offboarding & Client Portal tests
# ---------------------------------------------------------------------------


@pytest.mark.django_db
def test_phase4_sla_assets_offboarding_and_client_portal(auth):
    owner_u = make_user(auth, "owner@legendlabs.dev", labs="owner", two_step=True, name="Owner User")
    admin_u = make_user(auth, "admin@legendlabs.dev", labs="admin", two_step=True, name="Admin PM")
    dev_u = make_user(auth, "dev@legendlabs.dev", labs="developer", two_step=True, name="Departing Dev")

    owner = sign_in("labs", "owner@legendlabs.dev")
    admin = sign_in("labs", "admin@legendlabs.dev")
    dev = sign_in("labs", "dev@legendlabs.dev")

    # Developer blocked from assets & offboarding; Admin blocked from offboarding.
    assert error_code(dev.get("/labs/erp/assets")) == "forbidden"
    assert error_code(dev.get("/labs/erp/offboarding")) == "forbidden"
    assert error_code(admin.get("/labs/erp/offboarding")) == "forbidden"

    # Setup client, project, environment, uptime checks, milestone, and change request.
    c_res = post(owner, "/labs/erp/clients", {"name": "Atlas Logistics", "currency": "USD"})
    client_id = c_res.json()["id"]
    client_slug = c_res.json()["slug"]
    proj = Project.objects.create(id="atlas-web", name="Atlas Web", client_id=client_id)
    ProjectMember.objects.create(project=proj, member_id=dev_u.id)
    env = Environment.objects.create(id="atlas-prod", project=proj, name="Production", kind="production")
    for _ in range(9):
        UptimeCheck.objects.create(environment=env, up=True, status_code=200, ms=120)
    UptimeCheck.objects.create(environment=env, up=False, status_code=503, ms=500)

    # Set SLA target (99.50%) -> 90% actual uptime is "breached".
    assert (
        post(
            admin,
            "/labs/erp/projects/atlas-web/sla",
            {
                "priority": "high",
                "firstResponseMinutes": 30,
                "resolutionMinutes": 180,
                "uptimeTargetBps": 9950,
            },
        ).status_code
        == 200
    )
    sla = admin.get("/labs/erp/projects/atlas-web/sla").json()
    assert sla["uptimePct"] == 90.0
    assert sla["verdict"] == "breached"

    # Issue a client portal link and verify external sign-off + revocation.
    ms = Milestone.objects.create(project=proj, title="Beta Launch", status=Milestone.Status.CLIENT_REVIEW)
    cr = ChangeRequest.objects.create(
        project=proj,
        title="SMS Alerts",
        amount_minor=500_00,
        currency="USD",
        status=ChangeRequest.Status.SENT,
    )
    link_res = post(owner, f"/labs/erp/clients/{client_id}/portal-links", {"label": "Atlas Exec"})
    assert link_res.status_code == 201
    token = link_res.json()["token"]
    link_id = link_res.json()["id"]

    # Missing/bad token rejected cleanly.
    ext = anon_client("labs")
    assert ext.get(f"/labs/erp/portal/{client_slug}").status_code == 401
    bad_hdr = {"X-Client-Portal-Token": "wrong-token-value-123456"}
    assert ext.get(f"/labs/erp/portal/{client_slug}", headers=bad_hdr).status_code == 401

    # Valid token returns isolated portal payload & allows milestone sign-off + CR approval.
    hdr = {"X-Client-Portal-Token": token}
    portal = ext.get(f"/labs/erp/portal/{client_slug}", headers=hdr)
    assert portal.status_code == 200
    assert portal.json()["client"]["name"] == "Atlas Logistics"
    assert portal.json()["projects"][0]["sla"]["uptimePct"] == 90.0

    assert (
        post(
            ext,
            f"/labs/erp/portal/{client_slug}/milestones/{ms.id}/approve",
            {"signerName": "Chief Ops"},
            headers=hdr,
        ).status_code
        == 200
    )
    assert Milestone.objects.get(id=ms.id).status == Milestone.Status.APPROVED

    assert (
        post(
            ext,
            f"/labs/erp/portal/{client_slug}/change-requests/{cr.id}/decide",
            {"signerName": "Chief Ops", "outcome": "approved"},
            headers=hdr,
        ).status_code
        == 200
    )
    assert ChangeRequest.objects.get(id=cr.id).status == ChangeRequest.Status.APPROVED

    # Revoking portal link blocks subsequent access immediately.
    assert post(owner, f"/labs/erp/portal-links/{link_id}/revoke").status_code == 200
    assert ext.get(f"/labs/erp/portal/{client_slug}", headers=hdr).status_code == 401

    # Assign an asset, open task, and device token to Departing Dev, then execute One-Click Offboarding.
    AssetLicense.objects.create(
        kind="hardware",
        name="MacBook Pro 14",
        assigned_member_id=dev_u.id,
        renewal_date=(timezone.localdate() + timedelta(days=10)),
        status="active",
    )
    Task.objects.create(
        app="labs",
        assignee_id=dev_u.id,
        assignee_name="Departing Dev",
        title="Finish handoff docs",
        start_date=timezone.localdate(),
        status="in_progress",
        approval="approved",
    )
    DeviceNotificationToken.objects.create(
        registered_app="labs",
        user_id=dev_u.id,
        token_hash="0" * 64,
        expires_at=timezone.now() + timedelta(days=7),
    )

    ob = post(
        owner,
        f"/labs/erp/offboarding/{dev_u.id}/execute",
        {"reassignToId": str(admin_u.id), "reclaimAssets": True},
    )
    assert ob.status_code == 200
    ob_data = ob.json()
    assert ob_data["tasksReassigned"] == 1
    assert ob_data["assetsReclaimed"] == 1
    assert ob_data["tokensRevoked"] == 1
    assert not LabsMember.objects.filter(user_id=dev_u.id).exists()
    assert AppSession.objects.filter(app="labs", user_id=dev_u.id).count() == 0
    assert AssetLicense.objects.get(name="MacBook Pro 14").status == AssetLicense.Status.RECLAIMED
    assert Task.objects.get(title="Finish handoff docs").assignee_id == admin_u.id
    assert LabsMember.objects.filter(user_id=owner_u.id).exists()
