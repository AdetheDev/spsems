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


def token(issued_in: int = 0, expires_in: int = 600) -> str:
    now = int(time.time())
    claims = {
        "sub": "u1",
        "email": "a@example.com",
        "session_id": "s1",
        "role": "authenticated",
        "aud": "authenticated",
        "iat": now + issued_in,
        "exp": now + expires_in,
    }
    return jwt.encode(claims, KEY, algorithm="ES256")


def test_accepts_a_token_issued_by_a_clock_slightly_ahead(gateway):
    assert gateway.verify_access_token(token(issued_in=3)).claims.user_id == "u1"


def test_still_refuses_tokens_well_outside_the_allowance(gateway):
    assert gateway.verify_access_token(token(issued_in=120)).claims is None
    expired = gateway.verify_access_token(token(issued_in=-900, expires_in=-60))
    assert expired.claims is None
