"""
Shared local-notification feed for every console (Legend Labs, SPSEMS Console, and any future
console that mounts `core.urls.profile_urls(app)`).

Every console automatically inherits universal notifications from `core` (tasks awaiting approval,
tasks assigned to you, and task decisions). Individual consoles can plug in domain-specific items
by calling `register_provider(app, fn)` from their `AppConfig.ready()`.

Endpoint: `GET /<app>/notifications` (mounted automatically via `profile_urls(app)`).
"""

from collections.abc import Callable
from datetime import datetime, timedelta
from typing import Any

from django.db.models import Q
from django.http import HttpRequest, HttpResponse
from django.utils import timezone

from .http import methods, ok
from .members import Member
from .models import Task
from .profile import _me
from .teams import load as load_teams

NotificationItem = dict[str, Any]
ProviderFn = Callable[[Member, datetime], list[NotificationItem]]

_PROVIDERS: dict[str, list[ProviderFn]] = {}
MAX_ITEMS = 25
RECENT_WINDOW_DAYS = 14


def register_provider(app: str, provider: ProviderFn) -> None:
    """Register a console-specific notification provider (idempotent on reload)."""
    bucket = _PROVIDERS.setdefault(app, [])
    if provider not in bucket:
        bucket.append(provider)


def make_item(
    *,
    id: str,
    kind: str,
    severity: str,
    title: str,
    body: str,
    href: str,
    at: datetime,
) -> NotificationItem:
    return {
        "id": id,
        "kind": kind,
        "severity": severity,
        "title": title,
        "body": body,
        "href": href,
        "at": at,
    }


def _core_task_notifications(app: str, me: Member, now: datetime) -> list[NotificationItem]:
    """Universal task notifications shared across all current and future consoles."""
    items: list[NotificationItem] = []
    teams = load_teams(app)
    cutoff = now - timedelta(days=RECENT_WINDOW_DAYS)

    # 1. Tasks waiting for approval by a lead who manages that teammate.
    if teams.is_lead(me.user_id):
        pending = Task.objects.filter(app=app, approval="pending").order_by("-created_at")[:12]
        for t in pending:
            assignee_id = str(t.assignee_id) if t.assignee_id else None
            if teams.can_manage(me.user_id, assignee_id):
                items.append(
                    make_item(
                        id=f"task:{t.id}:pending",
                        kind="task",
                        severity="warning",
                        title=f"Task awaiting approval: {t.title}",
                        body=f"Proposed by {t.assignee_name}. Review on the task sheet.",
                        href="/tasks",
                        at=t.created_at,
                    )
                )

    # 2. Active tasks assigned to `me` by someone else.
    assigned = (
        Task.objects.filter(app=app, assignee_id=me.user_id, approval="approved")
        .exclude(status="done")
        .exclude(created_by_id=me.user_id)
        .filter(updated_at__gte=cutoff)
        .order_by("-updated_at")[:8]
    )
    for t in assigned:
        items.append(
            make_item(
                id=f"task:{t.id}:assigned",
                kind="task",
                severity="info",
                title=f"Assigned task: {t.title}",
                body=t.description[:140] if t.description else "Added to your task sheet.",
                href="/tasks",
                at=t.updated_at,
            )
        )

    # 3. Recent approval/decline decisions on tasks `me` proposed.
    decided = (
        Task.objects.filter(
            app=app,
            assignee_id=me.user_id,
            approval__in=["approved", "declined"],
            decided_at__isnull=False,
            decided_at__gte=cutoff,
        )
        .filter(Q(created_by_id=me.user_id))
        .order_by("-decided_at")[:6]
    )
    for t in decided:
        approved = t.approval == "approved"
        verb = "approved" if approved else "declined"
        who = t.decided_by_name or "A lead"
        items.append(
            make_item(
                id=f"task:{t.id}:{t.approval}",
                kind="task",
                severity="success" if approved else "warning",
                title=f"Task {verb}: {t.title}",
                body=f"{who} {verb} your task.",
                href="/tasks",
                at=t.decided_at or t.updated_at,
            )
        )

    return items


@methods("GET")
def feed(request: HttpRequest, app: str) -> HttpResponse:
    """Returns recent role-scoped local notifications for the signed-in console member."""
    me = _me(request, app)
    now = timezone.now()

    items: list[NotificationItem] = _core_task_notifications(app, me, now)
    for provider in _PROVIDERS.get(app, ()):
        items.extend(provider(me, now))

    # Deduplicate by stable ID and sort newest first.
    by_id: dict[str, NotificationItem] = {}
    for item in items:
        by_id.setdefault(item["id"], item)

    ordered = sorted(by_id.values(), key=lambda x: x["at"], reverse=True)[:MAX_ITEMS]
    return ok({"notifications": ordered, "serverTime": now})
