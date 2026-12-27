"""Cross-cutting request handling for the API."""

import logging
from collections.abc import Callable

import httpx
from django.conf import settings
from django.core.exceptions import RequestDataTooBig
from django.http import HttpRequest, HttpResponse

from .http import ApiError, error_response
from .session import clear_session_cookies
from .supabase import SupabaseError

log = logging.getLogger("spsems")

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
# Called by hosting platforms and the scheduler, which send no Origin. Each call proves itself
# with a secret instead, and there are no cookies involved (labs/hosting.py, labs/jobs.py).
WEBHOOK_PREFIXES = ("/labs/hooks/", "/labs/jobs/")


def app_for_path(path: str) -> str | None:
    for app in ("console", "labs"):
        if path == f"/{app}" or path.startswith(f"/{app}/"):
            return app
    return None


class ApiMiddleware:
    """
    - CSRF guard: a state-changing request must carry its app's exact Origin. Works with
      SameSite=Strict cookies and JSON-only bodies. CORS is never enabled.
    - Turns ApiError into JSON, and any other exception into a bare 500 so internals never leak.
    - Marks every answer as uncacheable and not embeddable.
    """

    def __init__(self, get_response: Callable[[HttpRequest], HttpResponse]):
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        app = app_for_path(request.path)
        if (
            app
            and request.method not in SAFE_METHODS
            and not request.path.startswith(WEBHOOK_PREFIXES)
            and request.headers.get("Origin") != settings.APP_URLS[app]
        ):
            response: HttpResponse = error_response(
                ApiError(403, "bad_origin", "Request blocked: it didn't come from the console.")
            )
        else:
            response = self.get_response(request)
        response.setdefault("Cache-Control", "no-store")
        response["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
        response["Cross-Origin-Resource-Policy"] = "same-origin"
        return response

    def process_exception(self, request: HttpRequest, exc: Exception) -> HttpResponse:
        if isinstance(exc, ApiError):
            response = error_response(exc)
            if exc.clear_session:
                clear_session_cookies(response, exc.clear_session)
            return response
        if isinstance(exc, RequestDataTooBig):
            return error_response(ApiError(413, "too_large", "The request is too large."))
        if isinstance(exc, httpx.HTTPError | SupabaseError):
            log.error("supabase auth unreachable: %s", type(exc).__name__)
            return error_response(
                ApiError(503, "unavailable", "Sign-in is unavailable right now. Try again shortly.")
            )
        # Type and message only: request bodies and tokens are never logged.
        log.error("unhandled %s: %s", type(exc).__name__, exc)
        return error_response(ApiError(500, "internal", "Something went wrong on our side."))
