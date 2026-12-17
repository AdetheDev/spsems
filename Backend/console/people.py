"""Inviting teammates, console access requests, and changing or removing teammates."""

from datetime import timedelta
from typing import Annotated, Literal

from django.conf import settings
from django.db import IntegrityError, transaction
from django.http import HttpRequest, HttpResponse
from django.utils import timezone
from pydantic import BaseModel, StringConstraints

from core import access_mail
from core.http import ApiError, camel_all, methods, not_found, ok, parse_uuid, read_json
from core.members import Member, audit, change_member, display_name, find_member
from core.models import AuthUser
from core.session import require_session
from core.supabase import get_gateway

from .models import ConsoleAccessRequest, ConsoleMember
from .views import APP, require_lead

ROLE_LABEL = {"team_lead": "Team lead", "support": "Support"}
Role = Literal["team_lead", "support"]


class InviteBody(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    email: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, to_lower=True, max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$"
        ),
    ]
    role: Role


@methods("POST")
def invite(request: HttpRequest) -> HttpResponse:
    me = require_lead(request)
    body = read_json(request, InviteBody)
    user_id = get_gateway().invite(body.email, body.name, f"{settings.APP_URLS[APP]}/reset-password")
    email_sent = user_id is not None
    if user_id is None:
        # They already have an account (perhaps from Legend Labs): add them without an email.
        user_id = AuthUser.objects.filter(email__iexact=body.email).values_list("id", flat=True).first()
        if user_id is None:
            raise RuntimeError("invite refused but no matching account")
    try:
        with transaction.atomic():
            ConsoleMember.objects.create(user_id=user_id, name=body.name, role=body.role)
    except IntegrityError:
        if not email_sent:
            raise ApiError(409, "already_member", "That person is already on the team.") from None
        # Invited before but never set a password (the link expired, say): Supabase has just
        # emailed a new link. Their name, role and projects stay as they were.
        audit(APP, me, f"Sent {body.email} a new invite link")
        return ok({"ok": True, "emailSent": True})
    audit(APP, me, f"Invited {body.name} as {ROLE_LABEL[body.role]}")
    return ok({"ok": True, "emailSent": email_sent}, status=201)


# ---- Access requests ----------------------------------------------------------------------------


@methods("GET", "POST")
def access_requests(request: HttpRequest) -> HttpResponse:
    if request.method == "POST":
        return _ask_for_access(request)
    require_lead(request)
    waiting = ConsoleAccessRequest.objects.filter(status="waiting").order_by("created_at")
    decided = ConsoleAccessRequest.objects.exclude(status="waiting").filter(
        decided_at__gt=timezone.now() - timedelta(days=30)
    )
    return ok(
        {
            "waiting": camel_all(waiting.values("id", "name", "email", "created_at")),
            "decided": camel_all(
                decided.order_by("-decided_at").values("id", "name", "status", "decided_at")
            ),
        }
    )


def _ask_for_access(request: HttpRequest) -> HttpResponse:
    """From the "no access" screen: anyone signed in who isn't on the team yet.

    The console asks for two-step sign-in only once someone is on the team (they can't set it up
    before), so asking works with just the password. It only records who asked.
    """
    session = require_session(request, APP, allow_partial=True)
    if find_member(APP, session.user_id):
        raise ApiError(409, "already_member", "You're already on the team.")
    recent = ConsoleAccessRequest.objects.filter(
        user_id=session.user_id, created_at__gt=timezone.now() - timedelta(days=1)
    ).count()
    if recent >= 3:
        raise ApiError(429, "rate_limited", "You've asked several times today. Try again tomorrow.")
    name = display_name(session.user_id, session.email)
    try:
        with transaction.atomic():
            ConsoleAccessRequest.objects.create(user_id=session.user_id, name=name, email=session.email)
    except IntegrityError:
        raise ApiError(
            409, "already_requested", "You've already asked. The team lead will look at it soon."
        ) from None
    audit(APP, Member(session.user_id, name, ""), "Asked for console access")
    access_mail.request_received(APP, name=name, email=session.email)
    return ok({"ok": True}, status=201)


@methods("GET")
def my_request(request: HttpRequest) -> HttpResponse:
    """The waiting screen asks this to see whether it has been decided yet."""
    session = require_session(request, APP, allow_partial=True)
    latest = ConsoleAccessRequest.objects.filter(user_id=session.user_id).order_by("-created_at").first()
    return ok(
        {
            "status": latest.status if latest else None,
            "isMember": find_member(APP, session.user_id) is not None,
        }
    )


class DecisionBody(BaseModel):
    outcome: Literal["approved", "declined"]


@methods("POST")
def decide(request: HttpRequest, request_id: str) -> HttpResponse:
    me = require_lead(request)
    body = read_json(request, DecisionBody)
    with transaction.atomic():
        req = ConsoleAccessRequest.objects.select_for_update().filter(id=parse_uuid(request_id)).first()
        if req is None:
            raise not_found("That request")
        if req.status != "waiting":
            raise ApiError(409, "already_decided", "Someone already decided this request.")
        req.status = body.outcome
        req.decided_at = timezone.now()
        req.decided_by_id = me.user_id
        req.save(update_fields=["status", "decided_at", "decided_by"])
        if body.outcome == "approved":
            # New people start as Support; a team lead can promote them afterwards.
            ConsoleMember.objects.get_or_create(
                user_id=req.user_id, defaults={"name": req.name, "role": "support"}
            )
    verb = "Approved" if body.outcome == "approved" else "Declined"
    audit(APP, me, f"{verb} {req.name}'s request for console access")
    access_mail.request_decided(
        APP, email=req.email, name=req.name, approved=body.outcome == "approved", role_label="Support"
    )
    return ok({"ok": True})


# ---- Changing teammates -------------------------------------------------------------------------


class RoleBody(BaseModel):
    role: Role


@methods("POST")
def change_role(request: HttpRequest, member_id: str) -> HttpResponse:
    me = require_lead(request)
    body = read_json(request, RoleBody)
    before = change_member(APP, me, str(parse_uuid(member_id)), role=body.role, top_role="team_lead")
    if before.role != body.role:
        audit(APP, me, f"Made {before.name} {ROLE_LABEL[body.role]}")
    return ok({"ok": True})


@methods("POST")
def remove(request: HttpRequest, member_id: str) -> HttpResponse:
    me = require_lead(request)
    before = change_member(APP, me, str(parse_uuid(member_id)), role=None, top_role="team_lead")
    audit(APP, me, f"Removed {before.name} from the team")
    return ok({"ok": True})
