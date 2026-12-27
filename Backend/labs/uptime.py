"""
Uptime checks. Each environment with an address is visited every few minutes by the scheduled job
(labs/jobs.py), or at once with "Check now". A site counts as down after two failed checks in a
row, so one slow answer doesn't wake anyone up; it's back up after one good check.

Only public https addresses are allowed and redirects aren't followed, so a check can't be pointed
at the backend's own network. Only the status and timing are kept, never the page.
"""

import ipaddress
import socket
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from typing import Annotated
from urllib.parse import urlsplit

import httpx
from django.db.models import Count, Q
from django.http import HttpRequest, HttpResponse
from django.utils import timezone
from pydantic import BaseModel, StringConstraints

from core.http import ApiError, methods, not_found, ok, parse_slug, read_json
from core.members import audit

from . import alerts
from .models import Environment, UptimeCheck
from .views import APP, require_member

TIMEOUT = 10
DOWN_AFTER = 2  # failed checks in a row
EVERY = timedelta(minutes=4)  # a scheduled run skips anything checked more recently than this
KEEP = timedelta(days=30)
STRIP = 48  # recent checks shown on the project page
USER_AGENT = "LegendLabs-Uptime/1.0"

# Patched in tests.
resolve = socket.getaddrinfo


def _resolve_public_ips(url: str) -> tuple[list[str], str | None]:
    """Validates URL scheme, port (443 only), and resolves public-only IPs."""
    parts = urlsplit(url)
    if parts.scheme != "https" or not parts.hostname:
        return [], "Use a full https:// address, like https://example.com."
    if parts.username or parts.password:
        return [], "Leave the sign-in details out of the address."
    if parts.port not in (None, 443):
        return [], "Only standard HTTPS port 443 is supported for uptime checks."
    try:
        found = sorted(
            {info[4][0].split("%")[0] for info in resolve(parts.hostname, 443, proto=socket.IPPROTO_TCP)}
        )
    except (OSError, UnicodeError):
        return [], f"{parts.hostname} couldn't be found. Check the address."
    if not found:
        return [], f"{parts.hostname} couldn't be found. Check the address."
    for ip in found:
        if not ipaddress.ip_address(ip).is_global:
            return [], "That address points to a private network. Use the site's public address."
    return found, None


def address_problem(url: str) -> str | None:
    """Why this address can't be checked, or None if it can."""
    _, problem = _resolve_public_ips(url)
    return problem


def probe(url: str) -> tuple[bool, int | None, int | None, str | None]:
    """
    (up, status, milliseconds, what went wrong). Connects directly to the validated public IP
    with explicit TLS SNI and Host header to prevent DNS rebinding (TOCTOU SSRF).
    """
    ips, problem = _resolve_public_ips(url)
    if problem or not ips:
        return False, None, None, problem or "couldn't be reached"
    parts = urlsplit(url)
    host = parts.hostname or ""
    target_ip = ips[0]
    ip_host = f"[{target_ip}]" if ":" in target_ip else target_ip
    path = parts.path or "/"
    if parts.query:
        path = f"{path}?{parts.query}"
    pinned_url = f"https://{ip_host}:443{path}"
    started = time.monotonic()
    try:
        with httpx.Client(follow_redirects=False, timeout=TIMEOUT) as client:
            res = client.get(
                pinned_url,
                headers={"User-Agent": USER_AGENT, "Host": host},
                extensions={"sni_hostname": host},
            )
    except httpx.TimeoutException:
        return False, None, None, f"didn't answer within {TIMEOUT} seconds"
    except httpx.HTTPError:
        return False, None, None, "couldn't be reached"
    ms = int((time.monotonic() - started) * 1000)
    if res.status_code >= 500:
        return False, res.status_code, ms, f"answered with an error (status {res.status_code})"
    return True, res.status_code, ms, None


def _for_how_long(since: datetime | None, now: datetime) -> str:
    if since is None:
        return "a while"
    minutes = max(1, round((now - since).total_seconds() / 60))
    if minutes < 90:
        return f"{minutes} minute{'' if minutes == 1 else 's'}"
    hours = round(minutes / 60, 1)
    return f"{hours:g} hours"


def _apply(env: Environment, result: tuple[bool, int | None, int | None, str | None], now: datetime) -> None:
    up, status, ms, error = result
    UptimeCheck.objects.create(environment=env, at=now, up=up, status_code=status, ms=ms, error=error)
    where = f"{env.project.name} {env.name}"
    if up:
        Environment.objects.filter(id=env.id).update(
            site_up=True, fail_streak=0, down_since=None, checked_at=now
        )
        if env.site_up is False:
            alerts.raise_alert(
                env,
                "site_up",
                f"{where} is back up",
                f"{env.url} is answering again (status {status}). It was down for "
                f"{_for_how_long(env.down_since, now)}.",
            )
        return
    streak = env.fail_streak + 1
    if streak >= DOWN_AFTER and env.site_up is not False:
        Environment.objects.filter(id=env.id).update(
            site_up=False, fail_streak=streak, down_since=now, checked_at=now
        )
        alerts.raise_alert(
            env,
            "site_down",
            f"{where} is down",
            f"{env.url} {error}. Labs checked {streak} times in a row and will tell you when it's back.",
        )
    else:
        Environment.objects.filter(id=env.id).update(fail_streak=streak, checked_at=now)


def run_checks(
    *, now: datetime | None = None, only: list[str] | None = None, min_age: timedelta = EVERY
) -> int:
    """
    Checks every environment with an address (or just `only`) not checked within `min_age`.
    Each one is claimed first, so two runs at once never check the same one twice.
    """
    now = now or timezone.now()
    rows = Environment.objects.exclude(url=None)
    if only is not None:
        rows = rows.filter(id__in=only)
    due = Q(checked_at=None) | Q(checked_at__lt=now - min_age)
    claimed = []
    for env in rows.filter(due).select_related("project"):
        if Environment.objects.filter(id=env.id).filter(due).update(checked_at=now):
            claimed.append(env)
    if claimed:
        with ThreadPoolExecutor(max_workers=8) as pool:
            results = list(pool.map(lambda e: probe(e.url), claimed))
        for env, result in zip(claimed, results, strict=True):
            _apply(env, result, now)
    UptimeCheck.objects.filter(at__lt=now - KEEP).delete()
    return len(claimed)


def stats(env_ids: list[str], now: datetime | None = None) -> dict[str, dict]:
    """Uptime over the last day and week, and the most recent checks, per environment."""
    now = now or timezone.now()
    out: dict[str, dict] = {i: {"day": None, "week": None, "recent": []} for i in env_ids}
    for field, since in (("day", now - timedelta(days=1)), ("week", now - timedelta(days=7))):
        counts = (
            UptimeCheck.objects.filter(environment_id__in=env_ids, at__gte=since)
            .values("environment_id")
            .annotate(total=Count("id"), up=Count("id", filter=Q(up=True)))
        )
        for c in counts:
            out[c["environment_id"]][field] = round(100 * c["up"] / c["total"], 1)
    for env_id in env_ids:
        recent = UptimeCheck.objects.filter(environment_id=env_id).order_by("-at")[:STRIP]
        out[env_id]["recent"] = [
            {"at": c.at, "up": c.up, "status": c.status_code, "ms": c.ms, "error": c.error}
            for c in reversed(recent)
        ]
    return out


# ---- Endpoints ----------------------------------------------------------------------------------


def _environment(environment_id: str) -> Environment:
    env = Environment.objects.select_related("project").filter(id=parse_slug(environment_id)).first()
    if env is None:
        raise not_found("That environment")
    return env


class AddressBody(BaseModel):
    url: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)]


@methods("POST")
def set_address(request: HttpRequest, environment_id: str) -> HttpResponse:
    """Owners and admins: the address to check, or "" to stop checking."""
    me = require_member(request, "owner", "admin")
    body = read_json(request, AddressBody)
    env = _environment(environment_id)
    url = body.url.rstrip("/") or None
    if url:
        problem = address_problem(url)
        if problem:
            raise ApiError(400, "invalid_input", problem)
    if env.url != url:
        Environment.objects.filter(id=env.id).update(
            url=url, site_up=None, fail_streak=0, down_since=None, checked_at=None
        )
        what = (
            f"Set the address of {env.project.name} {env.name} to {url}"
            if url
            else (f"Stopped checking {env.project.name} {env.name}")
        )
        audit(APP, me, what)
    if url:
        run_checks(only=[env.id], min_age=timedelta(0))
    return ok({"ok": True})


@methods("POST")
def check_now(request: HttpRequest, environment_id: str) -> HttpResponse:
    """Anyone on the team. At most every 20 seconds per environment."""
    require_member(request)
    env = _environment(environment_id)
    if not env.url:
        raise ApiError(400, "invalid_input", "Add the environment's address first.")
    run_checks(only=[env.id], min_age=timedelta(seconds=20))
    env.refresh_from_db()
    return ok({"siteUp": env.site_up, "checkedAt": env.checked_at})
