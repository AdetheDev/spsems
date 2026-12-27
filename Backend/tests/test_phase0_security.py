"""Phase 0 security & reliability regression suite (onboarding, 2FA, device tokens, RBAC, SSRF, messaging)."""

from datetime import timedelta

import pytest
from django.utils import timezone

from core.models import AppSession, ChannelMessage, DeviceNotificationToken, MessageChannel
from labs.models import AccessRequest, LabsMember, Project, Settings
from labs.uptime import address_problem

from .fakes import GOOD_CODE, PASSWORD, client, error_code, make_user, post, sign_in


def test_uptime_rejects_non_443_ports_and_private_ips(monkeypatch):
    monkeypatch.setattr(
        "labs.uptime.resolve",
        lambda host, port, proto=0: [(0, 0, 0, "", ("93.184.216.34", 443))],
    )
    assert address_problem("https://example.com") is None
    assert address_problem("https://example.com:443/health") is None
    assert address_problem("https://example.com:8443") is not None

    monkeypatch.setattr(
        "labs.uptime.resolve",
        lambda host, port, proto=0: [(0, 0, 0, "", ("127.0.0.1", 443))],
    )
    assert address_problem("https://rebind.example") is not None


@pytest.mark.django_db
def test_self_onboarding_requires_allowed_domain_owner_approval_and_no_pre_mfa_device_token(auth):
    Settings.objects.update(allowed_email_domain="legendlabs.dev")
    Project.objects.create(id="secret-proj", name="Secret Internal Project")

    anon = client("labs")
    opts = anon.get("/labs/auth/register/options")
    assert opts.status_code == 200
    assert "projects" not in opts.json()
    assert opts.json()["allowedEmailDomain"] == "legendlabs.dev"

    # External email rejected cleanly.
    bad = post(
        anon,
        "/labs/auth/register",
        {"name": "Outside Actor", "email": "attacker@gmail.com", "password": PASSWORD},
    )
    assert bad.status_code == 403 and error_code(bad) == "domain_not_allowed"

    # Company-domain email creates a pending AccessRequest (NOT a LabsMember) and returns NO deviceToken.
    res = post(
        anon,
        "/labs/auth/register",
        {"name": "New Dev", "email": "newdev@legendlabs.dev", "password": PASSWORD},
    )
    assert res.status_code == 201
    payload = res.json()
    assert "deviceToken" not in payload
    assert payload["pendingApproval"] is True
    assert not LabsMember.objects.filter(name="New Dev").exists()
    assert AccessRequest.objects.filter(email="newdev@legendlabs.dev", status="waiting").exists()

    # Abandoning TOTP and signing in cannot enter Labs (still no-access until Owner approves).
    res2 = post(
        client("labs"),
        "/labs/auth/sign-in",
        {"email": "newdev@legendlabs.dev", "password": PASSWORD},
    )
    assert res2.status_code == 200 and res2.json() == {"next": "no-access"}
    assert "token" not in res2.content.decode()


@pytest.mark.django_db
def test_mfa_required_member_cannot_bypass_two_step_on_sign_in(auth):
    user = make_user(auth, "strict@legendlabs.dev", labs="developer", two_step=False, name="Strict Dev")
    LabsMember.objects.filter(user_id=user.id).update(mfa_required=True)

    c = client("labs")
    res = post(c, "/labs/auth/sign-in", {"email": "strict@legendlabs.dev", "password": PASSWORD})
    assert res.status_code == 200 and res.json() == {"next": "enroll"}
    assert error_code(c.get("/labs/me")) == "mfa_required"


@pytest.mark.django_db
def test_device_token_ttl_revocation_and_refresh_only_sign_out(auth):
    make_user(auth, "owner@legendlabs.dev", labs="owner", two_step=True, name="Tobi Owner")
    c = sign_in("labs", "owner@legendlabs.dev")

    # Device token is strictly opt-in via authenticated POST /labs/notifications/device.
    reg = post(c, "/labs/notifications/device", {"deviceLabel": "QA Phone"})
    assert reg.status_code == 201
    dev_token = reg.json()["deviceToken"]

    # Works while valid.
    hdrs = {"X-Device-Notification-Token": dev_token}
    feed_ok = client("labs").get("/labs/notifications/device-feed", headers=hdrs)
    assert feed_ok.status_code == 200

    # Expired token is rejected and pruned.
    DeviceNotificationToken.objects.update(expires_at=timezone.now() - timedelta(minutes=1))
    feed_exp = client("labs").get("/labs/notifications/device-feed", headers=hdrs)
    assert feed_exp.status_code == 401
    assert DeviceNotificationToken.objects.count() == 0

    # Re-register and confirm sign-out-everywhere revokes device tokens too.
    reg2 = post(c, "/labs/notifications/device", {"deviceLabel": "QA Phone 2"})
    tok2 = reg2.json()["deviceToken"]
    assert post(c, "/labs/auth/sign-out-everywhere").status_code == 204
    assert DeviceNotificationToken.objects.count() == 0
    assert (
        client("labs")
        .get("/labs/notifications/device-feed", headers={"X-Device-Notification-Token": tok2})
        .status_code
        == 401
    )

    # Refresh-only sign-out (expired/missing access cookie) still revokes AppSession.
    c2 = sign_in("labs", "owner@legendlabs.dev")
    assert AppSession.objects.count() == 1
    del c2.cookies["labs_at"]
    assert post(c2, "/labs/auth/sign-out").status_code == 204
    assert AppSession.objects.count() == 0


@pytest.mark.django_db
def test_messaging_returns_newest_200_and_enforces_status_rbac(auth):
    owner_u = make_user(auth, "owner@legendlabs.dev", labs="owner", two_step=True, name="Tobi Owner")
    make_user(auth, "dev@legendlabs.dev", labs="developer", two_step=True, name="Dami Dev")
    owner = sign_in("labs", "owner@legendlabs.dev")
    dev = sign_in("labs", "dev@legendlabs.dev")

    created = post(
        owner,
        "/labs/messages/channels",
        {"pipeline": "support", "title": "Production outage"},
    )
    assert created.status_code == 201
    ch_id = created.json()["id"]
    ch = MessageChannel.objects.get(id=ch_id)

    # Non-creator developer cannot resolve/close an owner-opened support thread.
    status_url = f"/labs/messages/channels/{ch_id}/status"
    assert error_code(post(dev, status_url, {"status": "resolved"})) == "forbidden"
    assert post(owner, status_url, {"status": "resolved"}).status_code == 200

    # Insert 205 messages and verify channel_detail returns the newest 200 (ending with #205).
    base = timezone.now() - timedelta(minutes=300)
    ChannelMessage.objects.bulk_create(
        [
            ChannelMessage(
                channel=ch,
                sender_id=owner_u.id,
                sender_name="Tobi Owner",
                body=f"msg-{i}",
                sent_at=base + timedelta(minutes=i),
            )
            for i in range(1, 206)
        ]
    )
    detail = owner.get(f"/labs/messages/channels/{ch_id}").json()
    assert len(detail["messages"]) == 200
    assert detail["messages"][0]["body"] == "msg-6"
    assert detail["messages"][-1]["body"] == "msg-205"


@pytest.mark.django_db
def test_console_audit_log_restricted_to_leads(auth):
    make_user(auth, "lead@spsems.ng", console="team_lead", two_step=True, name="Lola Lead")
    make_user(auth, "help@spsems.ng", console="support", two_step=True, name="Sam Support")
    lead = sign_in("console", "lead@spsems.ng")
    helper = sign_in("console", "help@spsems.ng")
    assert lead.get("/console/audit-log").status_code == 200
    assert error_code(helper.get("/console/audit-log")) == "forbidden"
    assert GOOD_CODE == "123456"
