"""
One sign-in for both apps. Someone signed in to one app can open the other without entering
their password again:

1. The app they're in asks for a handoff (POST /{app}/auth/handoff). The backend checks they're
   on the other app's team and returns a one-time link to the other app. The code is in the
   URL fragment, so it never reaches a server log.
2. The other app's /handoff page sends the code back (POST /{to_app}/auth/handoff/redeem) from
   its own origin. The backend opens a separate Supabase session for that app and sets its cookies.

Codes are random (256 bits), stored only as a SHA-256 hash, work once and only for the app they
were made for, and expire after a minute. Two-step sign-in carries over only if it was done in
the app the person came from; the console still asks for it otherwise.
"""

import hashlib
import secrets
from datetime import timedelta
from typing import Annotated, Literal

from django.conf import settings
from django.http import HttpRequest, HttpResponse
from django.utils import timezone
from pydantic import BaseModel, StringConstraints

from . import ratelimit
from .auth_views import start_session
from .http import ApiError, methods, ok, read_json
from .members import find_member
from .models import AuthUser, Handoff
from .session import require_session, write_session_cookies
from .supabase import get_gateway

LIFETIME = timedelta(minutes=1)
TEAM_NAMES = {"console": "SPSEMS", "labs": "Legend Labs"}


def _hash(code: str) -> str:
    return hashlib.sha256(code.encode()).hexdigest()


class StartBody(BaseModel):
    to: Literal["console", "labs"]


class RedeemBody(BaseModel):
    code: Annotated[str, StringConstraints(min_length=20, max_length=100)]


@methods("POST")
def start(request: HttpRequest, app: str) -> HttpResponse:
    body = read_json(request, StartBody)
    if body.to == app:
        raise ApiError(400, "invalid_input", "You're already in this app.")
    session = require_session(request, app)
    ratelimit.hit("handoff", session.user_id, limit=20, window_seconds=15 * 60)
    if find_member(body.to, session.user_id) is None:
        raise ApiError(403, "no_access", f"Your account isn't on the {TEAM_NAMES[body.to]} team.")

    code = secrets.token_urlsafe(32)
    Handoff.objects.filter(user_id=session.user_id, created_at__lt=timezone.now() - LIFETIME).delete()
    Handoff.objects.create(
        code_hash=_hash(code), user_id=session.user_id, to_app=body.to, mfa_verified=session.two_step_done
    )
    return ok({"url": f"{settings.APP_URLS[body.to]}/handoff#code={code}"})


@methods("POST")
def redeem(request: HttpRequest, app: str) -> HttpResponse:
    body = read_json(request, RedeemBody)
    ratelimit.hit(f"{app}:handoff:ip", ratelimit.client_ip(request), limit=20, window_seconds=15 * 60)
    now = timezone.now()
    handoff = Handoff.objects.filter(
        code_hash=_hash(body.code), to_app=app, used_at__isnull=True, created_at__gt=now - LIFETIME
    ).first()
    # Claim it atomically so the same code can't be used twice, even at the same moment.
    claimed = handoff and Handoff.objects.filter(code_hash=handoff.code_hash, used_at__isnull=True).update(
        used_at=now
    )
    if not claimed:
        raise ApiError(400, "link_invalid", "That link has expired. Go back and open it again.")

    email = AuthUser.objects.filter(id=handoff.user_id).values_list("email", flat=True).first()
    gateway = get_gateway()
    tokens = gateway.session_for(email) if email else None
    claims = gateway.verify_access_token(tokens.access_token).claims if tokens else None
    if tokens is None or claims is None or claims.user_id != str(handoff.user_id):
        raise ApiError(400, "link_invalid", "That link has expired. Go back and open it again.")

    from_app = "labs" if app == "console" else "console"
    next_step = start_session(app, claims, from_app=from_app, mfa_verified=handoff.mfa_verified)
    response = ok({"next": next_step})
    write_session_cookies(response, app, tokens)
    return response
