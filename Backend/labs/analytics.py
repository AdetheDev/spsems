"""
A project's analytics, once development has started: traffic and browser errors from its site
(sent by a small snippet the team adds to it), plus what Labs already knows, its deploys, build
logs, uptime checks and alerts.

Tracking needs no cookies and keeps no IP address. Each page view carries a visitor hash made
from the IP address, the browser and the day with a server secret, so the same person counts once
a day and can't be followed from one day to the next.
"""

import hashlib
import json
import secrets
from datetime import date, datetime, timedelta
from urllib.parse import urlsplit

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Avg, Count, Max, Q
from django.db.models.functions import TruncDate
from django.http import HttpRequest, HttpResponse
from django.utils import timezone

from core.http import ApiError, methods, not_found, ok, parse_slug
from core.members import audit
from core.ratelimit import client_ip, hit

from .models import (
    Alert,
    Deploy,
    Environment,
    PageView,
    Project,
    SiteError,
    SiteTracking,
    UptimeCheck,
)
from .views import APP, require_member

# Analytics turns on at these stages: there is something running to measure.
STARTED = ("development", "testing", "live")
KEEP_VIEWS_DAYS = 90
KEEP_ERRORS_DAYS = 30
RANGES = (7, 30, 90)
MAX_BODY = 4096


def _project(project_id: str) -> Project:
    project = Project.objects.filter(id=parse_slug(project_id)).first()
    if project is None:
        raise not_found("That project")
    return project


def snippet(key: str) -> str:
    src = f"{settings.APP_URLS['labs']}/api/hooks/site/{key}"
    return f'<script defer src="{settings.APP_URLS["labs"]}/track.js" data-endpoint="{src}"></script>'


# ---- Turning it on -------------------------------------------------------------------------------


@methods("POST")
def set_up(request: HttpRequest, project_id: str) -> HttpResponse:
    """Owners and admins, once development has started: makes the project's tracking key."""
    me = require_member(request, "owner", "admin")
    project = _project(project_id)
    if project.stage not in STARTED:
        raise ApiError(409, "not_started", "Analytics turns on once the project reaches Development.")
    try:
        with transaction.atomic():
            row = SiteTracking.objects.create(project=project, key=f"ll_{secrets.token_urlsafe(12)}")
    except IntegrityError:
        row = SiteTracking.objects.get(project=project)
    else:
        audit(APP, me, f"Set up analytics for {project.name}")
    return ok({"key": row.key, "snippet": snippet(row.key)}, status=201)


# ---- What the snippet sends ----------------------------------------------------------------------


def _visitor(request: HttpRequest, day: date) -> str:
    browser = request.headers.get("User-Agent", "")
    raw = f"{settings.SECRET_KEY}|{day.isoformat()}|{client_ip(request)}|{browser}"
    return hashlib.sha256(raw.encode()).hexdigest()[:20]


def _text(value, limit: int) -> str | None:
    if not isinstance(value, str):
        return None
    value = value.strip()
    return value[:limit] or None


def _environment_for(project_id: str, host: str | None) -> str | None:
    if not host:
        return None
    for env_id, url in Environment.objects.filter(project_id=project_id, url__isnull=False).values_list(
        "id", "url"
    ):
        if urlsplit(url).hostname == host.lower():
            return env_id
    return None


@methods("POST")
def collect(request: HttpRequest, key: str) -> HttpResponse:
    """
    Page views and errors from a tracked site. Sent with navigator.sendBeacon as text/plain, so
    browsers don't ask permission first; nothing is sent back but a 204.
    """
    hit("site_hits", client_ip(request), limit=240, window_seconds=60)
    if len(request.body) > MAX_BODY:
        raise ApiError(413, "too_large", "Too much data.")
    tracking = SiteTracking.objects.select_related("project").filter(key=key[:64]).first()
    if tracking is None:
        raise not_found("That site")
    hit("site_hits_key", tracking.key[:64], limit=6000, window_seconds=60)
    response = HttpResponse(status=204)
    response["Access-Control-Allow-Origin"] = "*"
    if tracking.project.stage not in STARTED:
        return response

    # If the project has configured environment URLs and the browser sent an Origin header,
    # ignore spoofed third-party origins so copied tags cannot pollute production analytics.
    origin = request.headers.get("Origin", "").strip()
    if origin:
        try:
            origin_host = (urlsplit(origin).hostname or "").lower()
        except ValueError:
            origin_host = ""
        known_hosts = {
            (urlsplit(u).hostname or "").lower()
            for u in Environment.objects.filter(
                project_id=tracking.project_id, url__isnull=False
            ).values_list("url", flat=True)
            if u
        }
        if known_hosts and origin_host and origin_host not in known_hosts:
            return response

    try:
        body = json.loads(request.body or b"{}")
    except ValueError:
        raise ApiError(400, "invalid_input", "Expected JSON.") from None
    if not isinstance(body, dict):
        raise ApiError(400, "invalid_input", "Expected a JSON object.")

    now = timezone.now()
    env_id = _environment_for(tracking.project_id, _text(body.get("h"), 255))
    path = _text(body.get("p"), 500) or "/"
    if body.get("t") == "error":
        message = _text(body.get("m"), 1000)
        if message is None:
            raise ApiError(400, "invalid_input", "An error needs a message.")
        SiteError.objects.create(
            project_id=tracking.project_id,
            environment_id=env_id,
            message=message,
            source=_text(body.get("s"), 500),
            path=path,
        )
    else:
        try:
            referrer = urlsplit(_text(body.get("r"), 500) or "").hostname
        except ValueError:
            referrer = None
        PageView.objects.create(
            project_id=tracking.project_id,
            environment_id=env_id,
            path=path.split("?", 1)[0].split("#", 1)[0] or "/",
            referrer=referrer,
            visitor=_visitor(request, now.date()),
            mobile="Mobi" in request.headers.get("User-Agent", ""),
        )
    if tracking.last_hit_at is None or now - tracking.last_hit_at > timedelta(minutes=1):
        SiteTracking.objects.filter(project_id=tracking.project_id).update(last_hit_at=now)
    return response


def prune(now: datetime) -> None:
    PageView.objects.filter(at__lt=now - timedelta(days=KEEP_VIEWS_DAYS)).delete()
    SiteError.objects.filter(at__lt=now - timedelta(days=KEEP_ERRORS_DAYS)).delete()


# ---- The dashboard -------------------------------------------------------------------------------


def _per_day(rows, days: list[date], field: str = "n") -> list:
    found = {r["day"]: r[field] for r in rows}
    return [found.get(d, 0) for d in days]


@methods("GET")
def dashboard(request: HttpRequest, project_id: str) -> HttpResponse:
    require_member(request)
    project = _project(project_id)
    if project.stage not in STARTED:
        return ok({"active": False, "stage": project.stage})
    try:
        span = int(request.GET.get("days", "30"))
    except ValueError:
        span = 30
    span = span if span in RANGES else 30
    now = timezone.now()
    today = now.date()
    days = [today - timedelta(days=i) for i in range(span - 1, -1, -1)]
    since = datetime.combine(days[0], datetime.min.time(), tzinfo=now.tzinfo)

    tracking = SiteTracking.objects.filter(project=project).first()
    views = PageView.objects.filter(project=project, at__gte=since)
    errors = SiteError.objects.filter(project=project, at__gte=since)
    deploys = Deploy.objects.filter(environment__project=project, at__gte=since)
    alerts = Alert.objects.filter(project=project, at__gte=since)
    envs = list(
        Environment.objects.filter(project=project).order_by("kind", "name").values("id", "name", "kind")
    )
    checks = UptimeCheck.objects.filter(environment_id__in=[e["id"] for e in envs], at__gte=since)

    by_day = lambda qs: qs.annotate(day=TruncDate("at")).values("day")  # noqa: E731
    view_rows = by_day(views).annotate(n=Count("id"), visitors=Count("visitor", distinct=True))
    deploy_rows = by_day(deploys).annotate(
        ok=Count("id", filter=Q(result="succeeded")), failed=Count("id", filter=Q(result="failed"))
    )
    total_deploys = deploys.count()
    failed_deploys = deploys.filter(result="failed").count()

    response_times = []
    for env in envs:
        rows = by_day(checks.filter(environment_id=env["id"], ms__isnull=False)).annotate(ms=Avg("ms"))
        found = {r["day"]: round(r["ms"]) for r in rows}
        if found:
            response_times.append(
                {"key": env["id"], "label": env["name"], "values": [found.get(d) for d in days]}
            )
    check_totals = checks.aggregate(total=Count("id"), up=Count("id", filter=Q(up=True)))

    # Everything worth reading, newest first: failed builds with their logs, browser errors,
    # failed checks and alerts.
    feed = [
        {
            "at": d.at,
            "kind": "deploy_failed",
            "text": f"Deploy to {d.environment.name} failed",
            "detail": d.log,
        }
        for d in deploys.filter(result="failed").select_related("environment").order_by("-at")[:15]
    ]
    feed += [
        {
            "at": e.at,
            "kind": "site_error",
            "text": e.message,
            "detail": " · ".join(filter(None, [e.path, e.source])),
        }
        for e in errors.order_by("-at")[:20]
    ]
    feed += [
        {"at": c.at, "kind": "check_failed", "text": f"{c.environment.name} check failed", "detail": c.error}
        for c in checks.filter(up=False).select_related("environment").order_by("-at")[:15]
    ]
    feed += [
        {"at": a.at, "kind": a.kind, "text": a.title, "detail": None} for a in alerts.order_by("-at")[:15]
    ]
    feed.sort(key=lambda f: f["at"], reverse=True)

    return ok(
        {
            "active": True,
            "stage": project.stage,
            "days": [d.isoformat() for d in days],
            "tracking": (
                {"key": tracking.key, "snippet": snippet(tracking.key), "lastHitAt": tracking.last_hit_at}
                if tracking
                else None
            ),
            "traffic": {
                "views": _per_day(view_rows, days),
                "visitors": _per_day(view_rows, days, "visitors"),
                "totalViews": views.count(),
                "mobileShare": round(100 * views.filter(mobile=True).count() / max(views.count(), 1)),
                "topPages": list(
                    views.values("path").annotate(views=Count("id")).order_by("-views", "path")[:8]
                ),
                "topReferrers": list(
                    views.exclude(referrer__isnull=True)
                    .values("referrer")
                    .annotate(views=Count("id"))
                    .order_by("-views", "referrer")[:8]
                ),
            },
            "health": {
                "errors": _per_day(by_day(errors).annotate(n=Count("id")), days),
                "failedDeploys": _per_day(deploy_rows, days, "failed"),
                "alerts": _per_day(by_day(alerts).annotate(n=Count("id")), days),
                "topErrors": [
                    {"message": r["message"], "count": r["n"], "lastAt": r["last"]}
                    for r in errors.values("message")
                    .annotate(n=Count("id"), last=Max("at"))
                    .order_by("-n")[:8]
                ],
            },
            "deploys": {
                "succeeded": _per_day(deploy_rows, days, "ok"),
                "failed": _per_day(deploy_rows, days, "failed"),
                "total": total_deploys,
                "successRate": round(100 * (total_deploys - failed_deploys) / total_deploys)
                if total_deploys
                else None,
            },
            "uptime": {
                "percent": round(100 * check_totals["up"] / check_totals["total"], 2)
                if check_totals["total"]
                else None,
                "responseTimes": response_times,
            },
            "feed": feed[:40],
        }
    )
