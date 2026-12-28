"""ERP Phase 1 test suite: Clients, Contacts, Deals -> One-Click Project Provisioning,
Contracts, Deliverable Milestones, Change Requests, RBAC, and schema/lockdown invariants.
"""

from pathlib import Path

import pytest
from pydantic import ValidationError

from core.models import Task
from core.tasks import VALID_REF_KINDS, TaskBody
from erp.models import ChangeRequest, Client, ClientContact, Contract, Deal, Milestone
from erp.views import (
    ChangeRequestBody,
    ClientBody,
    ContactBody,
    ContractBody,
    ConvertDealBody,
    DealBody,
    MilestoneBody,
)
from labs.models import Environment, LabsAuditEntry, Project

from .fakes import error_code, make_user, post, sign_in

# ---------------------------------------------------------------------------
# Pure unit tests (run offline without Postgres)
# ---------------------------------------------------------------------------


def test_erp_pydantic_schemas_and_money_validation():
    c = ClientBody(name="Acme Corp", currency="USD", billingEmail="billing@acme.io")
    assert c.currency == "USD"
    assert c.status == "active"

    with pytest.raises(ValidationError):
        ClientBody(name="Acme Corp", currency="BTC")

    d = DealBody(
        clientId="11111111-1111-1111-1111-111111111111",
        title="School Portal Build",
        estimatedValueMinor=250_000_00,
        probability=75,
    )
    assert d.currency == "NGN"
    assert d.stage == "lead"

    with pytest.raises(ValidationError):
        DealBody(
            clientId="11111111-1111-1111-1111-111111111111",
            title="Bad Prob",
            probability=105,
        )

    with pytest.raises(ValidationError):
        DealBody(
            clientId="11111111-1111-1111-1111-111111111111",
            title="Negative Value",
            estimatedValueMinor=-100,
        )

    conv = ConvertDealBody(projectName="Acme Portal", projectId="acme-portal")
    assert conv.project_id == "acme-portal"

    ct = ContactBody(name="Jane Doe", email="jane@acme.io", isPrimary=True)
    assert ct.is_primary is True

    con = ContractBody(
        title="Master Build SOW",
        totalValueMinor=500_000_00,
        billingModel="fixed",
        documentUrl="https://docs.example.com/sow.pdf",
    )
    assert con.status == "active"

    with pytest.raises(ValidationError):
        ContractBody(title="Insecure URL", documentUrl="http://evil.example/sow.pdf")

    ms = MilestoneBody(title="MVP Release", amountMinor=100_000_00)
    assert ms.status == "planned"

    cr = ChangeRequestBody(title="Add SSO", amountMinor=250_000_00, status="sent")
    assert cr.amount_minor == 250_000_00


def test_task_ref_kind_supports_milestone():
    assert "milestone" in VALID_REF_KINDS
    body = TaskBody(
        title="Deliver milestone checklist",
        startDate="2026-05-01",
        refKind="milestone",
        refId="11111111-1111-1111-1111-111111111111",
        refLabel="Phase 1 Delivery",
    )
    assert body.ref_kind == "milestone"


def test_erp_lockdown_migration_covers_all_erp_tables():
    from erp.migrations import __path__ as mig_path

    lockdown_sql = (Path(mig_path[0]) / "0002_lockdown.py").read_text(encoding="utf-8")
    erp_tables = {
        Client._meta.db_table,
        ClientContact._meta.db_table,
        Deal._meta.db_table,
        Contract._meta.db_table,
        Milestone._meta.db_table,
        ChangeRequest._meta.db_table,
    }
    for table in erp_tables:
        assert table in lockdown_sql, f"{table} missing from erp/migrations/0002_lockdown.py"


# ---------------------------------------------------------------------------
# Full Django DB + API RBAC & lifecycle tests
# ---------------------------------------------------------------------------


@pytest.mark.django_db
def test_erp_rbac_hides_commercial_directory_and_financials_from_developers(auth):
    make_user(auth, "owner@legendlabs.dev", labs="owner", two_step=True, name="Owner User")
    make_user(auth, "admin@legendlabs.dev", labs="admin", two_step=True, name="Admin User")
    make_user(auth, "dev@legendlabs.dev", labs="developer", two_step=True, name="Dev User")

    owner = sign_in("labs", "owner@legendlabs.dev")
    admin = sign_in("labs", "admin@legendlabs.dev")
    dev = sign_in("labs", "dev@legendlabs.dev")

    # Developer cannot read or write clients or deals.
    assert error_code(dev.get("/labs/erp/clients")) == "forbidden"
    assert error_code(dev.get("/labs/erp/deals")) == "forbidden"
    assert error_code(post(dev, "/labs/erp/clients", {"name": "Blocked Corp"})) == "forbidden"

    # Admin creates a client, deal, and converts it into a project.
    c_res = post(
        admin,
        "/labs/erp/clients",
        {"name": "Zenith Schools", "currency": "NGN", "billingEmail": "finance@zenith.edu"},
    )
    assert c_res.status_code == 201
    client_id = c_res.json()["id"]

    # Admin cannot remove a client; only Owner can.
    assert error_code(post(admin, f"/labs/erp/clients/{client_id}/remove")) == "forbidden"

    # Create a deal and convert it in one click into a Project + Environments + Contract.
    d_res = post(
        admin,
        "/labs/erp/deals",
        {
            "clientId": client_id,
            "title": "Zenith ERP Rollout",
            "stage": "proposal",
            "billingModel": "fixed",
            "currency": "NGN",
            "estimatedValueMinor": 4_500_000_00,
            "probability": 80,
        },
    )
    assert d_res.status_code == 201
    deal_id = d_res.json()["id"]

    conv = post(
        admin,
        f"/labs/erp/deals/{deal_id}/convert",
        {
            "projectName": "Zenith ERP",
            "projectId": "zenith-erp",
            "contractTitle": "Zenith Master Build SOW",
        },
    )
    assert conv.status_code == 201
    body = conv.json()
    assert body["projectId"] == "zenith-erp"
    assert body["contractId"] is not None

    # Project + Staging + Production environments + Contract created atomically.
    proj = Project.objects.get(id="zenith-erp")
    assert str(proj.client_id) == client_id
    assert Environment.objects.filter(project=proj).count() == 2
    assert Contract.objects.filter(project=proj).count() == 1
    assert Deal.objects.get(id=deal_id).stage == "won"

    # Re-converting the same deal returns 409 conflict.
    dup = post(
        admin,
        f"/labs/erp/deals/{deal_id}/convert",
        {"projectId": "zenith-dup", "projectName": "Duplicate"},
    )
    assert dup.status_code == 409

    # Add a milestone and change request with money amounts.
    ms_res = post(
        admin,
        "/labs/erp/projects/zenith-erp/milestones",
        {"title": "Phase 1 Delivery", "amountMinor": 1_500_000_00, "status": "in_progress"},
    )
    assert ms_res.status_code == 201
    ms_id = ms_res.json()["id"]

    cr_res = post(
        admin,
        "/labs/erp/projects/zenith-erp/change-requests",
        {"title": "Biometric attendance module", "amountMinor": 350_000_00, "status": "approved"},
    )
    assert cr_res.status_code == 201

    # Link a team task to that milestone and confirm task count rolls up.
    Task.objects.create(
        app="labs",
        title="Build fee ledger UI",
        start_date="2026-05-01",
        status="done",
        priority="high",
        project_id="zenith-erp",
        ref_kind="milestone",
        ref_id=ms_id,
        ref_label="Phase 1 Delivery",
        approval="approved",
    )

    # Admin sees full financials.
    adm_view = admin.get("/labs/erp/projects/zenith-erp").json()
    assert adm_view["canManage"] is True
    assert len(adm_view["contracts"]) == 1
    assert adm_view["milestones"][0]["amountMinor"] == 1_500_000_00
    assert adm_view["milestones"][0]["tasksTotal"] == 1
    assert adm_view["milestones"][0]["tasksDone"] == 1
    assert adm_view["changeRequests"][0]["amountMinor"] == 350_000_00

    # Developer sees deliverables & due dates ONLY — zero contracts, change requests, or money.
    dev_view = dev.get("/labs/erp/projects/zenith-erp").json()
    assert dev_view["canManage"] is False
    assert dev_view["contracts"] == []
    assert dev_view["changeRequests"] == []
    assert dev_view["milestones"][0]["title"] == "Phase 1 Delivery"
    assert dev_view["milestones"][0]["amountMinor"] is None
    assert dev_view["milestones"][0]["tasksDone"] == 1

    # Owner can remove the client (audit trail recorded).
    assert post(owner, f"/labs/erp/clients/{client_id}/remove").status_code == 200
    assert not Client.objects.filter(id=client_id).exists()
    assert LabsAuditEntry.objects.filter(action__icontains="Zenith").count() >= 4
