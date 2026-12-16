"""Checking Supabase access tokens when its clock and ours differ a little."""

import time
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec

from core import supabase

KEY = ec.generate_private_key(ec.SECP256R1())


@pytest.fixture
def gateway(monkeypatch):
    gw = supabase.SupabaseAuth()
    signing_key = SimpleNamespace(key=KEY.public_key())
    monkeypatch.setattr(gw, "jwks", SimpleNamespace(get_signing_key_from_jwt=lambda _token: signing_key))
    return gw


def token(issued_in: int = 0, expires_in: int = 600, **extra) -> str:
    now = int(time.time())
    claims = {
        "sub": "u1",
        "email": "a@example.com",
        "session_id": "s1",
        "role": "authenticated",
        "aud": "authenticated",
        "iat": now + issued_in,
        "exp": now + expires_in,
        **extra,
    }
    return jwt.encode(claims, KEY, algorithm="ES256")


def test_accepts_a_token_issued_by_a_clock_slightly_ahead(gateway):
    assert gateway.verify_access_token(token(issued_in=3)).claims.user_id == "u1"


def test_still_refuses_tokens_well_outside_the_allowance(gateway):
    assert gateway.verify_access_token(token(issued_in=120)).claims is None
    expired = gateway.verify_access_token(token(issued_in=-900, expires_in=-60))
    assert expired.claims is None


def amr(method: str, age: int = 5) -> list[dict]:
    return [{"method": method, "timestamp": int(time.time()) - age}]


@pytest.fixture
def calls(gateway, monkeypatch):
    made = []

    def call(method, path, **kwargs):
        made.append((method, path, kwargs.get("token")))
        return 200, {}

    monkeypatch.setattr(gateway, "_call", call)
    return made


def test_sets_a_password_from_the_session_in_supabases_default_link(gateway, calls):
    access = token(amr=amr("otp"))
    assert gateway.set_password_with_link(access, "session", "a long enough one") == ("ok", "u1")
    assert calls[0] == ("PUT", "/user", access)
    assert calls[1][1] == "/logout"


@pytest.mark.parametrize(
    "claims",
    [
        {"amr": amr("password")},
        {"amr": amr("otp") + amr("password")},
        {"amr": amr("otp", age=2 * 60 * 60)},
        {"amr": []},
        {},
    ],
)
def test_only_a_fresh_emailed_link_can_set_a_password(gateway, calls, claims):
    assert gateway.set_password_with_link(token(**claims), "session", "x" * 12) == ("invalid_link", None)
    assert calls == []


def test_a_forged_session_cannot_set_a_password(gateway, calls):
    forged = token(amr=amr("otp"))[:-8] + "AAAAAAAA"
    assert gateway.set_password_with_link(forged, "session", "x" * 12) == ("invalid_link", None)
    assert calls == []
