"""
Legend Labs ERP Phase 1 API views:
- Clients & Contacts (Owner / Admin)
- Deals Pipeline + One-Click "Won -> Provision Project" (Owner / Admin)
- Project Commercial Hub: Client link, Contracts, Milestones, Billable Change Requests
  (Owner / Admin full access; Developers see assigned project milestones without monetary amounts)
"""

import re
from datetime import date
from decimal import Decimal
from typing import Annotated, Any, Literal

from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.http import HttpRequest, HttpResponse
from django.utils import timezone
from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints
from pydantic.alias_generators import to_camel

from core import ratelimit
from core.http import ApiError, methods, not_found, ok, parse_slug, parse_uuid, read_json
from core.members import audit
from core.models import Task
from labs.changes import _https_only
from labs.models import Environment, LabsMember, Project, ProjectMember
from labs.views import APP, require_member

from .models import ChangeRequest, Client, ClientContact, Contract, Deal, Milestone

CurrencyCode = Literal["NGN", "USD", "GBP", "EUR"]
BillingModelCode = Literal["fixed", "tm", "retainer", "saas"]
ClientStatusCode = Literal["lead", "active", "retainer", "paused", "churned"]
DealStageCode = Literal["lead", "discovery", "proposal", "negotiation", "won", "lost"]
ContractStatusCode = Literal["draft", "active", "completed", "cancelled"]
MilestoneStatusCode = Literal["planned", "in_progress", "client_review", "approved", "invoiced"]
ChangeRequestStatusCode = Literal["draft", "sent", "approved", "declined"]


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")[:60]
    return slug or "client"


def _project(project_id: str) -> Project:
    proj = Project.objects.select_related("client").filter(id=parse_slug(project_id)).first()
    if proj is None:
        raise not_found("That project")
    return proj


def _client(client_id: str) -> Client:
    row = Client.objects.select_related("account_owner").filter(id=parse_uuid(client_id)).first()
    if row is None:
        raise not_found("That client")
    return row


def _optional_https(value: str | None) -> str | None:
    if not value:
        return None
    return _https_only(value)


# ---- Clients & Contacts -------------------------------------------------------------------------


class ClientBody(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=160)]
    slug: Annotated[str, StringConstraints(strip_whitespace=True, max_length=63)] | None = None
    status: ClientStatusCode = "active"
    currency: CurrencyCode = "NGN"
    billing_email: Annotated[str, StringConstraints(strip_whitespace=True, max_length=254)] | None = None
    tax_id: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] | None = None
    billing_address: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] = ""
    notes: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""
    account_owner_id: str | None = None

    model_config = ConfigDict(alias_generator=to_camel)


class ContactBody(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
    email: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=254)]
    phone: Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)] = ""
    role_title: Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)] = ""
    is_primary: bool = False
    is_billing: bool = False

    model_config = ConfigDict(alias_generator=to_camel)


@methods("GET", "POST")
def clients_view(request: HttpRequest) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    if request.method == "POST":
        ratelimit.hit("erp:client:write", me.user_id, limit=40, window_seconds=15 * 60)
        body = read_json(request, ClientBody)
        slug = parse_slug(body.slug) if body.slug else parse_slug(_slugify(body.name))
        owner_id = parse_uuid(body.account_owner_id) if body.account_owner_id else me.user_id
        if not LabsMember.objects.filter(user_id=owner_id).exists():
            raise ApiError(400, "invalid_input", "Account owner must be a Legend Labs member.")
        try:
            with transaction.atomic():
                c = Client.objects.create(
                    name=body.name,
                    slug=slug,
                    status=body.status,
                    currency=body.currency,
                    billing_email=body.billing_email or None,
                    tax_id=body.tax_id or None,
                    billing_address=body.billing_address,
                    notes=body.notes,
                    account_owner_id=owner_id,
                )
        except IntegrityError:
            raise ApiError(409, "already_exists", "A client with that slug already exists.") from None
        audit(APP, me, f"Added client {c.name}")
        return ok({"id": str(c.id), "slug": c.slug}, status=201)

    rows = list(
        Client.objects.select_related("account_owner")
        .annotate(
            project_count=Count("projects", distinct=True),
            deal_count=Count("deals", distinct=True),
            active_contracts=Count("contracts", filter=Q(contracts__status="active"), distinct=True),
        )
        .order_by("name")
    )
    contract_totals: dict[str, dict[str, int]] = {}
    for cid, cur, val in Contract.objects.exclude(status="cancelled").values_list(
        "client_id", "currency", "total_value_minor"
    ):
        bucket = contract_totals.setdefault(str(cid), {})
        bucket[cur] = bucket.get(cur, 0) + int(val)

    totals_by_currency: dict[str, int] = {}
    for per_client in contract_totals.values():
        for cur, amt in per_client.items():
            totals_by_currency[cur] = totals_by_currency.get(cur, 0) + amt

    members = [
        {"id": str(uid), "name": name}
        for uid, name in LabsMember.objects.order_by("name").values_list("user_id", "name")
    ]
    return ok(
        {
            "clients": [
                {
                    "id": str(c.id),
                    "name": c.name,
                    "slug": c.slug,
                    "status": c.status,
                    "currency": c.currency,
                    "billingEmail": c.billing_email,
                    "accountOwnerId": str(c.account_owner_id) if c.account_owner_id else None,
                    "accountOwnerName": c.account_owner.name if c.account_owner else None,
                    "projectCount": c.project_count,
                    "dealCount": c.deal_count,
                    "activeContracts": c.active_contracts,
                    "contractedByCurrency": contract_totals.get(str(c.id), {}),
                    "createdAt": c.created_at,
                }
                for c in rows
            ],
            "summary": {
                "total": len(rows),
                "active": sum(1 for c in rows if c.status in ("active", "retainer")),
                "retainers": sum(1 for c in rows if c.status == "retainer"),
                "leads": sum(1 for c in rows if c.status == "lead"),
                "contractedByCurrency": totals_by_currency,
            },
            "members": members,
            "isOwner": me.role == LabsMember.Role.OWNER,
        }
    )


@methods("GET", "POST")
def client_detail(request: HttpRequest, client_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    c = _client(client_id)
    if request.method == "POST":
        body = read_json(request, ClientBody)
        slug = parse_slug(body.slug) if body.slug else c.slug
        owner_id = parse_uuid(body.account_owner_id) if body.account_owner_id else c.account_owner_id
        if owner_id and not LabsMember.objects.filter(user_id=owner_id).exists():
            raise ApiError(400, "invalid_input", "Account owner must be a Legend Labs member.")
        try:
            with transaction.atomic():
                Client.objects.filter(id=c.id).update(
                    name=body.name,
                    slug=slug,
                    status=body.status,
                    currency=body.currency,
                    billing_email=body.billing_email or None,
                    tax_id=body.tax_id or None,
                    billing_address=body.billing_address,
                    notes=body.notes,
                    account_owner_id=owner_id,
                    updated_at=timezone.now(),
                )
        except IntegrityError:
            raise ApiError(409, "already_exists", "A client with that slug already exists.") from None
        audit(APP, me, f"Updated client {body.name}")
        return ok({"ok": True})

    contacts = [
        {
            "id": str(ct.id),
            "name": ct.name,
            "email": ct.email,
            "phone": ct.phone,
            "roleTitle": ct.role_title,
            "isPrimary": ct.is_primary,
            "isBilling": ct.is_billing,
        }
        for ct in ClientContact.objects.filter(client=c).order_by("-is_primary", "name")
    ]
    projects = [
        {
            "id": p.id,
            "name": p.name,
            "stage": p.stage,
            "targetLaunchDate": p.target_launch_date.isoformat() if p.target_launch_date else None,
        }
        for p in Project.objects.filter(client=c).order_by("name")
    ]
    deals = [
        {
            "id": str(d.id),
            "title": d.title,
            "stage": d.stage,
            "billingModel": d.billing_model,
            "currency": d.currency,
            "estimatedValueMinor": int(d.estimated_value_minor),
            "probability": d.probability,
            "convertedProjectId": d.converted_project_id,
        }
        for d in Deal.objects.filter(client=c).order_by("-updated_at")
    ]
    contracts = [
        {
            "id": str(k.id),
            "projectId": k.project_id,
            "projectName": k.project.name,
            "title": k.title,
            "billingModel": k.billing_model,
            "status": k.status,
            "currency": k.currency,
            "totalValueMinor": int(k.total_value_minor),
            "monthlyRetainerMinor": (
                int(k.monthly_retainer_minor) if k.monthly_retainer_minor is not None else None
            ),
            "startDate": k.start_date.isoformat() if k.start_date else None,
            "endDate": k.end_date.isoformat() if k.end_date else None,
            "renewalDate": k.renewal_date.isoformat() if k.renewal_date else None,
            "documentUrl": k.document_url,
        }
        for k in Contract.objects.select_related("project").filter(client=c).order_by("-created_at")
    ]
    members = [
        {"id": str(uid), "name": name}
        for uid, name in LabsMember.objects.order_by("name").values_list("user_id", "name")
    ]
    return ok(
        {
            "client": {
                "id": str(c.id),
                "name": c.name,
                "slug": c.slug,
                "status": c.status,
                "currency": c.currency,
                "billingEmail": c.billing_email,
                "taxId": c.tax_id,
                "billingAddress": c.billing_address,
                "notes": c.notes,
                "accountOwnerId": str(c.account_owner_id) if c.account_owner_id else None,
                "accountOwnerName": c.account_owner.name if c.account_owner else None,
                "createdAt": c.created_at,
            },
            "contacts": contacts,
            "projects": projects,
            "deals": deals,
            "contracts": contracts,
            "members": members,
            "isOwner": me.role == LabsMember.Role.OWNER,
        }
    )


@methods("POST")
def remove_client(request: HttpRequest, client_id: str) -> HttpResponse:
    me = require_member(request, "owner")
    c = _client(client_id)
    name = c.name
    c.delete()
    audit(APP, me, f"Deleted client {name}")
    return ok({"ok": True})


@methods("POST")
def add_contact(request: HttpRequest, client_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    c = _client(client_id)
    body = read_json(request, ContactBody)
    with transaction.atomic():
        if body.is_primary:
            ClientContact.objects.filter(client=c, is_primary=True).update(is_primary=False)
        ct = ClientContact.objects.create(
            client=c,
            name=body.name,
            email=body.email.lower(),
            phone=body.phone,
            role_title=body.role_title,
            is_primary=body.is_primary,
            is_billing=body.is_billing,
        )
    audit(APP, me, f"Added contact {ct.name} to client {c.name}")
    return ok({"id": str(ct.id)}, status=201)


@methods("POST")
def remove_contact(request: HttpRequest, contact_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    ct = ClientContact.objects.select_related("client").filter(id=parse_uuid(contact_id)).first()
    if ct is None:
        raise not_found("That contact")
    who, cname = ct.name, ct.client.name
    ct.delete()
    audit(APP, me, f"Removed contact {who} from client {cname}")
    return ok({"ok": True})


# ---- Deals & One-Click "Won -> Provision Project" -----------------------------------------------


class DealBody(BaseModel):
    client_id: str
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=180)]
    stage: DealStageCode = "lead"
    billing_model: BillingModelCode = "fixed"
    currency: CurrencyCode = "NGN"
    estimated_value_minor: Annotated[int, Field(ge=0, le=10**14)] = 0
    probability: Annotated[int, Field(ge=0, le=100)] = 25
    expected_start: date | None = None
    notes: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""
    owner_id: str | None = None

    model_config = ConfigDict(alias_generator=to_camel)


class ConvertDealBody(BaseModel):
    project_id: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=63)]
    project_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] = ""
    contract_title: Annotated[str, StringConstraints(strip_whitespace=True, max_length=180)] = ""
    target_launch_date: date | None = None

    model_config = ConfigDict(alias_generator=to_camel)


@methods("GET", "POST")
def deals_view(request: HttpRequest) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    if request.method == "POST":
        ratelimit.hit("erp:deal:write", me.user_id, limit=40, window_seconds=15 * 60)
        body = read_json(request, DealBody)
        c = _client(body.client_id)
        owner_id = parse_uuid(body.owner_id) if body.owner_id else me.user_id
        if not LabsMember.objects.filter(user_id=owner_id).exists():
            raise ApiError(400, "invalid_input", "Deal owner must be a Legend Labs member.")
        deal = Deal.objects.create(
            client=c,
            title=body.title,
            stage=body.stage,
            billing_model=body.billing_model,
            currency=body.currency,
            estimated_value_minor=body.estimated_value_minor,
            probability=body.probability,
            expected_start=body.expected_start,
            notes=body.notes,
            owner_id=owner_id,
        )
        audit(APP, me, f'Added deal "{deal.title}" for {c.name}')
        return ok({"id": str(deal.id)}, status=201)

    rows = list(
        Deal.objects.select_related("client", "owner", "converted_project").order_by("-updated_at")
    )
    open_by_currency: dict[str, int] = {}
    weighted_by_currency: dict[str, int] = {}
    won_by_currency: dict[str, int] = {}
    for d in rows:
        val = int(d.estimated_value_minor)
        if d.stage == Deal.Stage.WON:
            won_by_currency[d.currency] = won_by_currency.get(d.currency, 0) + val
        elif d.stage != Deal.Stage.LOST:
            open_by_currency[d.currency] = open_by_currency.get(d.currency, 0) + val
            weighted_by_currency[d.currency] = weighted_by_currency.get(d.currency, 0) + round(
                val * (d.probability / 100.0)
            )

    clients = [
        {"id": str(cid), "name": name, "currency": cur}
        for cid, name, cur in Client.objects.order_by("name").values_list("id", "name", "currency")
    ]
    members = [
        {"id": str(uid), "name": name}
        for uid, name in LabsMember.objects.order_by("name").values_list("user_id", "name")
    ]
    return ok(
        {
            "deals": [
                {
                    "id": str(d.id),
                    "clientId": str(d.client_id),
                    "clientName": d.client.name,
                    "title": d.title,
                    "stage": d.stage,
                    "billingModel": d.billing_model,
                    "currency": d.currency,
                    "estimatedValueMinor": int(d.estimated_value_minor),
                    "probability": d.probability,
                    "expectedStart": d.expected_start.isoformat() if d.expected_start else None,
                    "notes": d.notes,
                    "ownerId": str(d.owner_id) if d.owner_id else None,
                    "ownerName": d.owner.name if d.owner else None,
                    "convertedProjectId": d.converted_project_id,
                    "convertedProjectName": d.converted_project.name if d.converted_project else None,
                    "updatedAt": d.updated_at,
                }
                for d in rows
            ],
            "summary": {
                "total": len(rows),
                "openCount": sum(1 for d in rows if d.stage not in ("won", "lost")),
                "wonCount": sum(1 for d in rows if d.stage == "won"),
                "openByCurrency": open_by_currency,
                "weightedByCurrency": weighted_by_currency,
                "wonByCurrency": won_by_currency,
            },
            "clients": clients,
            "members": members,
        }
    )


@methods("POST")
def update_deal(request: HttpRequest, deal_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    deal = Deal.objects.select_related("client").filter(id=parse_uuid(deal_id)).first()
    if deal is None:
        raise not_found("That deal")
    body = read_json(request, DealBody)
    c = _client(body.client_id)
    owner_id = parse_uuid(body.owner_id) if body.owner_id else deal.owner_id
    Deal.objects.filter(id=deal.id).update(
        client=c,
        title=body.title,
        stage=body.stage,
        billing_model=body.billing_model,
        currency=body.currency,
        estimated_value_minor=body.estimated_value_minor,
        probability=body.probability,
        expected_start=body.expected_start,
        notes=body.notes,
        owner_id=owner_id,
        updated_at=timezone.now(),
    )
    audit(APP, me, f'Updated deal "{body.title}" ({body.stage})')
    return ok({"ok": True})


@methods("POST")
def remove_deal(request: HttpRequest, deal_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    deal = Deal.objects.filter(id=parse_uuid(deal_id)).first()
    if deal is None:
        raise not_found("That deal")
    title = deal.title
    deal.delete()
    audit(APP, me, f'Deleted deal "{title}"')
    return ok({"ok": True})


@methods("POST")
def convert_deal_to_project(request: HttpRequest, deal_id: str) -> HttpResponse:
    """
    One-click "Won -> Provision Project": marks the deal Won, creates a linked Legend Labs project
    with Staging & Production environments + initial active Contract, and promotes Lead clients to Active.
    """
    me = require_member(request, "owner", "admin")
    body = read_json(request, ConvertDealBody)
    slug = parse_slug(body.project_id)

    with transaction.atomic():
        deal = (
            Deal.objects.select_for_update()
            .select_related("client")
            .filter(id=parse_uuid(deal_id))
            .first()
        )
        if deal is None:
            raise not_found("That deal")
        if deal.converted_project_id:
            raise ApiError(409, "already_converted", "This deal has already been provisioned as a project.")
        if Project.objects.filter(id=slug).exists():
            raise ApiError(409, "already_exists", "A project with that slug already exists.")

        project = Project.objects.create(
            id=slug,
            name=body.project_name,
            description=body.description,
            summary=body.description,
            stage=Project.Stage.PLANNING,
            client=deal.client,
            target_launch_date=body.target_launch_date,
        )
        Environment.objects.bulk_create(
            [
                Environment(id=f"{slug}-staging", project=project, name="Staging", kind="staging"),
                Environment(id=f"{slug}-production", project=project, name="Production", kind="production"),
            ]
        )
        ProjectMember.objects.get_or_create(project=project, member_id=me.user_id)
        if deal.owner_id and str(deal.owner_id) != me.user_id:
            ProjectMember.objects.get_or_create(project=project, member_id=deal.owner_id)

        contract = Contract.objects.create(
            client=deal.client,
            project=project,
            title=body.contract_title or f"{body.project_name} — SOW",
            billing_model=deal.billing_model,
            status=Contract.Status.ACTIVE,
            currency=deal.currency,
            total_value_minor=deal.estimated_value_minor,
            monthly_retainer_minor=(
                deal.estimated_value_minor if deal.billing_model == Deal.BillingModel.RETAINER else None
            ),
            start_date=deal.expected_start or timezone.localdate(),
        )
        Deal.objects.filter(id=deal.id).update(
            stage=Deal.Stage.WON,
            probability=100,
            converted_project=project,
            updated_at=timezone.now(),
        )
        if deal.client.status == Client.Status.LEAD:
            next_status = (
                Client.Status.RETAINER
                if deal.billing_model == Deal.BillingModel.RETAINER
                else Client.Status.ACTIVE
            )
            Client.objects.filter(id=deal.client_id).update(status=next_status, updated_at=timezone.now())

    audit(APP, me, f'Won deal "{deal.title}" and provisioned project {project.name}')
    return ok({"projectId": project.id, "contractId": str(contract.id)}, status=201)


# ---- Project Commercial Hub: Client Link, Contracts, Milestones, Change Requests ----------------


class ProjectClientLinkBody(BaseModel):
    client_id: str | None = None
    target_launch_date: date | None = None
    model_config = ConfigDict(alias_generator=to_camel)


class ContractBody(BaseModel):
    client_id: str | None = None
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=180)]
    billing_model: BillingModelCode = "fixed"
    status: ContractStatusCode = "active"
    currency: CurrencyCode = "NGN"
    total_value_minor: Annotated[int, Field(ge=0, le=10**14)] = 0
    monthly_retainer_minor: Annotated[int, Field(ge=0, le=10**14)] | None = None
    included_hours_monthly: Decimal | None = None
    start_date: date | None = None
    end_date: date | None = None
    renewal_date: date | None = None
    document_url: Annotated[
        str | None, StringConstraints(strip_whitespace=True, max_length=500), AfterValidator(_optional_https)
    ] = None
    notes: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""

    model_config = ConfigDict(alias_generator=to_camel)


class MilestoneBody(BaseModel):
    contract_id: str | None = None
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=180)]
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""
    due_date: date | None = None
    amount_minor: Annotated[int, Field(ge=0, le=10**14)] = 0
    currency: CurrencyCode = "NGN"
    status: MilestoneStatusCode = "planned"

    model_config = ConfigDict(alias_generator=to_camel)


class ChangeRequestBody(BaseModel):
    contract_id: str | None = None
    source_channel_id: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] | None = None
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=180)]
    scope_summary: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""
    extra_hours: Annotated[Decimal, Field(ge=0, le=10000)] = Decimal("0")
    amount_minor: Annotated[int, Field(ge=0, le=10**14)] = 0
    currency: CurrencyCode = "NGN"
    timeline_days_delta: Annotated[int, Field(ge=-365, le=3650)] = 0
    status: ChangeRequestStatusCode = "draft"

    model_config = ConfigDict(alias_generator=to_camel)


@methods("GET")
def project_commercial(request: HttpRequest, project_id: str) -> HttpResponse:
    """
    Returns ERP commercial data for one project.
    Owner & Admin see full contracts, monetary amounts, milestones, and change requests.
    Developers see non-financial deliverable milestones & due dates only (zero monetary figures).
    """
    me = require_member(request)
    proj = _project(project_id)
    can_manage = me.role in (LabsMember.Role.OWNER, LabsMember.Role.ADMIN)

    milestones = list(Milestone.objects.filter(project=proj).order_by("position", "due_date", "created_at"))
    milestone_ids = [str(m.id) for m in milestones]
    task_stats: dict[str, dict[str, int]] = {}
    if milestone_ids:
        for row in (
            Task.objects.filter(app=APP, ref_kind="milestone", ref_id__in=milestone_ids)
            .values("ref_id")
            .annotate(total=Count("id"), done=Count("id", filter=Q(status="done")))
        ):
            task_stats[str(row["ref_id"])] = {"total": int(row["total"]), "done": int(row["done"])}

    contracts_out: list[dict[str, Any]] = []
    crs_out: list[dict[str, Any]] = []
    clients_out: list[dict[str, str]] = []

    if can_manage:
        contracts_out = [
            {
                "id": str(k.id),
                "clientId": str(k.client_id),
                "clientName": k.client.name,
                "title": k.title,
                "billingModel": k.billing_model,
                "status": k.status,
                "currency": k.currency,
                "totalValueMinor": int(k.total_value_minor),
                "monthlyRetainerMinor": (
                    int(k.monthly_retainer_minor) if k.monthly_retainer_minor is not None else None
                ),
                "includedHoursMonthly": (
                    float(k.included_hours_monthly) if k.included_hours_monthly is not None else None
                ),
                "startDate": k.start_date.isoformat() if k.start_date else None,
                "endDate": k.end_date.isoformat() if k.end_date else None,
                "renewalDate": k.renewal_date.isoformat() if k.renewal_date else None,
                "documentUrl": k.document_url,
                "notes": k.notes,
            }
            for k in Contract.objects.select_related("client").filter(project=proj).order_by("-created_at")
        ]
        crs_out = [
            {
                "id": str(cr.id),
                "contractId": str(cr.contract_id) if cr.contract_id else None,
                "sourceChannelId": cr.source_channel_id,
                "title": cr.title,
                "scopeSummary": cr.scope_summary,
                "extraHours": float(cr.extra_hours),
                "amountMinor": int(cr.amount_minor),
                "currency": cr.currency,
                "timelineDaysDelta": cr.timeline_days_delta,
                "status": cr.status,
                "decidedByName": cr.decided_by_name,
                "decidedAt": cr.decided_at,
                "createdByName": cr.created_by_name,
                "createdAt": cr.created_at,
            }
            for cr in ChangeRequest.objects.filter(project=proj).order_by("-created_at")
        ]
        clients_out = [
            {"id": str(cid), "name": name, "currency": cur}
            for cid, name, cur in Client.objects.order_by("name").values_list("id", "name", "currency")
        ]

    return ok(
        {
            "canManage": can_manage,
            "isOwner": me.role == LabsMember.Role.OWNER,
            "client": (
                {
                    "id": str(proj.client_id),
                    "name": proj.client.name,
                    "status": proj.client.status,
                    "currency": proj.client.currency,
                }
                if proj.client
                else None
            ),
            "targetLaunchDate": proj.target_launch_date.isoformat() if proj.target_launch_date else None,
            "contracts": contracts_out,
            "milestones": [
                {
                    "id": str(m.id),
                    "contractId": str(m.contract_id) if m.contract_id else None,
                    "title": m.title,
                    "description": m.description,
                    "dueDate": m.due_date.isoformat() if m.due_date else None,
                    "amountMinor": int(m.amount_minor) if can_manage else None,
                    "currency": m.currency if can_manage else None,
                    "status": m.status,
                    "approvedByName": m.approved_by_name,
                    "approvedAt": m.approved_at,
                    "tasksTotal": task_stats.get(str(m.id), {}).get("total", 0),
                    "tasksDone": task_stats.get(str(m.id), {}).get("done", 0),
                }
                for m in milestones
            ],
            "changeRequests": crs_out,
            "clients": clients_out,
        }
    )


@methods("POST")
def set_project_client(request: HttpRequest, project_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    proj = _project(project_id)
    body = read_json(request, ProjectClientLinkBody)
    client_obj = _client(body.client_id) if body.client_id else None
    Project.objects.filter(id=proj.id).update(
        client=client_obj,
        target_launch_date=body.target_launch_date,
    )
    who_client = client_obj.name if client_obj else "no client"
    audit(APP, me, f"Linked project {proj.name} to {who_client}")
    return ok({"ok": True})


@methods("POST")
def create_contract(request: HttpRequest, project_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    proj = _project(project_id)
    body = read_json(request, ContractBody)
    client_obj = _client(body.client_id) if body.client_id else proj.client
    if client_obj is None:
        raise ApiError(400, "invalid_input", "Link a client to this project before adding a contract.")
    if body.status == Contract.Status.CANCELLED and me.role != LabsMember.Role.OWNER:
        raise ApiError(403, "forbidden", "Only an owner can cancel a contract.")
    with transaction.atomic():
        k = Contract.objects.create(
            client=client_obj,
            project=proj,
            title=body.title,
            billing_model=body.billing_model,
            status=body.status,
            currency=body.currency,
            total_value_minor=body.total_value_minor,
            monthly_retainer_minor=body.monthly_retainer_minor,
            included_hours_monthly=body.included_hours_monthly,
            start_date=body.start_date,
            end_date=body.end_date,
            renewal_date=body.renewal_date,
            document_url=body.document_url,
            notes=body.notes,
        )
        if proj.client_id is None:
            Project.objects.filter(id=proj.id).update(client=client_obj)
    audit(APP, me, f'Added contract "{k.title}" on {proj.name}')
    return ok({"id": str(k.id)}, status=201)


@methods("POST")
def update_contract(request: HttpRequest, contract_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    k = Contract.objects.select_related("project").filter(id=parse_uuid(contract_id)).first()
    if k is None:
        raise not_found("That contract")
    body = read_json(request, ContractBody)
    if body.status == Contract.Status.CANCELLED and me.role != LabsMember.Role.OWNER:
        raise ApiError(403, "forbidden", "Only an owner can cancel a contract.")
    Contract.objects.filter(id=k.id).update(
        title=body.title,
        billing_model=body.billing_model,
        status=body.status,
        currency=body.currency,
        total_value_minor=body.total_value_minor,
        monthly_retainer_minor=body.monthly_retainer_minor,
        included_hours_monthly=body.included_hours_monthly,
        start_date=body.start_date,
        end_date=body.end_date,
        renewal_date=body.renewal_date,
        document_url=body.document_url,
        notes=body.notes,
        updated_at=timezone.now(),
    )
    audit(APP, me, f'Updated contract "{body.title}" ({body.status}) on {k.project.name}')
    return ok({"ok": True})


@methods("POST")
def create_milestone(request: HttpRequest, project_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    proj = _project(project_id)
    body = read_json(request, MilestoneBody)
    contract_id = parse_uuid(body.contract_id) if body.contract_id else None
    if contract_id and not Contract.objects.filter(id=contract_id, project=proj).exists():
        raise ApiError(400, "invalid_input", "Selected contract doesn't belong to this project.")
    pos = Milestone.objects.filter(project=proj).count()
    now = timezone.now()
    m = Milestone.objects.create(
        project=proj,
        contract_id=contract_id,
        title=body.title,
        description=body.description,
        due_date=body.due_date,
        amount_minor=body.amount_minor,
        currency=body.currency,
        status=body.status,
        approved_by_name=me.name if body.status in ("approved", "invoiced") else None,
        approved_at=now if body.status in ("approved", "invoiced") else None,
        position=pos,
    )
    audit(APP, me, f'Added milestone "{m.title}" to {proj.name}')
    return ok({"id": str(m.id)}, status=201)


@methods("POST")
def update_milestone(request: HttpRequest, milestone_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    m = Milestone.objects.select_related("project").filter(id=parse_uuid(milestone_id)).first()
    if m is None:
        raise not_found("That milestone")
    body = read_json(request, MilestoneBody)
    contract_id = parse_uuid(body.contract_id) if body.contract_id else None
    if contract_id and not Contract.objects.filter(id=contract_id, project=m.project).exists():
        raise ApiError(400, "invalid_input", "Selected contract doesn't belong to this project.")
    now = timezone.now()
    approved_by = m.approved_by_name
    approved_at = m.approved_at
    if body.status in ("approved", "invoiced") and m.status not in ("approved", "invoiced"):
        approved_by = me.name
        approved_at = now
    elif body.status not in ("approved", "invoiced"):
        approved_by = None
        approved_at = None
    Milestone.objects.filter(id=m.id).update(
        contract_id=contract_id,
        title=body.title,
        description=body.description,
        due_date=body.due_date,
        amount_minor=body.amount_minor,
        currency=body.currency,
        status=body.status,
        approved_by_name=approved_by,
        approved_at=approved_at,
        updated_at=now,
    )
    audit(APP, me, f'Updated milestone "{body.title}" ({body.status}) on {m.project.name}')
    return ok({"ok": True})


@methods("POST")
def remove_milestone(request: HttpRequest, milestone_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    m = Milestone.objects.select_related("project").filter(id=parse_uuid(milestone_id)).first()
    if m is None:
        raise not_found("That milestone")
    title, pname = m.title, m.project.name
    m.delete()
    audit(APP, me, f'Removed milestone "{title}" from {pname}')
    return ok({"ok": True})


@methods("POST")
def create_change_request(request: HttpRequest, project_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    proj = _project(project_id)
    body = read_json(request, ChangeRequestBody)
    contract_id = parse_uuid(body.contract_id) if body.contract_id else None
    if contract_id and not Contract.objects.filter(id=contract_id, project=proj).exists():
        raise ApiError(400, "invalid_input", "Selected contract doesn't belong to this project.")
    now = timezone.now()
    cr = ChangeRequest.objects.create(
        project=proj,
        contract_id=contract_id,
        source_channel_id=body.source_channel_id or None,
        title=body.title,
        scope_summary=body.scope_summary,
        extra_hours=body.extra_hours,
        amount_minor=body.amount_minor,
        currency=body.currency,
        timeline_days_delta=body.timeline_days_delta,
        status=body.status,
        decided_by_name=me.name if body.status in ("approved", "declined") else None,
        decided_at=now if body.status in ("approved", "declined") else None,
        created_by_name=me.name,
    )
    audit(APP, me, f'Logged change request "{cr.title}" on {proj.name}')
    return ok({"id": str(cr.id)}, status=201)


@methods("POST")
def update_change_request(request: HttpRequest, cr_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    cr = ChangeRequest.objects.select_related("project").filter(id=parse_uuid(cr_id)).first()
    if cr is None:
        raise not_found("That change request")
    body = read_json(request, ChangeRequestBody)
    contract_id = parse_uuid(body.contract_id) if body.contract_id else None
    if contract_id and not Contract.objects.filter(id=contract_id, project=cr.project).exists():
        raise ApiError(400, "invalid_input", "Selected contract doesn't belong to this project.")
    now = timezone.now()
    decided_by = cr.decided_by_name
    decided_at = cr.decided_at
    if body.status in ("approved", "declined") and cr.status != body.status:
        decided_by = me.name
        decided_at = now
    elif body.status in ("draft", "sent"):
        decided_by = None
        decided_at = None
    ChangeRequest.objects.filter(id=cr.id).update(
        contract_id=contract_id,
        title=body.title,
        scope_summary=body.scope_summary,
        extra_hours=body.extra_hours,
        amount_minor=body.amount_minor,
        currency=body.currency,
        timeline_days_delta=body.timeline_days_delta,
        status=body.status,
        decided_by_name=decided_by,
        decided_at=decided_at,
        updated_at=now,
    )
    audit(APP, me, f'Updated change request "{body.title}" ({body.status}) on {cr.project.name}')
    return ok({"ok": True})


@methods("POST")
def remove_change_request(request: HttpRequest, cr_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    cr = ChangeRequest.objects.select_related("project").filter(id=parse_uuid(cr_id)).first()
    if cr is None:
        raise not_found("That change request")
    title, pname = cr.title, cr.project.name
    cr.delete()
    audit(APP, me, f'Removed change request "{title}" from {pname}')
    return ok({"ok": True})
