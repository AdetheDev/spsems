"""
Everything the backend asks of Supabase Auth, in one place. Views depend on the AuthGateway
protocol through get_gateway(), so tests can swap in a fake.

Talks to Supabase Auth's REST API directly (the same endpoints supabase-js uses).
"""

import logging
import time
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Literal, Protocol
from urllib.parse import quote

import httpx
import jwt
from django.conf import settings

from .http import ApiError

log = logging.getLogger("spsems")

# Seconds this server's clock may differ from Supabase's. Without it, a token issued "in the
# future" by a clock running slightly ahead is refused and sign-in fails.
CLOCK_LEEWAY = 10

# How long after opening an emailed link its session may still set a password.
LINK_SESSION_SECONDS = 60 * 60


@dataclass(frozen=True)
class Tokens:
    """Supabase session tokens, kept in httpOnly cookies and never handed to page scripts."""

    access_token: str
    refresh_token: str
    expires_at: int


@dataclass(frozen=True)
class Claims:
    user_id: str
    email: str
    session_id: str
    aal: Literal["aal1", "aal2"]
    exp: int


@dataclass(frozen=True)
class ClaimsResult:
    claims: Claims | None
    reason: Literal["ok", "expired", "invalid"]


ResetStatus = Literal["ok", "invalid_link", "same_password", "weak_password"]


class AuthGateway(Protocol):
    def sign_in(self, email: str, password: str) -> Tokens | None: ...
    def verify_access_token(self, token: str, allow_expired: bool = False) -> ClaimsResult: ...
    def refresh(self, refresh_token: str) -> Tokens | None: ...
    def sign_out(self, access_token: str, scope: Literal["local", "global"]) -> None: ...
    def verify_totp(self, tokens: Tokens, factor_id: str, code: str) -> Tokens | None: ...
    def enroll_totp(self, tokens: Tokens) -> dict[str, str]: ...
    def delete_factor(self, user_id: str, factor_id: str) -> None: ...
    def send_password_reset(self, email: str, redirect_to: str) -> None: ...
    def set_password_with_link(
        self, token_hash: str, link_type: Literal["recovery", "invite"], password: str
    ) -> tuple[ResetStatus, str | None]: ...
    def invite(self, email: str, name: str, redirect_to: str) -> str | None: ...
    def create_user(
        self, email: str, password: str, name: str
    ) -> tuple[Literal["ok", "email_exists", "weak_password"], str | None]: ...
    def delete_user(self, user_id: str) -> None: ...
    def check_password(self, email: str, password: str) -> bool: ...
    def set_password(self, user_id: str, password: str) -> Literal["ok", "weak_password"]: ...
    def session_for(self, email: str) -> Tokens | None: ...


class SupabaseError(Exception):
    """Supabase answered with something unexpected (5xx, or a 4xx we didn't plan for)."""


@contextmanager
def _email_errors(what: str) -> Iterator[None]:
    """Supabase answers 5xx, or not in time, when its SMTP server refuses or can't be reached."""
    try:
        yield
    except (SupabaseError, httpx.TimeoutException) as err:
        log.error("%s email not sent: %s", what, err or type(err).__name__)
        raise ApiError(
            502,
            "email_failed",
            "The email couldn't be sent. Check the SMTP settings in Supabase, then try again.",
        ) from err


def _tokens(data: dict) -> Tokens:
    expires_at = data.get("expires_at") or int(time.time()) + int(data["expires_in"])
    return Tokens(data["access_token"], data["refresh_token"], int(expires_at))


class SupabaseAuth:
    def __init__(self) -> None:
        self.base = f"{settings.SUPABASE_URL}/auth/v1"
        self.http = httpx.Client(timeout=10.0)
        # Caches the project's public signing keys.
        self.jwks = jwt.PyJWKClient(f"{self.base}/.well-known/jwks.json", cache_keys=True, lifespan=600)

    def _call(
        self,
        method: str,
        path: str,
        *,
        body: dict | None = None,
        token: str | None = None,
        admin: bool = False,
        params: dict | None = None,
    ) -> tuple[int, dict]:
        key = settings.SUPABASE_SERVICE_ROLE_KEY if admin else settings.SUPABASE_ANON_KEY
        headers = {"apikey": key, "Authorization": f"Bearer {token or key}"}
        res = self.http.request(method, f"{self.base}{path}", json=body, headers=headers, params=params)
        if res.status_code >= 500:
            raise SupabaseError(f"Supabase Auth {method} {path} answered {res.status_code}")
        try:
            data = res.json() if res.content else {}
        except ValueError:
            data = {}
        return res.status_code, data if isinstance(data, dict) else {}

    @staticmethod
    def _error_code(data: dict) -> str | None:
        code = data.get("error_code") or data.get("code")
        return code if isinstance(code, str) else None

    def sign_in(self, email: str, password: str) -> Tokens | None:
        status, data = self._call(
            "POST", "/token", params={"grant_type": "password"}, body={"email": email, "password": password}
        )
        return _tokens(data) if status == 200 else None

    def verify_access_token(self, token: str, allow_expired: bool = False) -> ClaimsResult:
        try:
            header = jwt.get_unverified_header(token)
            options = {"require": ["exp", "sub"], "verify_exp": not allow_expired}
            if header.get("alg") == "HS256":
                # Legacy projects only. Never accept HS256 unless that secret is configured,
                # so a public key can't be used as an HMAC secret.
                if not settings.SUPABASE_JWT_SECRET:
                    return ClaimsResult(None, "invalid")
                claims = jwt.decode(
                    token,
                    settings.SUPABASE_JWT_SECRET,
                    algorithms=["HS256"],
                    audience="authenticated",
                    options=options,
                    leeway=CLOCK_LEEWAY,
                )
            else:
                key = self.jwks.get_signing_key_from_jwt(token).key
                claims = jwt.decode(
                    token,
                    key,
                    algorithms=["ES256", "RS256"],
                    audience="authenticated",
                    options=options,
                    leeway=CLOCK_LEEWAY,
                )
        except jwt.ExpiredSignatureError:
            return ClaimsResult(None, "expired")
        except (jwt.PyJWKClientConnectionError, httpx.HTTPError) as err:
            # Transient JWKS/network outage: surface 503 instead of deleting valid user cookies.
            raise SupabaseError(f"JWKS verification unavailable: {type(err).__name__}") from err
        except jwt.PyJWTError:
            return ClaimsResult(None, "invalid")

        if (
            claims.get("role") != "authenticated"
            or not isinstance(claims.get("session_id"), str)
            or not isinstance(claims.get("email"), str)
        ):
            return ClaimsResult(None, "invalid")
        aal = "aal2" if claims.get("aal") == "aal2" else "aal1"
        return ClaimsResult(
            Claims(claims["sub"], claims["email"], claims["session_id"], aal, int(claims["exp"])), "ok"
        )

    def refresh(self, refresh_token: str) -> Tokens | None:
        status, data = self._call(
            "POST", "/token", params={"grant_type": "refresh_token"}, body={"refresh_token": refresh_token}
        )
        return _tokens(data) if status == 200 else None

    def sign_out(self, access_token: str, scope: Literal["local", "global"]) -> None:
        self._call("POST", "/logout", params={"scope": scope}, token=access_token)

    def verify_totp(self, tokens: Tokens, factor_id: str, code: str) -> Tokens | None:
        fid = quote(factor_id, safe="")
        status, challenge = self._call(
            "POST", f"/factors/{fid}/challenge", body={}, token=tokens.access_token
        )
        if status != 200:
            return None
        status, data = self._call(
            "POST",
            f"/factors/{fid}/verify",
            body={"challenge_id": challenge["id"], "code": code},
            token=tokens.access_token,
        )
        return _tokens(data) if status == 200 else None

    def enroll_totp(self, tokens: Tokens) -> dict[str, str]:
        # Names must be unique per user; abandoned attempts are cleaned up by the caller.
        name = f"Authenticator {datetime.now(UTC).isoformat()}"
        status, data = self._call(
            "POST", "/factors", body={"factor_type": "totp", "friendly_name": name}, token=tokens.access_token
        )
        if status != 200:
            raise SupabaseError(f"enroll failed: {self._error_code(data)}")
        totp = data["totp"]
        return {
            "factorId": data["id"],
            "qrCode": f"data:image/svg+xml;utf-8,{totp['qr_code']}",
            "secret": totp["secret"],
            "uri": totp["uri"],
        }

    def delete_factor(self, user_id: str, factor_id: str) -> None:
        status, data = self._call(
            "DELETE",
            f"/admin/users/{quote(user_id, safe='')}/factors/{quote(factor_id, safe='')}",
            admin=True,
        )
        if status not in (200, 204, 404):
            raise SupabaseError(f"delete factor failed: {self._error_code(data)}")

    def send_password_reset(self, email: str, redirect_to: str) -> None:
        with _email_errors("recover"):
            status, data = self._call(
                "POST", "/recover", params={"redirect_to": redirect_to}, body={"email": email}
            )
        if status != 200:
            raise SupabaseError(f"recover failed: {self._error_code(data)}")

    def set_password_with_link(
        self, token_hash: str, link_type: str, password: str
    ) -> tuple[ResetStatus, str | None]:
        if link_type == "session":
            # Supabase already checked the link and sent the browser back with a session.
            claims = self.verify_access_token(token_hash).claims
            if claims is None or not self._from_emailed_link(token_hash):
                return "invalid_link", None
            access, user_id = token_hash, claims.user_id
        else:
            status, session = self._call(
                "POST", "/verify", body={"type": link_type, "token_hash": token_hash}
            )
            if status != 200 or "access_token" not in session:
                return "invalid_link", None
            access, user_id = session["access_token"], session["user"]["id"]
        status, data = self._call("PUT", "/user", body={"password": password}, token=access)
        if status != 200:
            code = self._error_code(data)
            if code in ("same_password", "weak_password"):
                return code, None  # type: ignore[return-value]
            if code in ("session_not_found", "session_expired", "bad_jwt"):
                return "invalid_link", None
            raise SupabaseError(f"password update failed: {code}")
        # "Saving it signs you out on every other device."
        self.sign_out(access, "global")
        return "ok", user_id

    @staticmethod
    def _from_emailed_link(token: str) -> bool:
        """
        True for a session that began, recently, with an emailed link. An ordinary sign-in's token
        is refused, so one that leaked couldn't be used to change the password. Call it only with
        a token that has already been verified.
        """
        methods = jwt.decode(token, options={"verify_signature": False}).get("amr")
        if not isinstance(methods, list) or not methods:
            return False
        oldest = time.time() - LINK_SESSION_SECONDS
        return all(
            isinstance(m, dict)
            and m.get("method") in ("otp", "recovery", "invite", "magiclink")
            and isinstance(m.get("timestamp"), int)
            and m["timestamp"] >= oldest
            for m in methods
        )

    def check_password(self, email: str, password: str) -> bool:
        """Whether this is the account's password. Closes the Supabase session the check opened."""
        tokens = self.sign_in(email, password)
        if tokens is None:
            return False
        try:
            self.sign_out(tokens.access_token, "local")
        except Exception:  # the check already succeeded; a stray session just expires
            log.warning("couldn't close the password-check session")
        return True

    def set_password(self, user_id: str, password: str) -> Literal["ok", "weak_password"]:
        status, data = self._call(
            "PUT", f"/admin/users/{quote(user_id, safe='')}", admin=True, body={"password": password}
        )
        if status == 200:
            return "ok"
        if self._error_code(data) == "weak_password" or status == 422:
            return "weak_password"
        raise SupabaseError(f"set password failed: {self._error_code(data)}")

    def invite(self, email: str, name: str, redirect_to: str) -> str | None:
        with _email_errors("invite"):
            status, data = self._call(
                "POST",
                "/invite",
                admin=True,
                params={"redirect_to": redirect_to},
                body={"email": email, "data": {"full_name": name}},
            )
        if status == 200:
            return data["id"]
        if status == 422 or self._error_code(data) == "email_exists":
            return None
        code = self._error_code(data)
        log.error("invite refused: %s %s", status, code)
        if status == 429 or code == "over_email_send_rate_limit":
            raise ApiError(
                429,
                "email_limit",
                "No invite was sent: too many emails have gone out recently. Try again in an hour.",
            )
        if code == "email_address_not_authorized":
            raise ApiError(
                502,
                "email_not_allowed",
                "No invite was sent: Supabase's built-in email only reaches your own Supabase team. "
                "Set up custom SMTP in Supabase to invite anyone else.",
            )
        if code == "email_address_invalid":
            raise ApiError(400, "invalid_input", "That email address can't receive invites. Check it.")
        raise ApiError(502, "invite_failed", "The invite couldn't be sent. Try again shortly.")

    def create_user(
        self, email: str, password: str, name: str
    ) -> tuple[Literal["ok", "email_exists", "weak_password"], str | None]:
        """Creates a confirmed Supabase Auth user with password for team self-onboarding."""
        status, data = self._call(
            "POST",
            "/admin/users",
            admin=True,
            body={
                "email": email,
                "password": password,
                "email_confirm": True,
                "user_metadata": {"full_name": name},
            },
        )
        if status in (200, 201) and isinstance(data.get("id"), str):
            return "ok", data["id"]
        code = self._error_code(data)
        msg = str(data.get("msg") or data.get("message") or "").lower()
        if code == "weak_password" or "weak" in msg:
            return "weak_password", None
        if code in ("email_exists", "user_already_exists") or "already" in msg or status == 422:
            return "email_exists", None
        raise SupabaseError(f"create_user failed: {status} {code}")

    def delete_user(self, user_id: str) -> None:
        """Best-effort rollback if local DB onboarding fails after creating an auth user."""
        self._call("DELETE", f"/admin/users/{user_id}", admin=True)

    def session_for(self, email: str) -> Tokens | None:
        """
        A fresh session for someone already signed in elsewhere (the cross-app handoff). Makes an
        admin magic-link token and redeems it here, so no email is sent and the token never
        leaves the server. Note: this replaces any magic or recovery link already emailed to them.
        """
        status, link = self._call(
            "POST", "/admin/generate_link", admin=True, body={"type": "magiclink", "email": email}
        )
        token_hash = link.get("hashed_token") or link.get("properties", {}).get("hashed_token")
        if status != 200 or not token_hash:
            raise SupabaseError(f"generate_link failed: {self._error_code(link)}")
        link_type = (
            link.get("verification_type")
            or link.get("properties", {}).get("verification_type")
            or "magiclink"
        )
        status, data = self._call("POST", "/verify", body={"type": link_type, "token_hash": token_hash})
        return _tokens(data) if status == 200 and "access_token" in data else None


_gateway: AuthGateway | None = None


def get_gateway() -> AuthGateway:
    global _gateway
    if _gateway is None:
        _gateway = SupabaseAuth()
    return _gateway


def set_gateway(gateway: AuthGateway | None) -> None:
    """For tests."""
    global _gateway
    _gateway = gateway
