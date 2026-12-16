"""Overview, institutions and setup codes. Everyone on the team can read; team leads change."""

import hashlib
import hmac
from datetime import datetime, timedelta
from typing import Annotated

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.http import HttpRequest, HttpResponse
from django.utils import timezone
from pydantic import BaseModel, StringConstraints

from core import recovery
from core.http import ApiError, methods, not_found, ok, parse_uuid, read_json
from core.members import audit, two_step_on

from .models import ConsoleAuditEntry, ConsoleMember, Institution, SetupCode, SupportRequest
from .views import APP, require_lead, require_member

SETUP_CODE_LIFETIME = timedelta(days=14)
UNSOLVED = Q(status__in=["new", "open"])


# ---- Overview -----------------------------------------------------------------------------------


@methods("GET")
def overview(request: HttpRequest) -> HttpResponse:
    me = require_member(request)
    support = SupportRequest.objects.aggregate(
        open=Count("id", filter=UNSOLVED),
        unassigned=Count("id", filter=UNSOLVED & Q(assigned_to__isnull=True)),
        mine=Count("id", filter=UNSOLVED & Q(assigned_to_id=me.user_id)),
    )
    team = ConsoleMember.objects.annotate(on=two_step_on()).aggregate(
        size=Count("user_id"), without_two_step=Count("user_id", filter=Q(on=False))
    )
    recent = ConsoleAuditEntry.objects.select_related("institution").order_by("-at", "-id")[:6]
    return ok(
        {
            "support": support,
            "institutions": Institution.objects.count(),
            "activeSetupCodes": _active_codes().count(),
            "team": {"size": team["size"], "withoutTwoStep": team["without_two_step"]},
            "recent": [
                {
                    "id": str(e.id),
                    "at": e.at,
                    "who": e.actor_name,
                    "action": e.action,
                    "subject": e.subject,
                    "institution": e.institution.name if e.institution else None,
                }
                for e in recent
            ],
        }
    )


# ---- Institutions -------------------------------------------------------------------------------


class InstitutionBody(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=200)]
    shortName: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=30)]


@methods("GET", "POST")
def institutions(request: HttpRequest) -> HttpResponse:
    if request.method == "POST":
        return _add_institution(request)
    require_member(request)
    rows = Institution.objects.annotate(
        open_support=Count(
            "support_requests", filter=Q(support_requests__status__in=["new", "open"]), distinct=True
        ),
    ).order_by("name")
    active = dict(
        _active_codes().values("institution_id").annotate(n=Count("id")).values_list("institution_id", "n")
    )
    return ok(
        {
            "institutions": [
                {
                    "id": i.id,
                    "name": i.name,
                    "shortName": i.short_name,
                    "createdAt": i.created_at,
                    "openSupport": i.open_support,
                    "activeSetupCodes": active.get(i.id, 0),
                }
                for i in rows
            ]
        }
    )


def _add_institution(request: HttpRequest) -> HttpResponse:
    me = require_lead(request)
    body = read_json(request, InstitutionBody)
    try:
        with transaction.atomic():
            inst = Institution.objects.create(name=body.name, short_name=body.shortName.upper())
    except IntegrityError:
        raise ApiError(409, "already_exists", "An institution already uses that short name.") from None
    audit(APP, me, "Added institution", subject=inst.name, institution_id=inst.id)
    return ok({"institution": {"id": inst.id, "name": inst.name, "shortName": inst.short_name}}, status=201)


@methods("GET")
def institution_detail(request: HttpRequest, institution_id: str) -> HttpResponse:
    require_member(request)
    inst = Institution.objects.filter(id=parse_uuid(institution_id)).first()
    if inst is None:
        raise not_found("That institution")
    requests = SupportRequest.objects.filter(institution=inst).order_by("-opened_at")[:50]
    codes = SetupCode.objects.filter(institution=inst).order_by("-created_at")[:50]
    return ok(
        {
            "institution": {
                "id": inst.id,
                "name": inst.name,
                "shortName": inst.short_name,
                "createdAt": inst.created_at,
            },
            "support": [
                {"id": r.id, "subject": r.subject, "status": r.status, "openedAt": r.opened_at}
                for r in requests
            ],
            "setupCodes": [_code_json(c, inst) for c in codes],
        }
    )


# ---- Setup codes --------------------------------------------------------------------------------


def _active_codes():
    return SetupCode.objects.filter(
        used_at__isnull=True, revoked_at__isnull=True, expires_at__gt=timezone.now()
    )


def hash_setup_code(code: str) -> str:
    """Keyed hash, separate from recovery codes' so one kind can never stand in for the other."""
    message = f"setup-code:{recovery.normalize(code)}".encode()
    return hmac.new(settings.RECOVERY_CODE_PEPPER.encode(), message, hashlib.sha256).hexdigest()


def _status(c: SetupCode, now: datetime) -> str:
    if c.used_at:
        return "used"
    if c.revoked_at:
        return "revoked"
    return "expired" if c.expires_at <= now else "active"


def _code_json(c: SetupCode, inst: Institution | None = None) -> dict:
    inst = inst or c.institution
    return {
        "id": c.id,
        "institutionId": inst.id,
        "institutionName": inst.name,
        "lastFour": c.last_four,
        "createdByName": c.created_by_name,
        "createdAt": c.created_at,
        "expiresAt": c.expires_at,
        "usedAt": c.used_at,
        "status": _status(c, timezone.now()),
    }


class IssueBody(BaseModel):
    institutionId: str


@methods("GET", "POST")
def setup_codes(request: HttpRequest) -> HttpResponse:
    if request.method == "POST":
        return _issue_code(request)
    require_member(request)
    rows = SetupCode.objects.select_related("institution").order_by("-created_at")[:200]
    return ok({"setupCodes": [_code_json(c) for c in rows]})


def _issue_code(request: HttpRequest) -> HttpResponse:
    me = require_lead(request)
    body = read_json(request, IssueBody)
    inst = Institution.objects.filter(id=parse_uuid(body.institutionId)).first()
    if inst is None:
        raise ApiError(400, "invalid_input", "Pick an institution.")
    code = recovery.generate(1)[0]
    row = SetupCode.objects.create(
        institution=inst,
        code_hash=hash_setup_code(code),
        last_four=recovery.normalize(code)[-4:],
        created_by_id=me.user_id,
        created_by_name=me.name,
        expires_at=timezone.now() + SETUP_CODE_LIFETIME,
    )
    row.refresh_from_db(fields=["created_at"])
    audit(APP, me, "Issued a setup code", subject=f"…{row.last_four}", institution_id=inst.id)
    # The only time the code itself is ever sent.
    return ok({"code": code, "setupCode": _code_json(row, inst)}, status=201)


@methods("POST")
def revoke_setup_code(request: HttpRequest, code_id: str) -> HttpResponse:
    me = require_lead(request)
    row = SetupCode.objects.select_related("institution").filter(id=parse_uuid(code_id)).first()
    if row is None:
        raise not_found("That setup code")
    if _status(row, timezone.now()) != "active":
        raise ApiError(409, "not_active", "That code can't be used any more, so there's nothing to revoke.")
    row.revoked_at = timezone.now()
    row.save(update_fields=["revoked_at"])
    audit(APP, me, "Revoked a setup code", subject=f"…{row.last_four}", institution_id=row.institution_id)
    return ok({"setupCode": _code_json(row)})
