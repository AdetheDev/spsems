"""Institutions, setup codes, the overview, and managing the console team."""

import pytest

from console.institutions import hash_setup_code
from console.models import ConsoleAuditEntry, ConsoleMember, Institution, SetupCode, SupportRequest
from core.models import AppSession

from .fakes import GOOD_CODE, error_code, make_user, post, sign_in

pytestmark = pytest.mark.django_db


@pytest.fixture
def team(auth):
    make_user(auth, "lead@spsems.ng", console="team_lead", two_step=True, name="Lola Lead")
    make_user(auth, "help@spsems.ng", console="support", two_step=True, name="Sam Support")
    return sign_in("console", "lead@spsems.ng"), sign_in("console", "help@spsems.ng")


class TestInstitutionsAndCodes:
    def test_team_leads_add_institutions_and_support_cannot(self, team):
        lead, support = team
        body = {"name": "University of Ibadan", "shortName": "ui"}
        assert error_code(post(support, "/console/institutions", body)) == "forbidden"
        res = post(lead, "/console/institutions", body)
        assert res.status_code == 201 and res.json()["institution"]["shortName"] == "UI"
        assert (
            error_code(post(lead, "/console/institutions", {**body, "shortName": "Ui"})) == "already_exists"
        )
        [row] = support.get("/console/institutions").json()["institutions"]
        assert row["name"] == "University of Ibadan" and row["openSupport"] == 0

    def test_setup_codes_are_shown_once_stored_hashed_and_revocable(self, team):
        lead, support = team
        inst = Institution.objects.create(name="University of Lagos", short_name="UNILAG")
        assert (
            error_code(post(support, "/console/setup-codes", {"institutionId": str(inst.id)})) == "forbidden"
        )

        res = post(lead, "/console/setup-codes", {"institutionId": str(inst.id)}).json()
        code, issued = res["code"], res["setupCode"]
        assert issued["status"] == "active" and code.endswith(issued["lastFour"])
        stored = SetupCode.objects.get()
        assert stored.code_hash == hash_setup_code(code) and code not in stored.code_hash
        listed = support.get("/console/setup-codes").json()["setupCodes"]
        assert "code" not in listed[0] and listed[0]["institutionName"] == "University of Lagos"

        url = f"/console/setup-codes/{issued['id']}/revoke"
        assert post(lead, url).json()["setupCode"]["status"] == "revoked"
        assert error_code(post(lead, url)) == "not_active"
        detail = support.get(f"/console/institutions/{inst.id}").json()
        assert detail["setupCodes"][0]["status"] == "revoked"
        actions = list(ConsoleAuditEntry.objects.values_list("action", flat=True))
        assert "Issued a setup code" in actions and "Revoked a setup code" in actions

    def test_overview_counts(self, team):
        lead, _ = team
        inst = Institution.objects.create(name="University of Lagos", short_name="UNILAG")
        SupportRequest.objects.create(institution=inst, subject="Help")
        SupportRequest.objects.create(institution=inst, subject="Done", status="solved")
        data = lead.get("/console/overview").json()
        assert data["support"] == {"open": 1, "unassigned": 1, "mine": 0}
        assert data["institutions"] == 1 and data["team"] == {"size": 2, "withoutTwoStep": 0}


class TestTeam:
    def test_invite_and_change_roles_but_keep_a_team_lead(self, team, auth):
        lead, support = team
        body = {"name": "New Person", "email": "new@spsems.ng", "role": "support"}
        assert error_code(post(support, "/console/invites", body)) == "forbidden"
        assert post(lead, "/console/invites", body).json() == {"ok": True, "emailSent": True}
        assert error_code(post(lead, "/console/invites", body)) == "already_member"

        lead_id = str(ConsoleMember.objects.get(name="Lola Lead").user_id)
        help_id = str(ConsoleMember.objects.get(name="Sam Support").user_id)
        assert error_code(post(lead, f"/console/team/{lead_id}/role", {"role": "support"})) == "invalid_input"
        assert post(lead, f"/console/team/{help_id}/role", {"role": "team_lead"}).status_code == 200
        assert post(lead, f"/console/team/{help_id}/role", {"role": "support"}).status_code == 200

        assert post(lead, f"/console/team/{help_id}/remove").status_code == 200
        assert not AppSession.objects.filter(user_id=help_id).exists()
        assert error_code(support.get("/console/me")) == "signed_out"

    def test_access_requests_from_the_no_access_screen(self, team, auth):
        lead, _ = team
        make_user(auth, "visitor@spsems.ng", two_step=True, name="Vic Visitor")
        visitor = sign_in("console", "visitor@spsems.ng")
        assert post(visitor, "/console/access-requests").status_code == 201
        assert error_code(post(visitor, "/console/access-requests")) == "already_requested"

        [waiting] = lead.get("/console/access-requests").json()["waiting"]
        assert waiting["name"] == "Vic Visitor"
        url = f"/console/access-requests/{waiting['id']}/decision"
        assert post(lead, url, {"outcome": "approved"}).status_code == 200
        assert error_code(post(lead, url, {"outcome": "declined"})) == "already_decided"
        # Approved, but the console still wants their second step before anything else.
        assert error_code(visitor.get("/console/me")) == "mfa_required"
        assert post(visitor, "/console/auth/verify", {"code": GOOD_CODE}).status_code == 200
        assert visitor.get("/console/me").json()["role"] == "support"
