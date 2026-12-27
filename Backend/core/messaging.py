"""
Shared messaging pipelines for Legend Labs, SPSEMS Console, and every future console
(auto-mounted via `core.urls.profile_urls(app)`):

1. Support messaging pipeline (`pipeline="support"`): operational/support threads where every
   message notifies all related parties (leads/admins/owners + thread participants) on their
   phone and desktop via `core/notifications.py`.
2. Team & Cross-Team messaging pipeline (`pipeline` in `team`, `cross_team`, `direct`): lets
   teammates within a team, across multiple teams, or 1:1 communicate live with local notifications.
"""

from typing import Annotated, Literal

from django.db import transaction
from django.db.models import Count, OuterRef, Q, Subquery
from django.http import HttpRequest, HttpResponse
from django.utils import timezone
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from pydantic.alias_generators import to_camel

from . import ratelimit
from .http import ApiError, methods, not_found, ok, parse_uuid, read_json
from .members import Member, _member_model, audit
from .models import ChannelMessage, MessageChannel, MessageParticipant
from .profile import _me
from .teams import SENIOR
from .teams import load as load_teams

TEAM_PIPELINES = (
    MessageChannel.Pipeline.TEAM,
    MessageChannel.Pipeline.CROSS_TEAM,
    MessageChannel.Pipeline.DIRECT,
)


def _member_directory(app: str, me: Member) -> tuple[list[dict], dict[str, str], list[dict]]:
    """Returns (directory, user_team_label_map, team_groups) for the console."""
    rows = list(_member_model(app).objects.order_by("name").values("user_id", "name", "role"))
    user_labels: dict[str, str] = {}
    team_groups: list[dict] = []

    if app == "labs":
        from labs.models import Team, TeamMember

        memberships: dict[str, list[str]] = {}
        team_members_map: dict[str, list[str]] = {}
        for tid, uid, tname, pname in TeamMember.objects.select_related("team", "team__project").values_list(
            "team_id", "member_id", "team__name", "team__project__name"
        ):
            memberships.setdefault(str(uid), []).append(f"{tname} ({pname})")
            team_members_map.setdefault(str(tid), []).append(str(uid))
        for team in Team.objects.select_related("project").order_by("project__name", "name"):
            team_groups.append(
                {
                    "id": str(team.id),
                    "name": team.name,
                    "projectName": team.project.name,
                    "memberIds": team_members_map.get(str(team.id), []),
                }
            )
        for r in rows:
            uid = str(r["user_id"])
            tags = memberships.get(uid)
            user_labels[uid] = ", ".join(tags[:2]) if tags else r["role"].capitalize()
    else:
        teams = load_teams(app)
        name_by_id = {str(r["user_id"]): r["name"] for r in rows}
        for r in rows:
            uid = str(r["user_id"])
            lead_id = teams.lead_of(uid)
            if r["role"] == "team_lead":
                user_labels[uid] = "Team lead"
            elif lead_id and lead_id in name_by_id:
                user_labels[uid] = f"{name_by_id[lead_id]}'s team"
            else:
                user_labels[uid] = "Support"

    directory = [
        {
            "id": (uid := str(r["user_id"])),
            "name": r["name"],
            "role": r["role"],
            "teamLabel": user_labels.get(uid, ""),
            "isYou": uid == me.user_id,
        }
        for r in rows
    ]
    return directory, user_labels, team_groups


def _ensure_default_cross_team(app: str, me: Member) -> None:
    """Seeds one Cross-team General room per console on first visit so chat works immediately."""
    if MessageChannel.objects.filter(app=app, pipeline=MessageChannel.Pipeline.CROSS_TEAM).exists():
        return
    with transaction.atomic():
        ch = MessageChannel.objects.create(
            app=app,
            pipeline=MessageChannel.Pipeline.CROSS_TEAM,
            title="Cross-team General",
            created_by_id=me.user_id,
            created_by_name=me.name,
        )
        all_members = list(_member_model(app).objects.values_list("user_id", "name"))
        MessageParticipant.objects.bulk_create(
            [MessageParticipant(channel=ch, user_id=uid, user_name=uname) for uid, uname in all_members],
            ignore_conflicts=True,
        )


def _visible_channels_qs(app: str, me: Member, mode: str):
    qs = MessageChannel.objects.filter(app=app)
    if mode == "support":
        return qs.filter(pipeline=MessageChannel.Pipeline.SUPPORT).order_by("-last_message_at")
    if mode == "all":
        return (
            qs.filter(
                Q(pipeline=MessageChannel.Pipeline.SUPPORT)
                | Q(pipeline=MessageChannel.Pipeline.CROSS_TEAM)
                | Q(participants__user_id=me.user_id)
                | Q(created_by_id=me.user_id)
            )
            .distinct()
            .order_by("-last_message_at")
        )
    return (
        qs.filter(pipeline__in=TEAM_PIPELINES)
        .filter(
            Q(pipeline=MessageChannel.Pipeline.CROSS_TEAM)
            | Q(participants__user_id=me.user_id)
            | Q(created_by_id=me.user_id)
        )
        .distinct()
        .order_by("-last_message_at")
    )


def _channel_access(app: str, me: Member, channel_id: str) -> MessageChannel:
    ch = MessageChannel.objects.filter(app=app, id=parse_uuid(channel_id)).first()
    if ch is None:
        raise not_found("That conversation")
    if ch.pipeline in (MessageChannel.Pipeline.SUPPORT, MessageChannel.Pipeline.CROSS_TEAM):
        return ch
    allowed = (
        str(ch.created_by_id) == me.user_id
        or MessageParticipant.objects.filter(channel=ch, user_id=me.user_id).exists()
    )
    if not allowed:
        raise ApiError(403, "forbidden", "You aren't a participant in this conversation.")
    return ch


def _serialize_channel(ch: MessageChannel, me: Member, last_msg: ChannelMessage | None, unread: int) -> dict:
    # Uses prefetched `participants` cache when called from list_channels (avoids N+1 queries).
    parts = sorted(ch.participants.all(), key=lambda p: p.user_name.lower())
    return {
        "id": str(ch.id),
        "pipeline": ch.pipeline,
        "title": ch.title,
        "status": ch.status,
        "teamId": ch.team_id,
        "createdByName": ch.created_by_name,
        "createdAt": ch.created_at,
        "lastMessageAt": ch.last_message_at,
        "unreadCount": unread,
        "participants": [
            {"id": str(p.user_id), "name": p.user_name, "isYou": str(p.user_id) == me.user_id}
            for p in parts
        ],
        "lastMessage": (
            {
                "id": last_msg.id,
                "senderName": last_msg.sender_name,
                "senderTeam": last_msg.sender_team,
                "body": last_msg.body[:140],
                "sentAt": last_msg.sent_at,
            }
            if last_msg
            else None
        ),
    }


@methods("GET")
def list_channels(request: HttpRequest, app: str) -> HttpResponse:
    me = _me(request, app)
    raw_mode = request.GET.get("pipeline")
    mode = raw_mode if raw_mode in ("support", "team", "all") else "all"
    if mode in ("team", "all"):
        _ensure_default_cross_team(app, me)

    channels = list(_visible_channels_qs(app, me, mode).prefetch_related("participants")[:50])
    ch_ids = [c.id for c in channels]
    read_map = {
        str(cid): lra
        for cid, lra in MessageParticipant.objects.filter(
            channel_id__in=ch_ids, user_id=me.user_id
        ).values_list("channel_id", "last_read_at")
    }

    last_by_channel: dict[str, ChannelMessage] = {}
    unread_by_channel: dict[str, int] = {}
    if ch_ids:
        # Fetch the single newest message per channel cleanly (no global 300-row truncation).
        latest_ids = list(
            MessageChannel.objects.filter(id__in=ch_ids)
            .annotate(
                latest_msg_id=Subquery(
                    ChannelMessage.objects.filter(channel_id=OuterRef("id"))
                    .order_by("-sent_at", "-id")
                    .values("id")[:1]
                )
            )
            .values_list("latest_msg_id", flat=True)
        )
        for msg in ChannelMessage.objects.filter(id__in=[mid for mid in latest_ids if mid is not None]):
            last_by_channel[str(msg.channel_id)] = msg

        # Compute exact per-channel unread counts using each participant's read watermark.
        unread_q = Q()
        for cid in ch_ids:
            last_read = read_map.get(str(cid))
            if last_read is None:
                unread_q |= Q(channel_id=cid)
            else:
                unread_q |= Q(channel_id=cid, sent_at__gt=last_read)
        for row in (
            ChannelMessage.objects.filter(unread_q)
            .exclude(sender_id=me.user_id)
            .values("channel_id")
            .annotate(total=Count("id"))
        ):
            unread_by_channel[str(row["channel_id"])] = int(row["total"])

    directory, _, team_groups = _member_directory(app, me)
    return ok(
        {
            "channels": [
                _serialize_channel(c, me, last_by_channel.get(str(c.id)), unread_by_channel.get(str(c.id), 0))
                for c in channels
            ],
            "directory": directory,
            "teams": team_groups,
            "me": {"id": me.user_id, "name": me.name, "role": me.role},
        }
    )


class CreateChannelBody(BaseModel):
    pipeline: Literal["support", "team", "cross_team", "direct"]
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
    team_id: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] | None = None
    participant_ids: list[str] = Field(default_factory=list, max_length=50)
    body: Annotated[str, StringConstraints(strip_whitespace=True, max_length=4000)] = ""

    model_config = ConfigDict(alias_generator=to_camel)


@methods("POST")
def create_channel(request: HttpRequest, app: str) -> HttpResponse:
    me = _me(request, app)
    ratelimit.hit(f"msg:create:{app}", me.user_id, limit=20, window_seconds=15 * 60)
    body = read_json(request, CreateChannelBody)
    directory, user_labels, team_groups = _member_directory(app, me)
    member_by_id = {m["id"]: m for m in directory}

    validated_team_id: str | None = None
    if body.pipeline == "team" and body.team_id:
        valid_team_ids = {t["id"] for t in team_groups}
        if body.team_id not in valid_team_ids:
            raise ApiError(400, "invalid_input", "That team doesn't exist.")
        validated_team_id = body.team_id

    requested_ids = {str(parse_uuid(pid)) for pid in body.participant_ids if pid}
    valid_ids = {pid for pid in requested_ids if pid in member_by_id}
    valid_ids.add(me.user_id)

    # Support threads automatically enroll leads/admins/owners + requested parties so everyone
    # related receives instant local notifications on their phone & desktop.
    if body.pipeline == "support":
        senior_roles = set(SENIOR.get(app, ()))
        for m in directory:
            if m["role"] in senior_roles:
                valid_ids.add(m["id"])
    elif body.pipeline == "cross_team" and len(valid_ids) == 1:
        # If no specific subset was chosen for cross-team, include the whole console team.
        valid_ids.update(member_by_id.keys())
    elif body.pipeline == "direct":
        others = [pid for pid in valid_ids if pid != me.user_id]
        if len(others) != 1:
            raise ApiError(400, "invalid_input", "Choose one teammate for a direct message.")
        other_id = others[0]
        # Reuse existing 1:1 DM between these two people if one already exists.
        existing = (
            MessageChannel.objects.filter(app=app, pipeline=MessageChannel.Pipeline.DIRECT)
            .filter(participants__user_id=me.user_id)
            .filter(participants__user_id=other_id)
            .first()
        )
        if existing:
            if body.body:
                now = timezone.now()
                ChannelMessage.objects.create(
                    channel=existing,
                    sender_id=me.user_id,
                    sender_name=me.name,
                    sender_team=user_labels.get(me.user_id),
                    body=body.body,
                    sent_at=now,
                )
                MessageChannel.objects.filter(id=existing.id).update(last_message_at=now)
                MessageParticipant.objects.filter(channel=existing, user_id=me.user_id).update(
                    last_read_at=now
                )
            return ok({"id": str(existing.id), "reused": True}, status=200)

    now = timezone.now()
    with transaction.atomic():
        ch = MessageChannel.objects.create(
            app=app,
            pipeline=body.pipeline,
            title=body.title,
            team_id=validated_team_id,
            created_by_id=me.user_id,
            created_by_name=me.name,
            last_message_at=now,
        )
        MessageParticipant.objects.bulk_create(
            [
                MessageParticipant(
                    channel=ch,
                    user_id=pid,
                    user_name=member_by_id[pid]["name"],
                    last_read_at=now if pid == me.user_id else None,
                )
                for pid in valid_ids
                if pid in member_by_id
            ],
            ignore_conflicts=True,
        )
        if body.body:
            ChannelMessage.objects.create(
                channel=ch,
                sender_id=me.user_id,
                sender_name=me.name,
                sender_team=user_labels.get(me.user_id),
                body=body.body,
                sent_at=now,
            )
    if body.pipeline == "support":
        audit(app, me, f'Opened support thread "{ch.title}"', subject=ch.title)
    return ok({"id": str(ch.id)}, status=201)


@methods("GET")
def channel_detail(request: HttpRequest, app: str, channel_id: str) -> HttpResponse:
    me = _me(request, app)
    ch = _channel_access(app, me, channel_id)
    now = timezone.now()
    MessageParticipant.objects.update_or_create(
        channel=ch,
        user_id=me.user_id,
        defaults={"user_name": me.name, "last_read_at": now},
    )
    # Always return the newest 200 messages (ordered chronologically) so >200 messages never disappear.
    messages = list(ChannelMessage.objects.filter(channel=ch).order_by("-sent_at", "-id")[:200])
    messages.reverse()
    last_msg = messages[-1] if messages else None
    return ok(
        {
            "channel": _serialize_channel(ch, me, last_msg, 0),
            "messages": [
                {
                    "id": m.id,
                    "senderId": str(m.sender_id) if m.sender_id else None,
                    "senderName": m.sender_name,
                    "senderTeam": m.sender_team,
                    "isMine": str(m.sender_id) == me.user_id,
                    "body": m.body,
                    "sentAt": m.sent_at,
                }
                for m in messages
            ],
        }
    )


class SendMessageBody(BaseModel):
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]


@methods("POST")
def send_message(request: HttpRequest, app: str, channel_id: str) -> HttpResponse:
    me = _me(request, app)
    ratelimit.hit(f"msg:send:{app}", me.user_id, limit=120, window_seconds=15 * 60)
    ch = _channel_access(app, me, channel_id)
    body = read_json(request, SendMessageBody)
    _, user_labels, _ = _member_directory(app, me)
    now = timezone.now()

    with transaction.atomic():
        MessageParticipant.objects.update_or_create(
            channel=ch,
            user_id=me.user_id,
            defaults={"user_name": me.name, "last_read_at": now},
        )
        msg = ChannelMessage.objects.create(
            channel=ch,
            sender_id=me.user_id,
            sender_name=me.name,
            sender_team=user_labels.get(me.user_id),
            body=body.body,
            sent_at=now,
        )
        updates: dict = {"last_message_at": now}
        if ch.pipeline == MessageChannel.Pipeline.SUPPORT and ch.status == MessageChannel.Status.RESOLVED:
            updates["status"] = MessageChannel.Status.OPEN
        MessageChannel.objects.filter(id=ch.id).update(**updates)

    return ok(
        {
            "message": {
                "id": msg.id,
                "senderId": me.user_id,
                "senderName": msg.sender_name,
                "senderTeam": msg.sender_team,
                "isMine": True,
                "body": msg.body,
                "sentAt": msg.sent_at,
            }
        },
        status=201,
    )


class ChannelStatusBody(BaseModel):
    status: Literal["open", "resolved"]


@methods("POST")
def set_channel_status(request: HttpRequest, app: str, channel_id: str) -> HttpResponse:
    me = _me(request, app)
    ch = _channel_access(app, me, channel_id)
    if ch.pipeline != MessageChannel.Pipeline.SUPPORT:
        raise ApiError(400, "invalid_input", "Only support threads have an open/resolved status.")
    is_senior = me.role in SENIOR.get(app, ())
    is_creator = str(ch.created_by_id) == me.user_id
    if not is_senior and not is_creator:
        raise ApiError(
            403,
            "forbidden",
            "Only leads or the person who opened this thread can change its status.",
        )
    body = read_json(request, ChannelStatusBody)
    MessageChannel.objects.filter(id=ch.id).update(status=body.status)
    verb = "Resolved" if body.status == "resolved" else "Reopened"
    audit(app, me, f'{verb} support thread "{ch.title}"', subject=ch.title)
    return ok({"ok": True, "status": body.status})
