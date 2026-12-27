"""An in-memory stand-in for Supabase Auth, plus helpers to set up people and sign them in."""

import time
import uuid
from dataclasses import dataclass, field

from django.test import Client

from core.models import AuthUser, MfaFactor
from core.supabase import Claims, ClaimsResult, Tokens

GOOD_CODE = "123456"
PASSWORD = "correct horse battery"
ORIGINS = {"console": "http://localhost:3001", "labs": "http://localhost:3000"}


@dataclass
class FakeAuth:
    passwords: dict[str, str] = field(default_factory=dict)
    reset_emails: list[str] = field(default_factory=list)
    invites: list[str] = field(default_factory=list)
    signed_out: list[tuple[str, str]] = field(default_factory=list)
    revoked_refresh: set[str] = field(default_factory=set)
    reset_outcome: str = "ok"
    token_ttl: int = 900

    # Tokens are readable strings: "at|user|email|session|aal|exp".
    def _issue(self, user_id: str, email: str, session_id: str, aal: str) -> Tokens:
        exp = int(time.time()) + self.token_ttl
        return Tokens(
            f"at|{user_id}|{email}|{session_id}|{aal}|{exp}", f"rt|{user_id}|{email}|{session_id}|{aal}", exp
        )

    def sign_in(self, email, password):
        user = AuthUser.objects.filter(email=email).first()
        if user is None or self.passwords.get(email) != password:
            return None
        return self._issue(str(user.id), email, str(uuid.uuid4()), "aal1")

    def verify_access_token(self, token, allow_expired=False):
        parts = token.split("|")
        if len(parts) != 6 or parts[0] != "at":
            return ClaimsResult(None, "invalid")
        _, user_id, email, session_id, aal, exp = parts
        if int(exp) < time.time() and not allow_expired:
            return ClaimsResult(None, "expired")
        return ClaimsResult(Claims(user_id, email, session_id, aal, int(exp)), "ok")  # type: ignore[arg-type]

    def refresh(self, refresh_token):
        parts = refresh_token.split("|")
        if len(parts) != 5 or refresh_token in self.revoked_refresh:
            return None
        _, user_id, email, session_id, aal = parts
        return self._issue(user_id, email, session_id, aal)

    def sign_out(self, access_token, scope):
        self.signed_out.append((access_token, scope))

    def verify_totp(self, tokens, factor_id, code):
        claims = self.verify_access_token(tokens.access_token).claims
        if claims is None or code != GOOD_CODE:
            return None
        MfaFactor.objects.filter(id=factor_id).update(status="verified")
        return self._issue(claims.user_id, claims.email, claims.session_id, "aal2")

    def enroll_totp(self, tokens):
        claims = self.verify_access_token(tokens.access_token).claims
        factor = MfaFactor.objects.create(
            id=uuid.uuid4(), user_id=claims.user_id, factor_type="totp", status="unverified"
        )
        return {
            "factorId": str(factor.id),
            "qrCode": "data:image/svg+xml;utf-8,<svg/>",
            "secret": "S",
            "uri": "otpauth://x",
        }

    def delete_factor(self, user_id, factor_id):
        MfaFactor.objects.filter(id=factor_id, user_id=user_id).delete()

    def send_password_reset(self, email, redirect_to):
        if not AuthUser.objects.filter(email=email).exists():
            raise RuntimeError("no such user")  # the view must hide this
        self.reset_emails.append(email)

    def set_password_with_link(self, token_hash, link_type, password):
        if self.reset_outcome != "ok":
            return self.reset_outcome, None
        user = AuthUser.objects.get(email=token_hash.removeprefix("hash-"))
        return "ok", str(user.id)

    def session_for(self, email):
        user = AuthUser.objects.filter(email=email).first()
        return self._issue(str(user.id), email, str(uuid.uuid4()), "aal1") if user else None

    def check_password(self, email, password):
        return self.passwords.get(email) == password

    def set_password(self, user_id, password):
        if password == "password1234":
            return "weak_password"
        self.passwords[AuthUser.objects.get(id=user_id).email] = password
        return "ok"

    def invite(self, email, name, redirect_to):
        if AuthUser.objects.filter(email=email).exists():
            return None
        user = AuthUser.objects.create(id=uuid.uuid4(), email=email, raw_user_meta_data={"full_name": name})
        self.invites.append(email)
        return str(user.id)

    def create_user(self, email, password, name):
        if AuthUser.objects.filter(email__iexact=email).exists():
            return "email_exists", None
        if password == "password1234":
            return "weak_password", None
        user = AuthUser.objects.create(id=uuid.uuid4(), email=email, raw_user_meta_data={"full_name": name})
        self.passwords[email] = password
        return "ok", str(user.id)

    def delete_user(self, user_id):
        AuthUser.objects.filter(id=user_id).delete()


def make_user(
    auth: FakeAuth,
    email: str,
    *,
    console: str | None = None,
    labs: str | None = None,
    two_step=False,
    name="Ada Obi",
):
    from console.models import ConsoleMember
    from labs.models import LabsMember

    user = AuthUser.objects.create(id=uuid.uuid4(), email=email, raw_user_meta_data={"full_name": name})
    auth.passwords[email] = PASSWORD
    if console:
        ConsoleMember.objects.create(user=user, name=name, role=console)
    if labs:
        LabsMember.objects.create(user=user, name=name, role=labs)
    if two_step:
        MfaFactor.objects.create(id=uuid.uuid4(), user=user, factor_type="totp", status="verified")
    return user


def client(app: str) -> Client:
    return Client(headers={"Origin": ORIGINS[app]})


def post(c: Client, url: str, body: dict | None = None):
    return c.post(url, body or {}, content_type="application/json")


def sign_in(app: str, email: str, *, finish_two_step=True) -> Client:
    """A client signed all the way in (second step included when the account has one)."""
    c = client(app)
    res = post(c, f"/{app}/auth/sign-in", {"email": email, "password": PASSWORD})
    assert res.status_code == 200, res.content
    if finish_two_step and res.json()["next"] == "verify":
        assert post(c, f"/{app}/auth/verify", {"code": GOOD_CODE}).status_code == 200
    return c


def error_code(res) -> str:
    return res.json()["error"]["code"]
