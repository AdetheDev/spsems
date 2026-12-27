"""
Self-service team onboarding for remaining Legend Labs teammates:
1. GET /labs/auth/register/options — returns workspace name and allowed email domain only (no
   internal project/team catalog is exposed unauthenticated).
2. POST /labs/auth/register — validates the teammate's email against `Settings.allowed_email_domain`,
   creates their Supabase account + a pending `AccessRequest(status="waiting")` for Owner approval,
   starts a partial session with mandatory two-step sign-in (`needs_mfa=True`), and returns the
   TOTP QR code + secret so the user confirms with a 6-digit authenticator code via
   POST /labs/auth/two-step/enroll/verify. Once approved by an Owner, they pick their teams on
   `/choose-teams`.
"""

import contextlib
from typing import Annotated

from django.db import transaction
from django.http import HttpRequest, HttpResponse
from django.utils import timezone
from pydantic import AfterValidator, BaseModel, StringConstraints

from core import access_mail, ratelimit
from core.auth_views import HOUR, MIN, Email, _password
from core.http import ApiError, methods, ok, read_json
from core.members import Member, audit
from core.models import AppSession
from core.session import write_session_cookies
from core.supabase import get_gateway

from .models import AccessRequest, LabsMember, Settings
from .views import APP, ROLE_LABEL


@methods("GET")
def register_options(request: HttpRequest) -> HttpResponse:
    """Public workspace identity & allowed email domain for the Create Account screen."""
    ratelimit.hit("labs:register-options:ip", ratelimit.client_ip(request), limit=60, window_seconds=15 * MIN)
    cfg = Settings.load()
    return ok(
        {
            "workspaceName": cfg.workspace_name,
            "allowedEmailDomain": cfg.allowed_email_domain,
            "requiresApproval": True,
        }
    )


class RegisterBody(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
    email: Email
    password: Annotated[str, AfterValidator(_password)]


@methods("POST")
def register(request: HttpRequest) -> HttpResponse:
    """
    Creates a new company-domain teammate account, submits a pending Developer access request for
    Owner approval, starts an unverified MFA session, and returns a TOTP QR code + secret to
    confirm with a 6-digit code. No device token or workspace membership is granted prior to
    2FA verification and Owner approval.
    """
    body = read_json(request, RegisterBody)
    ratelimit.hit("labs:register:ip", ratelimit.client_ip(request), limit=10, window_seconds=15 * MIN)
    ratelimit.hit("labs:register:email", body.email, limit=5, window_seconds=HOUR)

    allowed_domain = Settings.load().allowed_email_domain.lower().strip()
    email_domain = body.email.rsplit("@", 1)[-1].lower()
    if email_domain != allowed_domain:
        raise ApiError(
            403,
            "domain_not_allowed",
            f"Use your @{allowed_domain} work email address to create an account.",
        )

    gateway = get_gateway()
    status, user_id = gateway.create_user(body.email, body.password, body.name)
    if status == "email_exists":
        raise ApiError(
            400,
            "registration_failed",
            "Couldn't create that account. If you already have one, sign in or reset your password.",
        )
    if status == "weak_password" or not user_id:
        raise ApiError(
            400,
            "password_weak",
            "That password is too easy to guess. Choose a stronger password with at least 12 characters.",
        )

    now = timezone.now()
    try:
        with transaction.atomic():
            AccessRequest.objects.create(
                user_id=user_id,
                name=body.name,
                email=body.email,
                requested_role=LabsMember.Role.DEVELOPER,
                status=AccessRequest.Status.WAITING,
            )

        tokens = gateway.sign_in(body.email, body.password)
        if tokens is None:
            raise ApiError(503, "unavailable", "Account created, but sign-in couldn't start. Try again.")
        claims = gateway.verify_access_token(tokens.access_token).claims
        if claims is None:
            raise RuntimeError("Supabase issued an unverified token after registration")

        # Mandatory authenticator app confirmation before reaching `/no-access` waiting screen.
        AppSession.objects.update_or_create(
            session_id=claims.session_id,
            defaults={
                "user_id": claims.user_id,
                "app": APP,
                "needs_mfa": True,
                "mfa_verified": False,
                "last_seen_at": now,
            },
        )
        enrollment = gateway.enroll_totp(tokens)
    except Exception:
        # Compensating cleanup so a failed onboarding step never leaves an orphaned Supabase user.
        with contextlib.suppress(Exception):
            gateway.delete_user(user_id)
        raise

    audit(
        APP,
        Member(user_id, body.name, ""),
        f"Created account and requested {ROLE_LABEL[LabsMember.Role.DEVELOPER]} access",
    )
    access_mail.request_received(
        APP,
        name=body.name,
        email=body.email,
        role_label=ROLE_LABEL[LabsMember.Role.DEVELOPER],
    )

    response = ok(
        {
            "factorId": enrollment["factorId"],
            "qrCode": enrollment["qrCode"],
            "secret": enrollment["secret"],
            "name": body.name,
            "email": body.email,
            "pendingApproval": True,
        },
        status=201,
    )
    write_session_cookies(response, APP, tokens)
    return response
