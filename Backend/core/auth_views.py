"""
Sign-in, two-step sign-in, password reset and sign-out. Mounted at /console/auth/ and
/labs/auth/ (the URL conf passes `app`); each app keeps its own cookies and session rows.

Every answer to an auth step says where the frontend goes `next`:
"verify" | "enroll" | "done" | "no-access" | "sign-in".
"""

import contextlib
import logging
import re
from typing import Annotated, Literal
from uuid import UUID

from django.conf import settings
from django.db import transaction
from django.http import HttpRequest, HttpResponse
from django.utils import timezone
from pydantic import AfterValidator, BaseModel, Field, StringConstraints

from . import ratelimit, recovery
from .http import ApiError, methods, ok, read_json
from .members import audit, audit_sign_in, find_member, initials, totp_factor_ids
from .models import AppSession, DeviceNotificationToken, RecoveryCode
from .session import clear_session_cookies, read_tokens, require_session, signed_out, write_session_cookies
from .supabase import Claims, Tokens, get_gateway

log = logging.getLogger("spsems")
MIN, HOUR = 60, 3600
APP_NAMES = {"console": "the SPSEMS console", "labs": "Legend Labs"}


def _email(value: str) -> str:
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
        raise ValueError("Enter a valid email address.")
    return value


def _password(value: str) -> str:
    # Supabase hashes passwords with bcrypt, which only reads the first 72 bytes.
    if len(value) < 12:
        raise ValueError("Use at least 12 characters.")
    if len(value.encode()) > 72:
        raise ValueError("Use at most 72 characters.")
    return value


Email = Annotated[
    str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=254), AfterValidator(_email)
]
TotpCode = Annotated[str, StringConstraints(pattern=r"^\d{6}$")]


class SignInBody(BaseModel):
    email: Email
    password: Annotated[str, StringConstraints(min_length=1, max_length=256)]


class CodeBody(BaseModel):
    code: TotpCode


class RecoverBody(BaseModel):
    code: Annotated[str, StringConstraints(max_length=64)]


class EnrollVerifyBody(BaseModel):
    factorId: UUID
    code: TotpCode


class EmailBody(BaseModel):
    email: Email


class ResetBody(BaseModel):
    # A one-time token hash, or for "session" the access token Supabase's default email link ends in.
    token: Annotated[str, StringConstraints(min_length=8, max_length=4096)]
    type: Literal["recovery", "invite", "session"] = "recovery"
    password: Annotated[str, AfterValidator(_password)] = Field(...)


def _invalid_code() -> ApiError:
    return ApiError(400, "invalid_code", "That code didn't work. Check your authenticator app and try again.")


def _code_limit(session_user: str) -> None:
    ratelimit.hit("code", session_user, limit=8, window_seconds=15 * MIN)


# ---- Sign in --------------------------------------------------------------------------------


def _member_requires_mfa(app: str, user_id: str) -> bool:
    if app != "labs":
        return False
    from labs.models import LabsMember

    return LabsMember.objects.filter(user_id=user_id, mfa_required=True).exists()


def start_session(app: str, claims: Claims, *, from_app: str | None, mfa_verified: bool = False) -> str:
    """
    Records a new Supabase session for this app and says where the person goes next. Used by
    password sign-in and by the handoff from the other app (`from_app`), which may carry over a
    second step already done there (`mfa_verified`).
    """
    factors = totp_factor_ids(claims.user_id)
    member = find_member(app, claims.user_id)
    # Console accounts always need 2FA; self-onboarded Labs accounts (`mfa_required`) also must
    # complete 2FA and cannot bypass it by calling /sign-in with an unverified factor.
    needs_mfa = app == "console" or bool(factors) or _member_requires_mfa(app, claims.user_id)
    AppSession.objects.update_or_create(
        session_id=claims.session_id,
        defaults={
            "user_id": claims.user_id,
            "app": app,
            "needs_mfa": needs_mfa,
            "mfa_verified": mfa_verified,
            "last_seen_at": timezone.now(),
        },
    )
    if member is None:
        return "no-access"
    if needs_mfa and not mfa_verified:
        return "verify" if factors else "enroll"
    if from_app:
        audit(app, member, f"Signed in from {APP_NAMES[from_app]}")
    else:
        audit_sign_in(app, member)
    return "done"


@methods("POST")
def sign_in(request: HttpRequest, app: str) -> HttpResponse:
    body = read_json(request, SignInBody)
    ratelimit.hit(f"{app}:sign-in:ip", ratelimit.client_ip(request), limit=20, window_seconds=15 * MIN)
    ratelimit.hit(f"{app}:sign-in:email", body.email, limit=8, window_seconds=15 * MIN)

    gateway = get_gateway()
    tokens = gateway.sign_in(body.email, body.password)
    # Same answer for "no such account" and "wrong password", so the form can't find accounts.
    if tokens is None:
        raise ApiError(401, "invalid_credentials", "That email and password don't match an account.")
    claims = gateway.verify_access_token(tokens.access_token).claims
    if claims is None:
        raise RuntimeError("Supabase issued a token that doesn't verify")

    next_step = start_session(app, claims, from_app=None)
    response = ok({"next": next_step})
    write_session_cookies(response, app, tokens)
    return response


# ---- Two-step sign-in -----------------------------------------------------------------------


@methods("POST")
def verify(request: HttpRequest, app: str) -> HttpResponse:
    body = read_json(request, CodeBody)
    session = require_session(request, app, allow_partial=True)
    _code_limit(session.user_id)

    factors = totp_factor_ids(session.user_id)
    if not factors:
        raise ApiError(409, "not_enrolled", "Two-step sign-in isn't set up on this account yet.")

    upgraded: Tokens | None = None
    for factor_id in factors:
        upgraded = get_gateway().verify_totp(session.tokens(), factor_id, body.code)
        if upgraded:
            break
    if upgraded is None:
        raise _invalid_code()

    member = find_member(app, session.user_id)
    if member:
        audit_sign_in(app, member)
    response = ok({"next": "done" if member else "no-access"})
    write_session_cookies(response, app, upgraded)
    return response


@methods("POST")
def recover(request: HttpRequest, app: str) -> HttpResponse:
    """
    A recovery code stands in for a lost phone: it removes the old authenticator so the person
    can sign in and set up a new one. Each code works once.
    """
    body = read_json(request, RecoverBody)
    session = require_session(request, app, allow_partial=True)
    _code_limit(session.user_id)

    clean = recovery.normalize(body.code)
    invalid = ApiError(400, "invalid_code", "That recovery code didn't work. Check it and try again.")
    if not recovery.looks_valid(clean):
        raise invalid
    used = RecoveryCode.objects.filter(
        user_id=session.user_id, code_hash=recovery.hash_code(clean), used_at__isnull=True
    ).update(used_at=timezone.now())
    if not used:
        raise invalid

    for factor_id in totp_factor_ids(session.user_id):
        get_gateway().delete_factor(session.user_id, factor_id)
    AppSession.objects.filter(session_id=session.session_id).update(needs_mfa=app == "console")

    member = find_member(app, session.user_id)
    audit(app, member, "Used a recovery code and removed their authenticator")
    return ok({"next": "enroll" if member else "no-access"})


@methods("POST")
def enroll(request: HttpRequest, app: str) -> HttpResponse:
    """Starts setting up an authenticator app. Returns the QR code to scan."""
    session = require_session(request, app, allow_partial=True)
    ratelimit.hit(f"{app}:enroll:user", session.user_id, limit=10, window_seconds=15 * MIN)
    if totp_factor_ids(session.user_id):
        raise ApiError(409, "already_enrolled", "Two-step sign-in is already on.")
    # Clear out half-finished attempts so they don't pile up.
    for factor_id in totp_factor_ids(session.user_id, status="unverified"):
        get_gateway().delete_factor(session.user_id, factor_id)
    return ok(get_gateway().enroll_totp(session.tokens()))


@methods("POST")
def enroll_verify(request: HttpRequest, app: str) -> HttpResponse:
    """Confirms the new authenticator with a first code and hands back recovery codes, once."""
    body = read_json(request, EnrollVerifyBody)
    session = require_session(request, app, allow_partial=True)
    _code_limit(session.user_id)

    factor_id = str(body.factorId)
    if factor_id not in totp_factor_ids(session.user_id, status="unverified"):
        raise ApiError(400, "invalid_factor", "Start setting up two-step sign-in again.")
    upgraded = get_gateway().verify_totp(session.tokens(), factor_id, body.code)
    if upgraded is None:
        raise _invalid_code()

    with transaction.atomic():
        codes = _replace_recovery_codes(session.user_id)
        AppSession.objects.filter(session_id=session.session_id).update(needs_mfa=True)

    member = find_member(app, session.user_id)
    audit(app, member, "Turned on two-step sign-in")
    response = ok({"recoveryCodes": codes, "next": "done" if member else "no-access"})
    write_session_cookies(response, app, upgraded)
    return response


# ---- Session --------------------------------------------------------------------------------


@methods("GET")
def session_info(request: HttpRequest, app: str) -> HttpResponse:
    """Who is signed in and how far through sign-in they are. Works before the second step."""
    s = require_session(request, app, allow_partial=True)
    member = find_member(app, s.user_id)
    return ok(
        {
            "email": s.email,
            "twoStep": {
                "required": s.needs_mfa,
                "done": s.two_step_done,
                "enrolled": bool(totp_factor_ids(s.user_id)),
                "recoveryCodesLeft": RecoveryCode.objects.filter(
                    user_id=s.user_id, used_at__isnull=True
                ).count(),
            },
            "member": {"name": member.name, "initials": initials(member.name), "role": member.role}
            if member
            else None,
        }
    )


@methods("POST")
def refresh(request: HttpRequest, app: str) -> HttpResponse:
    """Swaps the refresh token for a new access token. Called when a request gets `token_expired`."""
    ratelimit.hit(f"{app}:refresh:ip", ratelimit.client_ip(request), limit=60, window_seconds=15 * MIN)
    _, refresh_token = read_tokens(request, app)
    if not refresh_token:
        raise signed_out(app)
    gateway = get_gateway()
    tokens = gateway.refresh(refresh_token)
    claims = gateway.verify_access_token(tokens.access_token).claims if tokens else None
    if tokens is None or claims is None:
        raise signed_out(app, clear=True)
    # A session ended by sign-out or the idle rule can't be brought back with an old refresh token.
    if not AppSession.objects.filter(session_id=claims.session_id, app=app).exists():
        with contextlib.suppress(Exception):  # best effort
            gateway.sign_out(tokens.access_token, "local")
        raise signed_out(app, clear=True)
    response = ok({"ok": True})
    write_session_cookies(response, app, tokens)
    return response


@methods("POST")
def sign_out(request: HttpRequest, app: str) -> HttpResponse:
    access, refresh_token = read_tokens(request, app)
    gateway = get_gateway()
    if access:
        claims = gateway.verify_access_token(access, allow_expired=True).claims
        if claims:
            AppSession.objects.filter(session_id=claims.session_id).delete()
            with contextlib.suppress(Exception):  # best effort; the session row is already gone
                gateway.sign_out(access, "local")
    elif refresh_token:
        # Access cookie expired; exchange the refresh token to revoke AppSession & Supabase.
        with contextlib.suppress(Exception):
            tokens = gateway.refresh(refresh_token)
            if tokens:
                claims = gateway.verify_access_token(tokens.access_token, allow_expired=True).claims
                if claims:
                    AppSession.objects.filter(session_id=claims.session_id).delete()
                gateway.sign_out(tokens.access_token, "local")
    response = HttpResponse(status=204)
    clear_session_cookies(response, app)
    return response


# ---- Passwords ------------------------------------------------------------------------------


@methods("POST")
def forgot_password(request: HttpRequest, app: str) -> HttpResponse:
    body = read_json(request, EmailBody)
    ratelimit.hit(f"{app}:forgot:ip", ratelimit.client_ip(request), limit=5, window_seconds=15 * MIN)
    ratelimit.hit(f"{app}:forgot:email", body.email, limit=3, window_seconds=HOUR)
    try:
        get_gateway().send_password_reset(body.email, f"{settings.APP_URLS[app]}/reset-password")
    except Exception as exc:
        # Swallowed on purpose: the answer must not reveal whether the account exists.
        log.error("reset email failed: %s", type(exc).__name__)
    return ok({"ok": True}, status=202)


@methods("POST")
def reset_password(request: HttpRequest, app: str) -> HttpResponse:
    body = read_json(request, ResetBody)
    ratelimit.hit(f"{app}:reset:ip", ratelimit.client_ip(request), limit=10, window_seconds=15 * MIN)

    status, user_id = get_gateway().set_password_with_link(body.token, body.type, body.password)
    if status == "invalid_link":
        raise ApiError(400, "link_invalid", "This link has expired or was already used. Ask for a new one.")
    if status == "same_password":
        raise ApiError(400, "password_reused", "Choose a password you haven't used on this account before.")
    if status == "weak_password":
        raise ApiError(
            400, "password_weak", "That password is too easy to guess. Choose a longer or less common one."
        )

    AppSession.objects.filter(user_id=user_id).delete()
    DeviceNotificationToken.objects.filter(user_id=user_id).delete()
    action = "Set their password and joined" if body.type == "invite" else "Reset their password"
    audit(app, find_member(app, user_id), action)
    return ok({"next": "sign-in"})


class ChangePasswordBody(BaseModel):
    currentPassword: Annotated[str, StringConstraints(min_length=1, max_length=256)]
    newPassword: Annotated[str, AfterValidator(_password)]


@methods("POST")
def change_password(request: HttpRequest, app: str) -> HttpResponse:
    """Signed in and knows the current password: sets a new one, no email needed."""
    body = read_json(request, ChangePasswordBody)
    session = require_session(request, app)
    ratelimit.hit(f"{app}:change-password", session.user_id, limit=5, window_seconds=15 * MIN)
    gateway = get_gateway()
    if not gateway.check_password(session.email, body.currentPassword):
        raise ApiError(400, "wrong_password", "Your current password isn't right.")
    if body.newPassword == body.currentPassword:
        raise ApiError(400, "password_reused", "Choose a different password from your current one.")
    if gateway.set_password(session.user_id, body.newPassword) == "weak_password":
        raise ApiError(
            400, "password_weak", "That password is too easy to guess. Choose a longer or less common one."
        )
    # Other devices and the other app sign in again; revoke linked device tokens too.
    AppSession.objects.filter(user_id=session.user_id).exclude(session_id=session.session_id).delete()
    DeviceNotificationToken.objects.filter(user_id=session.user_id).delete()
    audit(app, find_member(app, session.user_id), "Changed their password")
    return ok({"ok": True})


# ---- Account ----------------------------------------------------------------------------------


def _replace_recovery_codes(user_id: str) -> list[str]:
    codes = recovery.generate()
    with transaction.atomic():
        RecoveryCode.objects.filter(user_id=user_id).delete()
        RecoveryCode.objects.bulk_create(
            RecoveryCode(user_id=user_id, code_hash=recovery.hash_code(c)) for c in codes
        )
    return codes


@methods("POST")
def new_recovery_codes(request: HttpRequest, app: str) -> HttpResponse:
    """Replaces every recovery code. Needs a current authenticator code, so a stolen session can't."""
    body = read_json(request, CodeBody)
    session = require_session(request, app)
    _code_limit(session.user_id)
    factors = totp_factor_ids(session.user_id)
    if not factors:
        raise ApiError(409, "not_enrolled", "Two-step sign-in isn't set up on this account yet.")
    upgraded = None
    for factor_id in factors:
        upgraded = get_gateway().verify_totp(session.tokens(), factor_id, body.code)
        if upgraded:
            break
    if upgraded is None:
        raise _invalid_code()
    codes = _replace_recovery_codes(session.user_id)
    audit(app, find_member(app, session.user_id), "Made new recovery codes")
    response = ok({"recoveryCodes": codes})
    write_session_cookies(response, app, upgraded)
    return response


@methods("POST")
def sign_out_everywhere(request: HttpRequest, app: str) -> HttpResponse:
    """Ends every session and persistent device notification registration in both apps."""
    session = require_session(request, app)
    AppSession.objects.filter(user_id=session.user_id).delete()
    DeviceNotificationToken.objects.filter(user_id=session.user_id).delete()
    with contextlib.suppress(Exception):  # the rows are gone, so the backend refuses them anyway
        get_gateway().sign_out(session.access_token, "global")
    audit(app, find_member(app, session.user_id), "Signed out everywhere")
    response = HttpResponse(status=204)
    clear_session_cookies(response, app)
    return response
