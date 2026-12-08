"""Session cookies and the check every signed-in request goes through."""

import contextlib
import time
from dataclasses import dataclass
from datetime import timedelta

from django.conf import settings
from django.http import HttpRequest, HttpResponse
from django.utils import timezone

from .http import ApiError
from .models import AppSession
from .supabase import Tokens, get_gateway

REFRESH_MAX_AGE = 60 * 60 * 24 * 7
IDLE_LIMIT = timedelta(minutes=30)
# Don't write last_seen_at on every request: once a minute is plenty for a 30-minute rule.
TOUCH_EVERY = timedelta(minutes=1)


def cookie_names(app: str) -> tuple[str, str]:
    """
    Per app, because browsers share cookies across ports on localhost. Under HTTPS the
    __Host- prefix pins them to the exact host, path / and Secure.
    """
    if settings.SECURE_COOKIES:
        return f"__Host-{app}-at", f"__Host-{app}-rt"
    return f"{app}_at", f"{app}_rt"


def read_tokens(request: HttpRequest, app: str) -> tuple[str | None, str | None]:
    access, refresh = cookie_names(app)
    return request.COOKIES.get(access), request.COOKIES.get(refresh)


def write_session_cookies(response: HttpResponse, app: str, tokens: Tokens) -> None:
    access, refresh = cookie_names(app)
    # Drop the access cookie a minute early: the frontend then refreshes before a page render
    # could send a token that expires mid-request.
    access_max_age = max(0, tokens.expires_at - int(time.time()) - 60)
    common = {"path": "/", "secure": settings.SECURE_COOKIES, "httponly": True, "samesite": "Strict"}
    response.set_cookie(access, tokens.access_token, max_age=access_max_age, **common)
    response.set_cookie(refresh, tokens.refresh_token, max_age=REFRESH_MAX_AGE, **common)


def clear_session_cookies(response: HttpResponse, app: str) -> None:
    for name in cookie_names(app):
        response.delete_cookie(name, path="/", samesite="Strict")


def signed_out(app: str, clear: bool = False) -> ApiError:
    return ApiError(401, "signed_out", "Sign in to continue.", clear_session=app if clear else None)


@dataclass(frozen=True)
class Session:
    user_id: str
    email: str
    session_id: str
    aal: str
    needs_mfa: bool
    access_token: str
    refresh_token: str
    # The second step is proven: by this session's token (aal2), or by a handoff from the other
    # app where it was proven (see core/handoff.py).
    two_step_done: bool = False

    def tokens(self) -> Tokens:
        return Tokens(self.access_token, self.refresh_token, 0)


def _idle_limit(app: str) -> timedelta | None:
    if app == "console":
        return IDLE_LIMIT
    from labs.models import Settings

    return IDLE_LIMIT if Settings.load().sign_out_after_idle else None


def require_session(request: HttpRequest, app: str, allow_partial: bool = False) -> Session:
    """
    Establishes who is calling. Checks, in order: the access token's signature and expiry, that
    the session is still open in app_sessions for this app (so sign-out and idle timeouts take
    effect at once), the idle limit, and that two-step sign-in is done when the account has it.

    `allow_partial` lets the two-step routes run before the second step is complete.
    """
    access, refresh = read_tokens(request, app)
    if not access:
        if refresh:
            raise ApiError(401, "token_expired", "Session needs refreshing.")
        raise signed_out(app)

    result = get_gateway().verify_access_token(access)
    if result.claims is None:
        if result.reason == "expired":
            raise ApiError(401, "token_expired", "Session needs refreshing.")
        raise signed_out(app, clear=True)
    claims = result.claims

    row = AppSession.objects.filter(session_id=claims.session_id, user_id=claims.user_id, app=app).first()
    if row is None:
        raise signed_out(app, clear=True)

    now = timezone.now()
    idle = now - row.last_seen_at
    limit = _idle_limit(app)
    if limit is not None and idle > limit:
        row.delete()
        with contextlib.suppress(Exception):  # best effort; the session row is already gone
            get_gateway().sign_out(access, "local")
        raise ApiError(
            401,
            "session_expired",
            "You were signed out after 30 minutes without activity.",
            clear_session=app,
        )

    two_step_done = claims.aal == "aal2" or row.mfa_verified
    if not allow_partial and row.needs_mfa and not two_step_done:
        raise ApiError(401, "mfa_required", "Enter the code from your authenticator app to continue.")

    if idle > TOUCH_EVERY:
        AppSession.objects.filter(session_id=claims.session_id).update(last_seen_at=now)

    return Session(
        claims.user_id,
        claims.email,
        claims.session_id,
        claims.aal,
        row.needs_mfa,
        access,
        refresh or "",
        two_step_done,
    )
