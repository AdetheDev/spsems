"""Fixed-window rate limits on Django's cache."""

import math
import time

from django.conf import settings
from django.core.cache import cache
from django.http import HttpRequest

from .http import ApiError


def hit(scope: str, key: str, limit: int, window_seconds: int) -> None:
    """Counts one attempt for `key` and raises 429 once the window's limit is passed."""
    window = int(time.time() // window_seconds)
    cache_key = f"rl:{scope}:{window}:{key}"
    cache.add(cache_key, 0, timeout=window_seconds + 5)
    count = cache.incr(cache_key)
    if count > limit:
        seconds_left = window_seconds - (time.time() % window_seconds)
        minutes = max(1, math.ceil(seconds_left / 60))
        raise ApiError(
            429,
            "rate_limited",
            f"Too many attempts. Try again in {minutes} minute{'' if minutes == 1 else 's'}.",
        )


def client_ip(request: HttpRequest) -> str:
    """Only trusts X-Forwarded-For when told a known proxy sits in front."""
    forwarded = request.headers.get("X-Forwarded-For")
    if settings.TRUST_PROXY and forwarded:
        # The last entry is the one our own proxy appended; earlier ones are client-controlled.
        parts = [p.strip() for p in forwarded.split(",") if p.strip()]
        if parts:
            return parts[-1]
    return request.META.get("REMOTE_ADDR", "unknown")
