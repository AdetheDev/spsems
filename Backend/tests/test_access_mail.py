"""Access requests email the people who decide at once, and the person who asked once decided."""

import pytest
from django.core import mail

from labs.models import Settings

from .fakes import make_user, post, sign_in

pytestmark = pytest.mark.django_db


def test_labs_requests_and_decisions_are_emailed(auth):
    Settings.objects.update(allowed_email_domain="legendlabs.dev")
    make_user(auth, "owner@legendlabs.dev", labs="owner", two_step=True, name="Tobi Owner")
    make_user(auth, "admin@legendlabs.dev", labs="admin", name="Ade Admin")
    make_user(auth, "dev@legendlabs.dev", labs="developer", name="Dami Dev")
    make_user(auth, "visitor@legendlabs.dev", name="Vic Visitor")
    visitor = sign_in("labs", "visitor@legendlabs.dev")
    assert visitor.get("/labs/access-requests/mine").json() == {"status": None, "isMember": False}

    assert post(visitor, "/labs/access-requests", {"role": "developer"}).status_code == 201
    [asked] = mail.outbox
    assert sorted(asked.bcc) == ["admin@legendlabs.dev", "owner@legendlabs.dev"]
    assert asked.subject == "[Legend Labs] Vic Visitor asked for Developer access"
    assert "visitor@legendlabs.dev" in asked.body and "http://localhost:3000/access-requests" in asked.body
    assert visitor.get("/labs/access-requests/mine").json()["status"] == "waiting"

    owner = sign_in("labs", "owner@legendlabs.dev")
    [waiting] = owner.get("/labs/access-requests").json()["waiting"]
    assert (
        post(owner, f"/labs/access-requests/{waiting['id']}/decision", {"outcome": "approved"}).status_code
        == 200
    )
    decided = mail.outbox[1]
    assert decided.bcc == ["visitor@legendlabs.dev"]
    assert "approved as Developer" in decided.body and "http://localhost:3000/sign-in" in decided.body
    assert visitor.get("/labs/access-requests/mine").json() == {"status": "approved", "isMember": True}


def test_console_requests_and_declines_are_emailed(auth):
    make_user(auth, "lead@spsems.ng", console="team_lead", two_step=True, name="Lola Lead")
    make_user(auth, "help@spsems.ng", console="support", two_step=True, name="Sam Support")
    make_user(auth, "visitor@spsems.ng", name="Vic Visitor")
    # Asking works before two-step is set up (the console's no-access screen).
    visitor = sign_in("console", "visitor@spsems.ng", finish_two_step=False)
    assert post(visitor, "/console/access-requests").status_code == 201
    [asked] = mail.outbox
    assert asked.bcc == ["lead@spsems.ng"]  # Team leads only.
    assert "http://localhost:3001/team" in asked.body

    lead = sign_in("console", "lead@spsems.ng")
    [waiting] = lead.get("/console/access-requests").json()["waiting"]
    assert (
        post(lead, f"/console/access-requests/{waiting['id']}/decision", {"outcome": "declined"}).status_code
        == 200
    )
    declined = mail.outbox[1]
    assert declined.bcc == ["visitor@spsems.ng"] and "declined" in declined.subject
    assert visitor.get("/console/access-requests/mine").json() == {"status": "declined", "isMember": False}
