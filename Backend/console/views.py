"""
The SPSEMS console API, mounted at /console/. Every view needs a fully signed-in member of the
SPSEMS team (two-step sign-in included).

Team leads manage institutions, setup codes and the team; support members answer requests.
"""

from typing import Annotated

from django.db import transaction
from django.db.models import Case, F, IntegerField, OuterRef, Subquery, Value, When
from django.http import HttpRequest, HttpResponse
from django.utils import timezone
from pydantic import BaseModel, StringConstraints

from core.http import ApiError, camel, camel_all, forbidden, methods, not_found, ok, parse_uuid, read_json
from core.members import Member, audit, find_member, initials, touch_member, two_step_on
from core.models import Profile
from core.profile import summary as profile_summary
from core.session import require_session

from .models import ConsoleAuditEntry, ConsoleMember, SupportMessage, SupportRequest

APP = "console"


def require_member(request: HttpRequest, *roles: str) -> Member:
    session = require_session(request, APP)
    member = find_member(APP, session.user_id)
    if member is None:
        raise ApiError(403, "no_access", "Your account isn't on the SPSEMS team.")
    if roles and member.role not in roles:
        raise forbidden("Only a team lead can do that.")
    touch_member(APP, member.user_id)
    return member


def require_lead(request: HttpRequest) -> Member:
    return require_member(request, "team_lead")


@methods("GET")
def me(request: HttpRequest) -> HttpResponse:
    m = require_member(request)
    return ok(
        {
            "id": m.user_id,
            "name": m.name,
            "initials": initials(m.name),
            "role": m.role,
            "labsAccess": find_member("labs", m.user_id) is not None,
            **profile_summary(m.user_id),
        }
    )


# ---- Support ------------------------------------------------------------------------------------

REQUEST_FIELDS = {
    "institution_name": F("institution__name"),
    "institution_short_name": F("institution__short_name"),
    "assigned_to_name": F("assigned_to__name"),
}


@methods("GET")
def support_list(request: HttpRequest) -> HttpResponse:
    require_member(request)
    rows = (
        SupportRequest.objects.annotate(
            **REQUEST_FIELDS,
            solved_last=Case(
                When(status="solved", then=Value(1)), default=Value(0), output_field=IntegerField()
            ),
        )
        .order_by("solved_last", "-opened_at")
        .values("id", "subject", "status", "opened_at", "institution_id", *REQUEST_FIELDS)[:200]
    )
    return ok({"requests": camel_all(rows)})


def _load(request_id: str) -> SupportRequest:
    found = SupportRequest.objects.filter(id=parse_uuid(request_id)).first()
    if found is None:
        raise not_found("That support request")
    return found


@methods("GET")
def support_detail(request: HttpRequest, request_id: str) -> HttpResponse:
    require_member(request)
    row = (
        SupportRequest.objects.filter(id=parse_uuid(request_id))
        .annotate(**REQUEST_FIELDS)
        .values(
            "id",
            "subject",
            "status",
            "opened_at",
            "solved_at",
            "institution_id",
            "assigned_to_id",
            *REQUEST_FIELDS,
        )
        .first()
    )
    if row is None:
        raise not_found("That support request")
    messages = [
        {
            "id": m.id,
            "authorName": m.author_name,
            "fromTeam": m.author_id is not None,
            "body": m.body,
            "sentAt": m.sent_at,
        }
        for m in SupportMessage.objects.filter(request_id=row["id"]).order_by("sent_at", "id")
    ]
    return ok({"request": camel(row), "messages": messages})


@methods("POST")
def support_assign(request: HttpRequest, request_id: str) -> HttpResponse:
    me_ = require_member(request)
    with transaction.atomic():
        req = SupportRequest.objects.select_for_update().filter(id=parse_uuid(request_id)).first()
        if req is None:
            raise not_found("That support request")
        if req.status == SupportRequest.Status.SOLVED:
            raise ApiError(409, "solved", "This request is already solved.")
        req.assigned_to_id = me_.user_id
        if req.status == SupportRequest.Status.NEW:
            req.status = SupportRequest.Status.OPEN
        req.save(update_fields=["assigned_to", "status"])
    audit(APP, me_, "Took support request", subject=req.subject, institution_id=req.institution_id)
    return ok({"ok": True})


@methods("POST")
def support_solve(request: HttpRequest, request_id: str) -> HttpResponse:
    me_ = require_member(request)
    req = _load(request_id)
    if req.status != SupportRequest.Status.SOLVED:
        req.status = SupportRequest.Status.SOLVED
        req.solved_at = timezone.now()
        req.save(update_fields=["status", "solved_at"])
        audit(APP, me_, "Marked solved", subject=req.subject, institution_id=req.institution_id)
    return ok({"ok": True})


class ReplyBody(BaseModel):
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=10_000)]


@methods("POST")
def support_reply(request: HttpRequest, request_id: str) -> HttpResponse:
    me_ = require_member(request)
    body = read_json(request, ReplyBody)
    req = _load(request_id)
    if req.status == SupportRequest.Status.SOLVED:
        raise ApiError(409, "solved", "This request is already solved.")
    with transaction.atomic():
        message = SupportMessage.objects.create(
            request=req, author_id=me_.user_id, author_name=f"{me_.name}, SPSEMS", body=body.body
        )
        SupportRequest.objects.filter(id=req.id, status="new").update(status="open")
    message.refresh_from_db(fields=["sent_at"])
    # TODO: email the reply to the project office once outbound email is set up.
    audit(APP, me_, "Replied to", subject=req.subject, institution_id=req.institution_id)
    return ok(
        {
            "message": {
                "id": message.id,
                "authorName": message.author_name,
                "fromTeam": True,
                "body": message.body,
                "sentAt": message.sent_at,
            }
        },
        status=201,
    )


# ---- Team and audit log -------------------------------------------------------------------------


@methods("GET")
def team(request: HttpRequest) -> HttpResponse:
    me_ = require_member(request)
    rows = (
        ConsoleMember.objects.annotate(
            two_step_on=two_step_on(),
            username=Subquery(Profile.objects.filter(user_id=OuterRef("user_id")).values("username")[:1]),
        )
        .order_by("created_at")
        .values("name", "username", "role", "last_active_at", "two_step_on", id=F("user_id"))
    )
    return ok({"members": [{**camel(r), "isYou": str(r["id"]) == me_.user_id} for r in rows]})


@methods("GET")
def audit_log(request: HttpRequest) -> HttpResponse:
    """Newest first. Restricted to team leads (matches Legend Labs owner/admin policy)."""
    require_lead(request)
    rows = ConsoleAuditEntry.objects.select_related("institution").order_by("-at", "-id")[:1000]
    entries = [
        {
            "id": str(e.id),
            "at": e.at,
            "who": e.actor_name,
            "action": e.action,
            "subject": e.subject,
            "institution": e.institution.name if e.institution else None,
        }
        for e in rows
    ]
    return ok({"entries": entries})
