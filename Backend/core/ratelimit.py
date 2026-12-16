"""
Fixed-window rate limits, counted in Postgres so every server instance shares them.
"""

import hashlib
import math
import time
from datetime import UTC, datetime

from django.conf import settings
from django.db import connection
from django.http import HttpRequest

from .http import ApiError
from .models import RateLimit

# One statement, so simultaneous attempts can't slip past the limit.
COUNT_ATTEMPT = """
insert into rate_limits (key_hash, count, expires_at) values (%s, 1, %s)
on conflict (key_hash) do update set count = rate_limits.count + 1
returning count
"""


def hit(scope: str, key: str, limit: int, window_seconds: int) -> None:
    """Counts one attempt for `key` and raises 429 once the window's limit is passed."""
    window = int(time.time() // window_seconds)
    # Hashed, so the table holds no plain email or IP addresses.
    key_hash = hashlib.sha256(f"{scope}:{window}:{key}".encode()).hexdigest()
    expires_at = datetime.fromtimestamp((window + 1) * window_seconds, UTC)
    with connection.cursor() as cur:
        cur.execute(COUNT_ATTEMPT, [key_hash, expires_at])
        count = cur.fetchone()[0]
    if count == 1:
        # A new window just started: clear out the finished ones.
        RateLimit.objects.filter(expires_at__lt=datetime.now(UTC)).delete()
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
