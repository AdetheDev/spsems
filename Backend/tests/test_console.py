from datetime import timedelta

import pytest
from django.test import Client
from django.utils import timezone

from console.models import ConsoleAuditEntry, Institution, SupportMessage, SupportRequest
from core.models import AppSession, MfaFactor, RecoveryCode

from .fakes import GOOD_CODE, PASSWORD, client, error_code, make_user, post, sign_in

pytestmark = pytest.mark.django_db


class TestSignIn:
    def test_wrong_password_does_not_reveal_the_account(self, auth):
        make_user(auth, "lead@spsems.ng", console="team_lead")
        c = client("console")
        wrong = post(c, "/console/auth/sign-in", {"email": "lead@spsems.ng", "password": "nope"})
        missing = post(c, "/console/auth/sign-in", {"email": "ghost@spsems.ng", "password": "nope"})
        assert wrong.status_code == missing.status_code == 401
        assert wrong.json() == missing.json()
        assert error_code(wrong) == "invalid_credentials"

    def test_sets_strict_httponly_cookies_and_requires_the_second_step(self, auth):
        make_user(auth, "lead@spsems.ng", console="team_lead", two_step=True)
        c = client("console")
        res = post(c, "/console/auth/sign-in", {"email": " Lead@SPSEMS.ng ", "password": PASSWORD})
        assert res.json() == {"next": "verify"}
        for name in ("console_at", "console_rt"):
            cookie = res.cookies[name]
            assert cookie["httponly"] and cookie["samesite"] == "Strict" and cookie["path"] == "/"
        assert "token" not in res.content.decode()

        assert error_code(c.get("/console/me")) == "mfa_required"
        assert error_code(post(c, "/console/auth/verify", {"code": "000000"})) == "invalid_code"
        assert post(c, "/console/auth/verify", {"code": GOOD_CODE}).json() == {"next": "done"}
        assert c.get("/console/me").json()["name"] == "Ada Obi"
        assert ConsoleAuditEntry.objects.filter(action="Signed in to the console").count() == 1

    def test_members_without_an_authenticator_must_set_one_up(self, auth):
        make_user(auth, "lead@spsems.ng", console="team_lead")
        c = client("console")
        res = post(c, "/console/auth/sign-in", {"email": "lead@spsems.ng", "password": PASSWORD})
        assert res.json() == {"next": "enroll"}
        assert error_code(c.get("/console/me")) == "mfa_required"
        assert c.get("/console/auth/session").json()["twoStep"] == {
            "required": True,
            "done": False,
            "enrolled": False,
            "recoveryCodesLeft": 0,
        }

        enrolled = post(c, "/console/auth/two-step/enroll").json()
        assert enrolled["qrCode"].startswith("data:image/svg+xml")
        bad_factor = {"factorId": "00000000-0000-0000-0000-000000000000", "code": GOOD_CODE}
        assert error_code(post(c, "/console/auth/two-step/enroll/verify", bad_factor)) == "invalid_factor"
        done = post(
            c, "/console/auth/two-step/enroll/verify", {"factorId": enrolled["factorId"], "code": GOOD_CODE}
        ).json()
        assert done["next"] == "done" and len(done["recoveryCodes"]) == 10
        assert RecoveryCode.objects.count() == 10
        assert c.get("/console/me").status_code == 200
        assert error_code(post(c, "/console/auth/two-step/enroll")) == "already_enrolled"

    def test_each_recovery_code_works_once_then_asks_for_a_new_authenticator(self, auth):
        make_user(auth, "lead@spsems.ng", console="team_lead")
        c = sign_in("console", "lead@spsems.ng")
        factor = post(c, "/console/auth/two-step/enroll").json()["factorId"]
        verified = post(c, "/console/auth/two-step/enroll/verify", {"factorId": factor, "code": GOOD_CODE})
        codes = verified.json()["recoveryCodes"]

        lost_phone = sign_in("console", "lead@spsems.ng", finish_two_step=False)
        assert (
            error_code(post(lost_phone, "/console/auth/recover", {"code": "AAAA-BBBB-CCCC"}))
            == "invalid_code"
        )
        assert post(lost_phone, "/console/auth/recover", {"code": codes[0].lower()}).json() == {
            "next": "enroll"
        }
        assert not MfaFactor.objects.exists()

        again = sign_in("console", "lead@spsems.ng", finish_two_step=False)
        assert error_code(post(again, "/console/auth/recover", {"code": codes[0]})) == "invalid_code"

    def test_people_not_on_the_team_have_no_access(self, auth):
        make_user(auth, "someone@spsems.ng", two_step=True)
        c = sign_in("console", "someone@spsems.ng", finish_two_step=False)
        assert post(c, "/console/auth/verify", {"code": GOOD_CODE}).json() == {"next": "no-access"}
        assert error_code(c.get("/console/me")) == "no_access"

    def test_limits_sign_in_attempts_per_email(self, auth):
        make_user(auth, "lead@spsems.ng", console="team_lead")
        c = client("console")
        body = {"email": "lead@spsems.ng", "password": "x"}
        statuses = [post(c, "/console/auth/sign-in", body).status_code for _ in range(9)]
        assert statuses == [401] * 8 + [429]


class TestSessions:
    def test_refuses_state_changes_from_another_origin_or_none(self, auth):
        for headers in ({"Origin": "https://evil.example"}, {"Origin": "http://localhost:3000"}, {}):
            res = Client(headers=headers).post("/console/auth/sign-in", {}, content_type="application/json")
            assert res.status_code == 403 and error_code(res) == "bad_origin"

    def test_sign_out_ends_the_session_at_once(self, auth):
        make_user(auth, "lead@spsems.ng", console="team_lead", two_step=True)
        c = sign_in("console", "lead@spsems.ng")
        stolen = c.cookies["console_at"].value
        assert post(c, "/console/auth/sign-out").status_code == 204
        assert not AppSession.objects.exists()

        replay = client("console")
        replay.cookies["console_at"] = stolen
        assert error_code(replay.get("/console/me")) == "signed_out"

    def test_refresh_cannot_revive_an_ended_session(self, auth):
        make_user(auth, "lead@spsems.ng", console="team_lead", two_step=True)
        c = sign_in("console", "lead@spsems.ng")
        assert post(c, "/console/auth/refresh").json() == {"ok": True}
        AppSession.objects.all().delete()
        assert error_code(post(c, "/console/auth/refresh")) == "signed_out"

    def test_signs_people_out_after_30_idle_minutes(self, auth):
        make_user(auth, "lead@spsems.ng", console="team_lead", two_step=True)
        c = sign_in("console", "lead@spsems.ng")
        AppSession.objects.update(last_seen_at=timezone.now() - timedelta(minutes=31))
        res = c.get("/console/me")
        assert error_code(res) == "session_expired"
        assert res.cookies["console_at"].value == ""

    def test_a_console_session_does_not_open_labs(self, auth):
        make_user(auth, "lead@spsems.ng", console="team_lead", labs="owner", two_step=True)
        c = sign_in("console", "lead@spsems.ng")
        c.cookies["labs_at"] = c.cookies["console_at"].value
        assert error_code(c.get("/labs/me")) == "signed_out"


@pytest.fixture
def support(auth):
    make_user(auth, "lead@spsems.ng", console="team_lead", two_step=True)
    inst = Institution.objects.create(name="University of Lagos", short_name="UNILAG")
    req = SupportRequest.objects.create(institution=inst, subject="Students can't upload reports")
    SupportMessage.objects.create(request=req, author_name="Project office, UNILAG", body="Help!")
    return req


class TestSupport:
    def test_assigns_replies_and_solves_logging_each(self, support):
        c = sign_in("console", "lead@spsems.ng")
        url = f"/console/support/{support.id}"
        listed = c.get("/console/support").json()["requests"]
        assert listed[0]["institutionShortName"] == "UNILAG" and listed[0]["status"] == "new"

        assert post(c, f"{url}/assign").json() == {"ok": True}
        reply = post(c, f"{url}/replies", {"body": "  Looking into it.  "})
        assert reply.status_code == 201
        assert reply.json()["message"]["authorName"] == "Ada Obi, SPSEMS"
        assert reply.json()["message"]["body"] == "Looking into it."
        assert post(c, f"{url}/solve").status_code == 200
        assert error_code(post(c, f"{url}/assign")) == "solved"

        detail = c.get(url).json()
        assert detail["request"]["status"] == "solved" and detail["request"]["assignedToName"] == "Ada Obi"
        assert [m["fromTeam"] for m in detail["messages"]] == [False, True]
        log = c.get("/console/audit-log").json()["entries"]
        assert [e["action"] for e in log[:3]] == ["Marked solved", "Replied to", "Took support request"]
        assert log[0]["institution"] == "University of Lagos" and isinstance(log[0]["id"], str)

    def test_404s_for_ids_that_are_not_uuids_or_do_not_exist(self, support):
        c = sign_in("console", "lead@spsems.ng")
        assert c.get("/console/support/not-a-uuid").status_code == 404
        assert c.get("/console/support/00000000-0000-0000-0000-000000000000").status_code == 404
        assert error_code(c.get("/console/nope")) == "not_found"

    def test_rejects_bodies_that_are_not_json(self, support):
        c = sign_in("console", "lead@spsems.ng")
        url = f"/console/support/{support.id}/replies"
        form = c.post(url, "body=hi", content_type="application/x-www-form-urlencoded")
        assert error_code(form) == "unsupported_media_type"
        assert error_code(c.post(url, "{nope", content_type="application/json")) == "invalid_json"
        assert error_code(post(c, url, {"body": "   "})) == "invalid_input"

    def test_team_shows_two_step_status(self, support):
        c = sign_in("console", "lead@spsems.ng")
        [member] = c.get("/console/team").json()["members"]
        assert member["name"] == "Ada Obi" and member["twoStepOn"] is True and member["isYou"] is True


def test_every_answer_is_uncacheable_and_locked_down():
    res = client("console").get("/health")
    assert res.json() == {"ok": True}
    assert res["Cache-Control"] == "no-store"
    assert res["Content-Security-Policy"] == "default-src 'none'; frame-ancestors 'none'"
    assert res["X-Frame-Options"] == "DENY" and res["X-Content-Type-Options"] == "nosniff"


def test_oversized_bodies_are_refused():
    big = {"email": "a" * 70_000 + "@spsems.ng"}
    res = post(client("console"), "/console/auth/forgot-password", big)
    assert res.status_code == 413 and error_code(res) == "too_large"


@pytest.mark.django_db
def test_an_unreachable_supabase_is_a_clear_503(auth, monkeypatch):
    import httpx

    def down(*args, **kwargs):
        raise httpx.ConnectError("down")

    monkeypatch.setattr(auth, "sign_in", down)
    res = post(client("console"), "/console/auth/sign-in", {"email": "lead@spsems.ng", "password": "x"})
    assert res.status_code == 503 and error_code(res) == "unavailable"
