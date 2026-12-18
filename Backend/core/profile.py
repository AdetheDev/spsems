"""
Your profile, in either app: display name, username, bio and photo, plus a dashboard of your own
activity in that app. Mounted at /console/profile/ and /labs/profile/.

The photo is shrunk to a small square in the browser before upload and kept in Postgres; GET
avatar/<user_id> serves it to signed-in members of the same app.
"""

import base64
import binascii
import re
from datetime import timedelta
from typing import Annotated

from django.db import IntegrityError, transaction
from django.db.models import Count, Max, Q
from django.db.models.functions import TruncDate
from django.http import HttpRequest, HttpResponse
from django.utils import timezone
from pydantic import AfterValidator, BaseModel, StringConstraints

from .http import ApiError, methods, not_found, ok, parse_uuid, read_json
from .members import Member, audit, find_member, initials, touch_member
from .models import Profile
from .session import require_session

DAYS = 30
MAX_AVATAR_BYTES = 40 * 1024
IMAGE_TYPES = {b"RIFF": "image/webp", b"\x89PNG": "image/png", b"\xff\xd8\xff": "image/jpeg"}
TEAM_NAMES = {"console": "SPSEMS", "labs": "Legend Labs"}


def _me(request: HttpRequest, app: str) -> Member:
    session = require_session(request, app)
    member = find_member(app, session.user_id)
    if member is None:
        raise ApiError(403, "no_access", f"Your account isn't on the {TEAM_NAMES[app]} team.")
    touch_member(app, member.user_id)
    return member


def avatar_url(profile: Profile | None) -> str | None:
    """The frontends serve the backend at /api, so this works from either app."""
    if profile is None or not profile.avatar_version or profile.avatar_type is None:
        return None
    return f"/api/profile/avatar/{profile.user_id}?v={profile.avatar_version}"


def summary(user_id: str) -> dict:
    """The bits every page needs for the side panel: username and photo."""
    profile = Profile.objects.filter(user_id=user_id).defer("avatar").first()
    return {"username": profile.username if profile else None, "avatarUrl": avatar_url(profile)}


# ---- Reading -------------------------------------------------------------------------------------


def _daily(rows) -> list[dict]:
    """Counts per day for the last DAYS days, oldest first, including empty days."""
    counts = {r["day"]: r["n"] for r in rows}
    today = timezone.now().date()
    days = [today - timedelta(days=i) for i in range(DAYS - 1, -1, -1)]
    return [{"day": d.isoformat(), "count": counts.get(d, 0)} for d in days]


# What each line on the activity chart counts, in chart order (the order picks its colour).
# Matched against the start of each audit entry's text; anything unmatched is "other".
SERIES = {
    "labs": [
        ("sign_ins", "Sign-ins and security", ("Signed in", "Turned on two-step", "Used a recovery")),
        ("deploys", "Deploys", ("Recorded a",)),
        (
            "projects",
            "Projects",
            (
                *("Created project", "Moved ", "Added ", "Removed ", "Connected ", "Disconnected "),
                *("Updated the Vercel", "Made a new GitHub", "Added the console", "Changed the console"),
                *("Removed the console", "Set the address", "Stopped checking", "Set up analytics"),
            ),
        ),
        ("team", "Team and access", ("Invited", "Made ", "Sent ", "Approved", "Declined", "Joined ")),
        ("profile", "Profile and settings", ("Updated their", "Changed their", "Removed their", "Changed ")),
    ],
    "console": [
        ("sign_ins", "Sign-ins and security", ("Signed in", "Turned on two-step", "Used a recovery")),
        ("support", "Support", ("Took support", "Replied to", "Marked solved")),
        ("institutions", "Institutions", ("Added institution", "Issued a setup", "Revoked a setup")),
        ("team", "Team and access", ("Invited", "Made ", "Sent ", "Approved", "Declined", "Removed ")),
        ("profile", "Profile and settings", ("Updated their", "Changed their", "Removed their", "Changed ")),
    ],
}


def _series_key(app: str, action: str) -> str:
    # "Removed X from the team" is team; other "Removed ..." in Labs are project changes.
    if action.endswith("from the team"):
        return "team"
    for key, _, starts in SERIES[app]:
        if action.startswith(starts):
            return key
    return "profile"


def _activity_series(app: str, rows) -> dict:
    """Per-day counts for each kind of activity over the last DAYS days, oldest day first."""
    today = timezone.now().date()
    days = [today - timedelta(days=i) for i in range(DAYS - 1, -1, -1)]
    index = {d: i for i, d in enumerate(days)}
    counts = {key: [0] * DAYS for key, _, _ in SERIES[app]}
    for row in rows:
        i = index.get(row["day"])
        if i is not None:
            counts[_series_key(app, row["action"])][i] += row["n"]
    return {
        "days": [d.isoformat() for d in days],
        "series": [{"key": k, "label": label, "counts": counts[k]} for k, label, _ in SERIES[app]],
    }


def _activity(model, user_id: str, app: str) -> dict:
    since = timezone.now() - timedelta(days=DAYS)
    mine = model.objects.filter(actor_id=user_id)
    recent = mine.filter(at__gte=since)
    sign_ins = Q(action__startswith="Signed in")
    return {
        "signInsLast30": recent.filter(sign_ins).count(),
        "actionsLast30": recent.exclude(sign_ins).count(),
        "actionsAllTime": mine.exclude(sign_ins).count(),
        "daily": _daily(recent.annotate(day=TruncDate("at")).values("day").annotate(n=Count("id"))),
        "byKind": _activity_series(
            app, recent.annotate(day=TruncDate("at")).values("day", "action").annotate(n=Count("id"))
        ),
        "recent": list(mine.order_by("-at").values("at", "action")[:8]),
    }


def _labs_contribution(user_id: str) -> dict:
    from labs.models import Deploy, Project, ProjectMember

    since = timezone.now() - timedelta(days=DAYS)
    deploys = Deploy.objects.filter(by_id=user_id)
    project_ids = ProjectMember.objects.filter(member_id=user_id).values("project_id")
    per_project = {
        r["environment__project_id"]: r
        for r in deploys.values("environment__project_id").annotate(n=Count("id"), last=Max("at"))
    }
    projects = [
        {
            "id": p["id"],
            "name": p["name"],
            "stage": p["stage"],
            "yourDeploys": per_project.get(p["id"], {}).get("n", 0),
            "yourLastDeployAt": per_project.get(p["id"], {}).get("last"),
        }
        for p in Project.objects.filter(id__in=project_ids).order_by("name").values("id", "name", "stage")
    ]
    return {
        "deploys": {
            "total": deploys.count(),
            "succeeded": deploys.filter(result="succeeded").count(),
            "failed": deploys.filter(result="failed").count(),
            "last30": deploys.filter(at__gte=since).count(),
        },
        "projects": projects,
    }


def _console_contribution(user_id: str) -> dict:
    from console.models import SupportMessage, SupportRequest

    since = timezone.now() - timedelta(days=DAYS)
    replies = SupportMessage.objects.filter(author_id=user_id)
    assigned = SupportRequest.objects.filter(assigned_to_id=user_id)
    return {
        "support": {
            "replies": replies.count(),
            "repliesLast30": replies.filter(sent_at__gte=since).count(),
            "solved": assigned.filter(status="solved").count(),
            "open": assigned.exclude(status="solved").count(),
        }
    }


@methods("GET", "POST")
def profile(request: HttpRequest, app: str) -> HttpResponse:
    if request.method == "POST":
        return _update(request, app)
    me = _me(request, app)
    from console.models import ConsoleAuditEntry, ConsoleMember
    from labs.models import LabsAuditEntry, LabsMember

    member_model, audit_model = (
        (LabsMember, LabsAuditEntry) if app == "labs" else (ConsoleMember, ConsoleAuditEntry)
    )
    joined = member_model.objects.filter(user_id=me.user_id).values_list("created_at", flat=True).first()
    row = Profile.objects.filter(user_id=me.user_id).defer("avatar").first()
    contribution = _labs_contribution(me.user_id) if app == "labs" else _console_contribution(me.user_id)
    return ok(
        {
            "profile": {
                "id": me.user_id,
                "name": me.name,
                "initials": initials(me.name),
                "role": me.role,
                "username": row.username if row else None,
                "bio": row.bio if row else "",
                "avatarUrl": avatar_url(row),
                "joinedAt": joined,
            },
            "activity": _activity(audit_model, me.user_id, app),
            **contribution,
        }
    )


# ---- Changing ------------------------------------------------------------------------------------


def _username(value: str) -> str:
    value = value.lower()
    if value and not re.fullmatch(r"[a-z0-9_]{3,30}", value):
        raise ValueError("Use 3 to 30 letters, numbers or underscores.")
    return value


class ProfileBody(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    # Empty clears it.
    username: Annotated[
        str, StringConstraints(strip_whitespace=True, max_length=30), AfterValidator(_username)
    ] = ""
    bio: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] = ""


def _update(request: HttpRequest, app: str) -> HttpResponse:
    me = _me(request, app)
    body = read_json(request, ProfileBody)
    from console.models import ConsoleMember
    from labs.models import LabsMember

    try:
        with transaction.atomic():
            Profile.objects.update_or_create(
                user_id=me.user_id,
                defaults={"username": body.username or None, "bio": body.bio, "updated_at": timezone.now()},
            )
            # One name for the person in both apps.
            for model in (LabsMember, ConsoleMember):
                model.objects.filter(user_id=me.user_id).update(name=body.name)
    except IntegrityError:
        raise ApiError(409, "username_taken", "Someone already has that username. Choose another.") from None
    audit(app, me, "Updated their profile")
    return ok({"ok": True})


class AvatarBody(BaseModel):
    # A data: URL, as canvas.toDataURL gives it. Empty removes the photo.
    image: Annotated[str, StringConstraints(max_length=60_000)]


@methods("POST")
def avatar(request: HttpRequest, app: str) -> HttpResponse:
    me = _me(request, app)
    body = read_json(request, AvatarBody)
    if not body.image:
        Profile.objects.filter(user_id=me.user_id).update(avatar=None, avatar_type=None, avatar_version=0)
        audit(app, me, "Removed their photo")
        return ok({"ok": True, "avatarUrl": None})

    head, _, data = body.image.partition(",")
    try:
        raw = base64.b64decode(data, validate=True) if head.endswith(";base64") else b""
    except (binascii.Error, ValueError):
        raw = b""
    kind = next((t for magic, t in IMAGE_TYPES.items() if raw.startswith(magic)), None)
    if kind == "image/webp" and raw[8:12] != b"WEBP":
        kind = None
    if not raw or kind is None:
        raise ApiError(400, "invalid_image", "Use a PNG, JPEG or WebP image.")
    if len(raw) > MAX_AVATAR_BYTES:
        raise ApiError(400, "image_too_large", "That image is too large. Try a smaller one.")

    with transaction.atomic():
        row, _ = Profile.objects.select_for_update().get_or_create(user_id=me.user_id)
        row.avatar, row.avatar_type = raw, kind
        row.avatar_version = (row.avatar_version or 0) + 1
        row.updated_at = timezone.now()
        row.save()
    audit(app, me, "Changed their photo")
    return ok({"ok": True, "avatarUrl": avatar_url(row)})


@methods("GET")
def avatar_image(request: HttpRequest, app: str, user_id: str) -> HttpResponse:
    """A member's photo, for other signed-in members of the same app."""
    _me(request, app)
    uid = parse_uuid(user_id)
    if find_member(app, str(uid)) is None:
        raise not_found("That photo")
    row = Profile.objects.filter(user_id=uid).values("avatar", "avatar_type").first()
    if not row or row["avatar"] is None:
        raise not_found("That photo")
    response = HttpResponse(bytes(row["avatar"]), content_type=row["avatar_type"])
    # The URL changes with every new photo, so it can be kept.
    response["Cache-Control"] = "private, max-age=31536000, immutable"
    return response
