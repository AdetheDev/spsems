"""Changing your password while signed in, in either app, without an email."""

import pytest

from core.models import AppSession

from .fakes import PASSWORD, error_code, make_user, post, sign_in

pytestmark = pytest.mark.django_db
NEW = "a brand new passphrase"


@pytest.mark.parametrize(("app", "role"), [("labs", "developer"), ("console", "support")])
def test_changing_your_password(auth, app, role):
    make_user(auth, "ada@legendlabs.dev", two_step=True, **{app: role})
    me = sign_in(app, "ada@legendlabs.dev")
    other_device = sign_in(app, "ada@legendlabs.dev")
    url = f"/{app}/auth/change-password"

    assert error_code(post(me, url, {"currentPassword": "nope", "newPassword": NEW})) == "wrong_password"
    assert error_code(post(me, url, {"currentPassword": PASSWORD, "newPassword": "short"})) == "invalid_input"
    same = {"currentPassword": PASSWORD, "newPassword": PASSWORD}
    assert error_code(post(me, url, same)) == "password_reused"
    weak = {"currentPassword": PASSWORD, "newPassword": "password1234"}
    assert error_code(post(me, url, weak)) == "password_weak"
    assert auth.passwords["ada@legendlabs.dev"] == PASSWORD

    assert post(me, url, {"currentPassword": PASSWORD, "newPassword": NEW}).status_code == 200
    assert auth.passwords["ada@legendlabs.dev"] == NEW
    assert AppSession.objects.count() == 1  # the other device was signed out; this one wasn't
    assert me.get(f"/{app}/me").status_code == 200
    assert other_device.get(f"/{app}/me").status_code == 401


def test_signed_out_people_cant(auth):
    from .fakes import client

    res = post(client("labs"), "/labs/auth/change-password", {"currentPassword": "x", "newPassword": NEW})
    assert res.status_code == 401


def test_the_supabase_calls(monkeypatch):
    from core import supabase

    gateway = supabase.SupabaseAuth()
    calls = []

    def fake_call(method, path, **kw):
        calls.append((method, path, kw.get("body")))
        if path == "/token":
            ok = kw["body"]["password"] == "right"
            return (200, {"access_token": "a", "refresh_token": "r", "expires_in": 60}) if ok else (400, {})
        if path == "/logout":
            return 204, {}
        return (422, {"error_code": "weak_password"}) if kw["body"]["password"] == "weak" else (200, {})

    monkeypatch.setattr(gateway, "_call", fake_call)
    assert gateway.check_password("a@example.com", "wrong") is False
    assert gateway.check_password("a@example.com", "right") is True
    assert ("POST", "/logout", None) in [(m, p, b) for m, p, b in calls]  # the check's session is closed
    assert gateway.set_password("u1", "weak") == "weak_password"
    assert gateway.set_password("u1", "strong enough!") == "ok"
    assert calls[-1] == ("PUT", "/admin/users/u1", {"password": "strong enough!"})
