"""One sign-in for both apps, and the account actions."""

import pytest

from core.models import AppSession, Handoff, RecoveryCode

from .fakes import GOOD_CODE, client, error_code, make_user, post, sign_in

pytestmark = pytest.mark.django_db


def hand_off(from_client, to_app: str):
    """Starts a handoff and redeems it in a fresh client for `to_app`, as the browser would."""
    from_app = "labs" if to_app == "console" else "console"
    res = post(from_client, f"/{from_app}/auth/handoff", {"to": to_app})
    assert res.status_code == 200, res.content
    url = res.json()["url"]
    code = url.split("#code=", 1)[1]
    target = client(to_app)
    return target, post(target, f"/{to_app}/auth/handoff/redeem", {"code": code}), url


class TestHandoff:
    def test_two_step_done_in_labs_carries_over_to_the_console(self, auth):
        make_user(auth, "lead@spsems.ng", console="team_lead", labs="owner", two_step=True)
        labs = sign_in("labs", "lead@spsems.ng")
        assert labs.get("/labs/me").json()["consoleAccess"] is True

        console, res, url = hand_off(labs, "console")
        assert url.startswith("http://localhost:3001/handoff#code=")
        assert res.json() == {"next": "done"}
        assert console.get("/console/me").json()["labsAccess"] is True
        assert console.get("/console/auth/session").json()["twoStep"]["done"] is True
        # A separate session for each app.
        assert AppSession.objects.filter(app="console").count() == 1
        assert AppSession.objects.filter(app="labs").count() == 1

    def test_without_two_step_the_console_still_asks_for_it(self, auth):
        make_user(auth, "dev@spsems.ng", console="support", labs="developer")
        labs = sign_in("labs", "dev@spsems.ng")
        console, res, _ = hand_off(labs, "console")
        assert res.json() == {"next": "enroll"}
        assert error_code(console.get("/console/me")) == "mfa_required"

    def test_codes_work_once_for_their_own_app_only(self, auth):
        make_user(auth, "lead@spsems.ng", console="team_lead", labs="owner", two_step=True)
        labs = sign_in("labs", "lead@spsems.ng")
        code = post(labs, "/labs/auth/handoff", {"to": "console"}).json()["url"].split("#code=")[1]
        assert error_code(post(client("labs"), "/labs/auth/handoff/redeem", {"code": code})) == "link_invalid"
        assert post(client("console"), "/console/auth/handoff/redeem", {"code": code}).status_code == 200
        assert (
            error_code(post(client("console"), "/console/auth/handoff/redeem", {"code": code}))
            == "link_invalid"
        )
        assert not Handoff.objects.filter(code_hash=code).exists()  # only the hash is stored

    def test_people_not_on_the_other_team_cannot_hand_off(self, auth):
        make_user(auth, "dev@spsems.ng", labs="developer")
        labs = sign_in("labs", "dev@spsems.ng")
        assert labs.get("/labs/me").json()["consoleAccess"] is False
        assert error_code(post(labs, "/labs/auth/handoff", {"to": "console"})) == "no_access"
        assert error_code(post(labs, "/labs/auth/handoff", {"to": "labs"})) == "invalid_input"

    def test_a_half_finished_sign_in_cannot_hand_off(self, auth):
        make_user(auth, "lead@spsems.ng", console="team_lead", labs="owner", two_step=True)
        labs = sign_in("labs", "lead@spsems.ng", finish_two_step=False)
        assert error_code(post(labs, "/labs/auth/handoff", {"to": "console"})) == "mfa_required"


class TestAccount:
    def test_new_recovery_codes_need_a_current_code(self, auth):
        make_user(auth, "lead@spsems.ng", console="team_lead", two_step=True)
        c = sign_in("console", "lead@spsems.ng")
        assert c.get("/console/auth/session").json()["twoStep"]["enrolled"] is True
        assert (
            error_code(post(c, "/console/auth/two-step/recovery-codes", {"code": "000000"})) == "invalid_code"
        )
        codes = post(c, "/console/auth/two-step/recovery-codes", {"code": GOOD_CODE}).json()["recoveryCodes"]
        assert len(codes) == 10 and RecoveryCode.objects.count() == 10
        assert c.get("/console/auth/session").json()["twoStep"]["recoveryCodesLeft"] == 10

    def test_sign_out_everywhere_ends_every_session_in_both_apps(self, auth):
        make_user(auth, "lead@spsems.ng", console="team_lead", labs="owner", two_step=True)
        console = sign_in("console", "lead@spsems.ng")
        labs = sign_in("labs", "lead@spsems.ng")
        assert post(console, "/console/auth/sign-out-everywhere").status_code == 204
        assert not AppSession.objects.exists()
        assert error_code(labs.get("/labs/me")) == "signed_out"
        assert "global" in {scope for _, scope in auth.signed_out}
