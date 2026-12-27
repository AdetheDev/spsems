"""
Scheduled work, called every few minutes by a scheduler (Supabase pg_cron, or any other) with
"Authorization: Bearer <CRON_SECRET>":

- uptime checks for every environment with an address;
- the weekly access summary for owners and admins, Mondays from 08:00 UTC, when it's turned on.
"""

import hmac
from datetime import datetime, timedelta

from django.conf import settings
from django.db.models import Count, Q
from django.http import HttpRequest, HttpResponse
from django.utils import timezone

from core.http import ApiError, methods, ok
from core.mail import send
from core.members import two_step_on
from core.models import AuthUser

from . import analytics, hosting, uptime
from .models import AccessRequest, Deploy, Environment, LabsAuditEntry, LabsMember, Settings, UptimeCheck

ROLE_LABEL = {"owner": "Owner", "admin": "Admin", "developer": "Developer"}
SUMMARY_HOUR = 8


def summary_due_from(now: datetime) -> datetime:
    """The latest Monday 08:00 UTC at or before `now`: the summary is due once after it."""
    monday = (now - timedelta(days=now.weekday())).replace(
        hour=SUMMARY_HOUR, minute=0, second=0, microsecond=0
    )
    return monday if now >= monday else monday - timedelta(days=7)


def summary_text(now: datetime) -> str:
    week_ago = now - timedelta(days=7)
    members = list(
        LabsMember.objects.annotate(two_step=two_step_on())
        .order_by("role", "name")
        .values("name", "role", "two_step")
    )
    lines = [f"Legend Labs: who has access, week ending {now:%d %B %Y}", ""]
    counts = {r: sum(1 for m in members if m["role"] == r) for r in ROLE_LABEL}
    lines.append(
        f"{len(members)} people: {counts['owner']} owner(s), {counts['admin']} admin(s), "
        f"{counts['developer']} developer(s)."
    )
    production = [m["name"] for m in members if m["role"] in ("owner", "admin")]
    lines.append(f"Can deploy to production: {', '.join(production) or 'nobody'}.")
    no_two_step = [m["name"] for m in members if not m["two_step"]]
    if no_two_step:
        lines.append(f"Two-step sign-in is off for: {', '.join(no_two_step)}.")
    else:
        lines.append("Everyone has two-step sign-in on.")
    waiting = AccessRequest.objects.filter(status="waiting").count()
    if waiting:
        lines.append(f"{waiting} access request(s) are waiting for a decision.")

    changes = (
        LabsAuditEntry.objects.filter(at__gte=week_ago)
        .filter(
            Q(action__startswith="Invited")
            | Q(action__startswith="Made ")
            | Q(action__endswith="from the team")
            | Q(action__contains="request for")
        )
        .order_by("at")
    )
    lines += ["", "Access changes this week:"]
    lines += [f"- {e.at:%a %d %b}: {e.actor_name}: {e.action}" for e in changes] or ["- None."]

    deploys = (
        Deploy.objects.filter(at__gte=week_ago)
        .values("environment__project__name", "environment__name")
        .annotate(total=Count("id"), failed=Count("id", filter=Q(result="failed")))
        .order_by("environment__project__name", "environment__name")
    )
    lines += ["", "Deploys this week:"]
    lines += [
        f"- {d['environment__project__name']} {d['environment__name']}: {d['total']} deploy(s), "
        f"{d['failed']} failed"
        for d in deploys
    ] or ["- None."]

    checked = (
        UptimeCheck.objects.filter(at__gte=week_ago)
        .values("environment__project__name", "environment__name")
        .annotate(total=Count("id"), up=Count("id", filter=Q(up=True)))
        .order_by("environment__project__name", "environment__name")
    )
    lines += ["", "Uptime this week:"]
    lines += [
        f"- {c['environment__project__name']} {c['environment__name']}: {100 * c['up'] / c['total']:.1f}%"
        for c in checked
    ] or ["- No environment has an address to check yet."]
    down = Environment.objects.filter(site_up=False).select_related("project")
    for env in down:
        lines.append(f"- Down right now: {env.project.name} {env.name}")
    lines += ["", f"Open Legend Labs: {settings.APP_URLS['labs']}/overview", ""]
    lines.append("You get this because the weekly access summary is on in Legend Labs settings.")
    return "\n".join(lines)


def send_weekly_summary(now: datetime) -> bool:
    """Sends it once per week, when it's on. Claimed first so two runs can't both send it."""
    due_from = summary_due_from(now)
    claimed = (
        Settings.objects.filter(weekly_access_summary=True)
        .filter(Q(weekly_summary_sent_at=None) | Q(weekly_summary_sent_at__lt=due_from))
        .update(weekly_summary_sent_at=now)
    )
    if not claimed:
        return False
    leads = LabsMember.objects.filter(role__in=("owner", "admin")).values("user_id")
    emails = list(AuthUser.objects.filter(id__in=leads).values_list("email", flat=True))
    send(emails, "[Legend Labs] Weekly access summary", summary_text(now))
    return True


def run(now: datetime | None = None) -> dict:
    now = now or timezone.now()
    checked = uptime.run_checks(now=now)
    vercel_sync = hosting.sync_vercel_deploys(now=now)
    analytics.prune(now)
    return {
        "checked": checked,
        "syncedDeploys": vercel_sync["synced"],
        "vercelChecked": vercel_sync["checked"],
        "vercelSkippedNoToken": vercel_sync["skippedNoToken"],
        "vercelUnresolved": vercel_sync["unresolved"],
        "vercelAuthError": vercel_sync["authError"],
        "summarySent": send_weekly_summary(now),
    }


@methods("GET", "POST")
def run_view(request: HttpRequest) -> HttpResponse:
    if not settings.CRON_SECRET:
        raise ApiError(503, "not_set_up", "Scheduled jobs aren't set up: CRON_SECRET is missing.")
    auth_hdr = request.headers.get("Authorization", "").strip()
    sent = auth_hdr[7:].strip() if auth_hdr.startswith("Bearer ") else ""
    if not sent or not hmac.compare_digest(sent.encode(), settings.CRON_SECRET.encode()):
        raise ApiError(403, "forbidden", "Wrong job secret.")
    return ok(run())
