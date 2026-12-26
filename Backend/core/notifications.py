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
from typing import Annotated, Any, Literal

from django.db.models import Q
from django.http import HttpRequest, HttpResponse
from django.utils import timezone
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from pydantic.alias_generators import to_camel

from .http import ApiError, methods, ok, parse_uuid, read_json
from .members import Member, _member_model, audit
from .models import BroadcastNotification, ChannelMessage, MessageChannel, Task
from .profile import _me
from .teams import Teams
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

    # 2. Active tasks assigned (or reassigned) to `me` by someone else.
    assigned = list(
        Task.objects.filter(app=app, assignee_id=me.user_id, approval="approved")
        .exclude(status="done")
        .exclude(created_by_id=me.user_id)
        .filter(updated_at__gte=cutoff)
        .order_by("-updated_at")[:10]
    )
    creator_ids = {t.created_by_id for t in assigned if t.created_by_id}
    creator_names = (
        {
            str(uid): name
            for uid, name in _member_model(app)
            .objects.filter(user_id__in=creator_ids)
            .values_list("user_id", "name")
        }
        if creator_ids
        else {}
    )
    for t in assigned:
        assigner = creator_names.get(str(t.created_by_id), "A lead") if t.created_by_id else "A lead"
        pri_label = (t.priority or "normal").capitalize()
        due_part = f" · Due {t.finish_date.isoformat()}" if t.finish_date else ""
        sev = "error" if t.priority == "urgent" else "warning" if t.priority == "high" else "info"
        items.append(
            make_item(
                id=f"task:{t.id}:assigned:{me.user_id}",
                kind="task",
                severity=sev,
                title=f"Task assigned to you: {t.title}",
                body=f"Assigned by {assigner} · {pri_label} priority{due_part}.",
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
        note_suffix = f" Note: {t.decision_note}" if t.decision_note else ""
        items.append(
            make_item(
                id=f"task:{t.id}:{t.approval}",
                kind="task",
                severity="success" if approved else "warning",
                title=f"Task {verb}: {t.title}",
                body=f"{who} {verb} your task.{note_suffix}"[:180],
                href="/tasks",
                at=t.decided_at or t.updated_at,
            )
        )

    # 4. Overdue and due-today open tasks assigned to `me`.
    today_date = now.date()
    due_soon = (
        Task.objects.filter(
            app=app,
            assignee_id=me.user_id,
            finish_date__isnull=False,
            finish_date__lte=today_date,
        )
        .exclude(status=Task.Status.DONE)
        .exclude(approval="declined")
        .order_by("finish_date")[:6]
    )
    for t in due_soon:
        if t.finish_date is None:
            continue
        overdue_days = (today_date - t.finish_date).days
        is_overdue = overdue_days > 0
        due_str = t.finish_date.isoformat()
        unit = "day" if overdue_days == 1 else "days"
        items.append(
            make_item(
                id=f"task:{t.id}:due:{today_date.isoformat()}",
                kind="task",
                severity="error" if is_overdue else "warning",
                title=f"{'Overdue' if is_overdue else 'Due today'}: {t.title}",
                body=(
                    f"Was due {overdue_days} {unit} ago ({due_str})."
                    if is_overdue
                    else f"Target finish date is today ({due_str})."
                ),
                href="/tasks",
                at=now,
            )
        )

    return items


def _core_message_notifications(app: str, me: Member, now: datetime) -> list[NotificationItem]:
    """
    Universal messaging notifications across all current & future consoles:
    - Support pipeline: notifies all related parties (participants + console members) except sender.
    - Team, cross-team & direct pipelines: notifies all enrolled participants (and cross-team members)
      except sender.
    """
    cutoff = now - timedelta(days=RECENT_WINDOW_DAYS)
    msgs = (
        ChannelMessage.objects.select_related("channel")
        .filter(channel__app=app, sent_at__gte=cutoff)
        .filter(
            Q(channel__pipeline=MessageChannel.Pipeline.SUPPORT)
            | Q(channel__pipeline=MessageChannel.Pipeline.CROSS_TEAM)
            | Q(channel__participants__user_id=me.user_id)
        )
        .exclude(sender_id=me.user_id)
        .distinct()
        .order_by("-sent_at")[:14]
    )
    items: list[NotificationItem] = []
    for m in msgs:
        ch = m.channel
        is_support = ch.pipeline == MessageChannel.Pipeline.SUPPORT
        is_dm = ch.pipeline == MessageChannel.Pipeline.DIRECT
        if is_support:
            title = f"Support · {ch.title}"
            href = f"/support?channel={ch.id}"
            kind = "support"
            severity = "warning"
        elif is_dm:
            title = f"Message from {m.sender_name}"
            href = f"/messages?channel={ch.id}"
            kind = "message"
            severity = "info"
        else:
            prefix = "Cross-team" if ch.pipeline == MessageChannel.Pipeline.CROSS_TEAM else "Team"
            title = f"{prefix} · {ch.title}"
            href = f"/messages?channel={ch.id}"
            kind = "message"
            severity = "info"
        team_tag = f" ({m.sender_team})" if m.sender_team and not is_dm else ""
        items.append(
            make_item(
                id=f"msg:{m.id}",
                kind=kind,
                severity=severity,
                title=title,
                body=f"{m.sender_name}{team_tag}: {m.body}"[:180],
                href=href,
                at=m.sent_at,
            )
        )
    return items


def _core_broadcast_notifications(me: Member, now: datetime) -> list[NotificationItem]:
    """
    Manual announcements sent by the Owner (to everyone onboarded across the system or specific
    members) or by a Team Lead (to their team or specific team members).
    """
    cutoff = now - timedelta(days=RECENT_WINDOW_DAYS)
    rows = BroadcastNotification.objects.filter(created_at__gte=cutoff).order_by("-created_at")[:40]
    items: list[NotificationItem] = []
    for b in rows:
        if str(b.sender_id) == me.user_id:
            continue
        is_for_me = b.scope == BroadcastNotification.Scope.EVERYONE or (
            isinstance(b.recipient_ids, list) and me.user_id in b.recipient_ids
        )
        if not is_for_me:
            continue
        items.append(
            make_item(
                id=f"broadcast:{b.id}",
                kind="system",
                severity=b.severity,
                title=b.title,
                body=f"{b.sender_name} ({b.sender_role} · {b.audience_label}): {b.body}"[:220],
                href=b.href or "/overview",
                at=b.created_at,
            )
        )
    return items[:12]


def _all_onboarded_people() -> list[dict[str, str]]:
    """Every onboarded member across Legend Labs and SPSEMS Console (deduplicated by user_id)."""
    from console.models import ConsoleMember
    from labs.models import LabsMember

    by_id: dict[str, dict[str, str]] = {}
    for uid, name, role in LabsMember.objects.order_by("name").values_list("user_id", "name", "role"):
        by_id[str(uid)] = {"id": str(uid), "name": name, "label": role.capitalize()}
    for uid, name, role in ConsoleMember.objects.order_by("name").values_list("user_id", "name", "role"):
        sid = str(uid)
        if sid not in by_id:
            by_id[sid] = {"id": sid, "name": name, "label": role.replace("_", " ").capitalize()}
    return sorted(by_id.values(), key=lambda p: p["name"].lower())


def _sender_capabilities(app: str, me: Member, teams: Teams) -> dict[str, Any]:
    """What broadcast/targeted notification options `me` can trigger."""
    is_owner = teams.is_top(me.user_id)
    is_lead = teams.is_lead(me.user_id)
    if not is_owner and not is_lead:
        return {"enabled": False, "canEveryone": False, "canMyTeam": False, "recipients": [], "teams": []}

    team_options: list[dict[str, Any]] = []
    if app == "labs":
        from labs.models import Team, TeamMember

        members_by_team: dict[str, list[str]] = {}
        leads_by_team: dict[str, set[str]] = {}
        for tid, uid, lead_flag in TeamMember.objects.values_list("team_id", "member_id", "is_lead"):
            stid, suid = str(tid), str(uid)
            members_by_team.setdefault(stid, []).append(suid)
            if lead_flag:
                leads_by_team.setdefault(stid, set()).add(suid)
        for team in Team.objects.select_related("project").order_by("project__name", "name"):
            stid = str(team.id)
            if is_owner or me.user_id in leads_by_team.get(stid, set()):
                team_options.append(
                    {
                        "id": stid,
                        "name": f"{team.name} ({team.project.name})",
                        "memberIds": [u for u in members_by_team.get(stid, []) if u != me.user_id],
                    }
                )

    if is_owner:
        recipients = [p for p in _all_onboarded_people() if p["id"] != me.user_id]
        my_team_ids = [u for u in teams.team_of(me.user_id) if u != me.user_id]
    else:
        rows = list(_member_model(app).objects.order_by("name").values("user_id", "name", "role"))
        recipients = [
            {"id": str(r["user_id"]), "name": r["name"], "label": r["role"].replace("_", " ").capitalize()}
            for r in rows
            if str(r["user_id"]) != me.user_id and teams.can_manage(me.user_id, str(r["user_id"]))
        ]
        my_team_ids = [r["id"] for r in recipients]

    return {
        "enabled": True,
        "canEveryone": is_owner,
        "canMyTeam": len(my_team_ids) > 0,
        "myTeamCount": len(my_team_ids),
        "recipients": recipients,
        "teams": team_options,
    }


@methods("GET")
def feed(request: HttpRequest, app: str) -> HttpResponse:
    """Returns recent role-scoped local notifications + sender capabilities for this console."""
    me = _me(request, app)
    teams = load_teams(app)
    now = timezone.now()

    items: list[NotificationItem] = _core_task_notifications(app, me, now)
    items.extend(_core_message_notifications(app, me, now))
    items.extend(_core_broadcast_notifications(me, now))
    for provider in _PROVIDERS.get(app, ()):
        items.extend(provider(me, now))

    # Deduplicate by stable ID and sort newest first.
    by_id: dict[str, NotificationItem] = {}
    for item in items:
        by_id.setdefault(item["id"], item)

    ordered = sorted(by_id.values(), key=lambda x: x["at"], reverse=True)[:MAX_ITEMS]
    return ok(
        {
            "notifications": ordered,
            "serverTime": now,
            "canSend": _sender_capabilities(app, me, teams),
        }
    )


class BroadcastBody(BaseModel):
    audience: Literal["everyone", "my_team", "team", "members"]
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]
    severity: Literal["info", "success", "warning", "error"] = "info"
    team_id: str | None = None
    recipient_ids: list[str] = Field(default_factory=list, max_length=100)

    model_config = ConfigDict(alias_generator=to_camel)


@methods("POST")
def send_broadcast(request: HttpRequest, app: str) -> HttpResponse:
    """
    Owner: send a general notification to everyone onboarded, a team, or specific team members.
    Team Lead: send a general notification to their team members or specific members they manage.
    """
    me = _me(request, app)
    teams = load_teams(app)
    is_owner = teams.is_top(me.user_id)
    is_lead = teams.is_lead(me.user_id)
    if not is_owner and not is_lead:
        raise ApiError(403, "forbidden", "Only the owner or a team lead can send notifications.")

    body = read_json(request, BroadcastBody)
    caps = _sender_capabilities(app, me, teams)
    allowed_map = {r["id"]: r["name"] for r in caps["recipients"]}
    sender_role = "Owner" if is_owner else "Team lead"

    scope: str
    recipient_ids: list[str] = []
    audience_label: str

    if body.audience == "everyone":
        if not is_owner:
            raise ApiError(403, "forbidden", "Only the owner can notify everyone on the system.")
        scope = BroadcastNotification.Scope.EVERYONE
        audience_label = "Everyone"
        recipient_count = len(allowed_map)
    elif body.audience == "my_team":
        if is_owner:
            recipient_ids = [u for u in teams.team_of(me.user_id) if u != me.user_id]
        else:
            recipient_ids = list(allowed_map.keys())
        if not recipient_ids:
            raise ApiError(400, "invalid_input", "There are no teammates on your team to notify yet.")
        scope = BroadcastNotification.Scope.TEAM
        audience_label = "Your team"
        recipient_count = len(recipient_ids)
    elif body.audience == "team":
        if not body.team_id:
            raise ApiError(400, "invalid_input", "Choose a team to notify.")
        tid = str(parse_uuid(body.team_id))
        match = next((t for t in caps["teams"] if t["id"] == tid), None)
        if match is None:
            raise ApiError(403, "forbidden", "You can only notify teams you manage.")
        recipient_ids = match["memberIds"]
        if not recipient_ids:
            raise ApiError(400, "invalid_input", "That team has no other members to notify yet.")
        scope = BroadcastNotification.Scope.TEAM
        audience_label = match["name"]
        recipient_count = len(recipient_ids)
    else:
        parsed = [str(parse_uuid(uid)) for uid in body.recipient_ids if uid]
        unique = list(dict.fromkeys(parsed))
        if not unique:
            raise ApiError(400, "invalid_input", "Pick at least one teammate to notify.")
        unauthorized = [uid for uid in unique if uid not in allowed_map]
        if unauthorized:
            raise ApiError(403, "forbidden", "You can only notify teammates you manage.")
        scope = BroadcastNotification.Scope.MEMBERS
        recipient_ids = unique
        audience_label = allowed_map[unique[0]] if len(unique) == 1 else f"{len(unique)} teammates"
        recipient_count = len(recipient_ids)

    row = BroadcastNotification.objects.create(
        app=app,
        scope=scope,
        severity=body.severity,
        title=body.title,
        body=body.body,
        href="/overview",
        sender_id=me.user_id,
        sender_name=me.name,
        sender_role=sender_role,
        audience_label=audience_label,
        recipient_ids=recipient_ids,
    )
    audit(app, me, f'Sent notification "{body.title}" to {audience_label}', subject=body.title)
    return ok(
        {"id": str(row.id), "recipientCount": recipient_count, "audienceLabel": audience_label},
        status=201,
    )
