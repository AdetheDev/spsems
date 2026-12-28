"""
Legend Labs ERP Phase 3 API views — Multi-Currency Finance, Invoicing, Cloud Spend & Project P&L:
- Invoices & Payments (manual + one-click from approved Milestones & billable Timesheets)
- Project Expenses & Cloud/AI/Vendor Spend
- Rate Cards (internal hourly cost & default billable hourly rate — Owner & Finance ONLY)
- Project P&L & Executive Margin Dashboard (revenue, delivery labor cost, cloud spend, margin %, burn)
- Monthly Payroll & Contractor Payout CSV Export
"""

import csv
import io
from datetime import date, timedelta
from decimal import Decimal
from typing import Annotated, Any, Literal

from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.http import HttpRequest, HttpResponse
from django.utils import timezone
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from pydantic.alias_generators import to_camel

from core import ratelimit
from core.http import ApiError, methods, not_found, ok, parse_slug, parse_uuid, read_json
from core.members import audit
from labs.models import LabsMember, Project
from labs.views import APP, require_member

from .models import (
    Client,
    Contract,
    Invoice,
    InvoiceLine,
    Milestone,
    Payment,
    ProjectExpense,
    RateCard,
    TimeEntry,
)
from .views import CurrencyCode

InvoiceStatusCode = Literal["draft", "sent", "part_paid", "paid", "overdue", "void"]
PaymentMethodCode = Literal["bank_transfer", "paystack", "stripe", "card", "cash", "other"]
ExpenseCategoryCode = Literal[
    "cloud_hosting",
    "database",
    "ai_api",
    "domain_ssl",
    "contractor",
    "software_seat",
    "hardware",
    "other",
]

FINANCE_ROLES = ("owner", "finance")
EXPENSE_ROLES = ("owner", "finance", "admin")


def _next_invoice_number(issue: date) -> str:
    prefix = f"LL-{issue.year}-"
    existing = list(
        Invoice.objects.filter(invoice_number__startswith=prefix).values_list(
            "invoice_number", flat=True
        )
    )
    highest = 0
    for num in existing:
        tail = num[len(prefix) :]
        if tail.isdigit():
            highest = max(highest, int(tail))
    return f"{prefix}{highest + 1:04d}"


def _effective_status(inv: Invoice, today: date) -> str:
    if inv.status in (Invoice.Status.SENT, Invoice.Status.PART_PAID) and inv.due_date < today:
        return Invoice.Status.OVERDUE
    return inv.status


def _recalc_invoice_payment_status(inv: Invoice) -> str:
    paid = int(inv.payments.aggregate(s=Sum("amount_minor"))["s"] or 0)
    if inv.status == Invoice.Status.VOID:
        next_status = Invoice.Status.VOID
    elif paid >= inv.total_minor and inv.total_minor > 0:
        next_status = Invoice.Status.PAID
    elif paid > 0:
        next_status = Invoice.Status.PART_PAID
    elif inv.status == Invoice.Status.DRAFT:
        next_status = Invoice.Status.DRAFT
    else:
        next_status = Invoice.Status.SENT
    Invoice.objects.filter(id=inv.id).update(
        paid_minor=paid,
        status=next_status,
        updated_at=timezone.now(),
    )
    return next_status


def _resolve_rate_card(member_id: str, member_role: str, rate_cards: list[RateCard]) -> RateCard | None:
    """Pick newest member-specific rate card, falling back to newest matching role default."""
    for rc in rate_cards:
        if rc.member_id and str(rc.member_id) == member_id:
            return rc
    role_lower = member_role.lower()
    for rc in rate_cards:
        if rc.member_id is None and rc.role_label.lower() == role_lower:
            return rc
    return None


# ---- Invoices & Payments ------------------------------------------------------------------------


class InvoiceLineInput(BaseModel):
    description: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=240)]
    quantity: Annotated[Decimal, Field(gt=Decimal("0"), le=Decimal("100000"))] = Decimal("1")
    unit_price_minor: Annotated[int, Field(ge=0, le=10**14)] = 0
    milestone_id: str | None = None

    model_config = ConfigDict(alias_generator=to_camel)


class InvoiceCreateBody(BaseModel):
    client_id: str
    project_id: Annotated[str, StringConstraints(strip_whitespace=True, max_length=63)] | None = None
    contract_id: str | None = None
    currency: CurrencyCode = "NGN"
    issue_date: date
    due_date: date
    tax_rate_bps: Annotated[int, Field(ge=0, le=5000)] = 0
    status: Literal["draft", "sent"] = "draft"
    notes: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""
    lines: list[InvoiceLineInput] = Field(default_factory=list, max_length=100)
    milestone_ids: list[str] = Field(default_factory=list, max_length=50)
    time_entry_ids: list[str] = Field(default_factory=list, max_length=200)
    hourly_rate_minor: Annotated[int, Field(ge=0, le=10**12)] | None = None

    model_config = ConfigDict(alias_generator=to_camel)

    @model_validator(mode="after")
    def _validate(self):
        if self.due_date < self.issue_date:
            raise ValueError("Due date can't be before issue date.")
        if not self.lines and not self.milestone_ids and not self.time_entry_ids:
            raise ValueError("Add at least one line item, milestone, or billable time entry.")
        return self


class InvoiceStatusBody(BaseModel):
    status: Literal["draft", "sent", "void"]

    model_config = ConfigDict(alias_generator=to_camel)


class PaymentCreateBody(BaseModel):
    amount_minor: Annotated[int, Field(gt=0, le=10**14)]
    paid_at: date
    method: PaymentMethodCode = "bank_transfer"
    reference: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] = ""
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] = ""

    model_config = ConfigDict(alias_generator=to_camel)


def _serialize_invoice(inv: Invoice, today: date, include_detail: bool = False) -> dict[str, Any]:
    eff = _effective_status(inv, today)
    balance = max(0, int(inv.total_minor) - int(inv.paid_minor))
    out: dict[str, Any] = {
        "id": str(inv.id),
        "invoiceNumber": inv.invoice_number,
        "clientId": str(inv.client_id),
        "clientName": inv.client.name,
        "clientBillingEmail": inv.client.billing_email,
        "clientBillingAddress": inv.client.billing_address,
        "clientTaxId": inv.client.tax_id,
        "projectId": inv.project_id,
        "projectName": inv.project.name if inv.project else None,
        "contractId": str(inv.contract_id) if inv.contract_id else None,
        "currency": inv.currency,
        "issueDate": inv.issue_date.isoformat(),
        "dueDate": inv.due_date.isoformat(),
        "subtotalMinor": int(inv.subtotal_minor),
        "taxRateBps": int(inv.tax_rate_bps),
        "taxMinor": int(inv.tax_minor),
        "totalMinor": int(inv.total_minor),
        "paidMinor": int(inv.paid_minor),
        "balanceMinor": balance,
        "status": eff,
        "rawStatus": inv.status,
        "notes": inv.notes,
        "createdByName": inv.created_by_name,
    }
    if include_detail:
        out["lines"] = [
            {
                "id": str(ln.id),
                "description": ln.description,
                "quantity": float(ln.quantity),
                "unitPriceMinor": int(ln.unit_price_minor),
                "amountMinor": int(ln.amount_minor),
                "milestoneId": str(ln.milestone_id) if ln.milestone_id else None,
            }
            for ln in inv.lines.all().order_by("position", "id")
        ]
        out["payments"] = [
            {
                "id": str(p.id),
                "amountMinor": int(p.amount_minor),
                "paidAt": p.paid_at.isoformat(),
                "method": p.method,
                "reference": p.reference,
                "note": p.note,
                "recordedByName": p.recorded_by_name,
            }
            for p in inv.payments.all().order_by("-paid_at", "-created_at")
        ]
    return out


@methods("GET", "POST")
def invoices_view(request: HttpRequest) -> HttpResponse:
    me = require_member(request, *FINANCE_ROLES)
    today = timezone.localdate()

    if request.method == "POST":
        ratelimit.hit("erp:invoice:write", me.user_id, limit=40, window_seconds=15 * 60)
        body = read_json(request, InvoiceCreateBody)
        client = Client.objects.filter(id=parse_uuid(body.client_id)).first()
        if client is None:
            raise not_found("That client")

        project = None
        if body.project_id:
            project = Project.objects.filter(id=parse_slug(body.project_id)).first()
            if project is None:
                raise not_found("That project")

        contract = None
        if body.contract_id:
            contract = Contract.objects.filter(id=parse_uuid(body.contract_id)).first()

        rate_cards = list(RateCard.objects.order_by("-effective_from", "-created_at"))

        try:
            with transaction.atomic():
                inv_num = _next_invoice_number(body.issue_date)
                inv = Invoice.objects.create(
                    invoice_number=inv_num,
                    client=client,
                    project=project,
                    contract=contract,
                    currency=body.currency,
                    issue_date=body.issue_date,
                    due_date=body.due_date,
                    tax_rate_bps=body.tax_rate_bps,
                    status=body.status,
                    notes=body.notes,
                    created_by_name=me.name,
                )

                pos = 0
                subtotal = 0

                # 1. Explicit manual lines
                for ln in body.lines:
                    amt = round(float(ln.quantity) * ln.unit_price_minor)
                    ms = None
                    if ln.milestone_id:
                        ms = Milestone.objects.filter(id=parse_uuid(ln.milestone_id)).first()
                    InvoiceLine.objects.create(
                        invoice=inv,
                        description=ln.description,
                        quantity=ln.quantity,
                        unit_price_minor=ln.unit_price_minor,
                        amount_minor=amt,
                        milestone=ms,
                        position=pos,
                    )
                    if ms and ms.status != Milestone.Status.INVOICED:
                        Milestone.objects.filter(id=ms.id).update(
                            status=Milestone.Status.INVOICED, updated_at=timezone.now()
                        )
                    subtotal += amt
                    pos += 1

                # 2. One-click selected approved milestones
                if body.milestone_ids:
                    ms_uuids = [parse_uuid(mid) for mid in body.milestone_ids]
                    ms_rows = list(
                        Milestone.objects.select_related("project")
                        .filter(id__in=ms_uuids)
                        .exclude(status=Milestone.Status.INVOICED)
                    )
                    for ms in ms_rows:
                        amt = int(ms.amount_minor)
                        InvoiceLine.objects.create(
                            invoice=inv,
                            description=f"Milestone: {ms.title} ({ms.project.name})",
                            quantity=Decimal("1"),
                            unit_price_minor=amt,
                            amount_minor=amt,
                            milestone=ms,
                            position=pos,
                        )
                        Milestone.objects.filter(id=ms.id).update(
                            status=Milestone.Status.INVOICED, updated_at=timezone.now()
                        )
                        subtotal += amt
                        pos += 1

                # 3. One-click selected approved unbilled billable time entries (grouped by member)
                if body.time_entry_ids:
                    te_uuids = [parse_uuid(tid) for tid in body.time_entry_ids]
                    te_rows = list(
                        TimeEntry.objects.select_related("member", "project").filter(
                            id__in=te_uuids,
                            billable=True,
                            approval=TimeEntry.Approval.APPROVED,
                            invoice_line__isnull=True,
                        )
                    )
                    by_member: dict[str, list[TimeEntry]] = {}
                    for te in te_rows:
                        by_member.setdefault(str(te.member_id), []).append(te)
                    for mid, group in by_member.items():
                        first = group[0]
                        hrs = sum((t.hours for t in group), Decimal("0"))
                        rc = _resolve_rate_card(mid, first.member.role, rate_cards)
                        unit_rate = (
                            body.hourly_rate_minor
                            if body.hourly_rate_minor is not None
                            else (int(rc.default_billable_hourly_minor) if rc else 0)
                        )
                        amt = round(float(hrs) * unit_rate)
                        line = InvoiceLine.objects.create(
                            invoice=inv,
                            description=f"Engineering time — {first.member.name} ({first.project.name})",
                            quantity=hrs,
                            unit_price_minor=unit_rate,
                            amount_minor=amt,
                            position=pos,
                        )
                        TimeEntry.objects.filter(id__in=[t.id for t in group]).update(
                            invoice_line=line, updated_at=timezone.now()
                        )
                        subtotal += amt
                        pos += 1

                if pos == 0:
                    raise ApiError(
                        400, "invalid_input", "No billable lines, milestones, or time entries were added."
                    )

                tax_minor = round(subtotal * body.tax_rate_bps / 10000.0)
                total_minor = subtotal + tax_minor
                Invoice.objects.filter(id=inv.id).update(
                    subtotal_minor=subtotal,
                    tax_minor=tax_minor,
                    total_minor=total_minor,
                    updated_at=timezone.now(),
                )
        except IntegrityError:
            raise ApiError(409, "conflict", "Could not assign invoice number. Please try again.") from None

        audit(APP, me, f"Created invoice {inv.invoice_number} for {client.name}")
        return ok({"id": str(inv.id), "invoiceNumber": inv.invoice_number}, status=201)

    # GET invoices list + unbilled milestones & billable time entries ready for 1-click invoicing
    invoices = list(
        Invoice.objects.select_related("client", "project", "contract")
        .prefetch_related("lines", "payments")
        .order_by("-issue_date", "-created_at")
    )

    outstanding_by_cur: dict[str, int] = {}
    collected_by_cur: dict[str, int] = {}
    overdue_count = 0
    for inv in invoices:
        eff = _effective_status(inv, today)
        if eff == Invoice.Status.OVERDUE:
            overdue_count += 1
        if inv.status != Invoice.Status.VOID:
            collected_by_cur[inv.currency] = collected_by_cur.get(inv.currency, 0) + int(inv.paid_minor)
            if inv.status != Invoice.Status.DRAFT:
                bal = max(0, int(inv.total_minor) - int(inv.paid_minor))
                if bal > 0:
                    outstanding_by_cur[inv.currency] = outstanding_by_cur.get(inv.currency, 0) + bal

    ready_milestones = [
        {
            "id": str(m.id),
            "title": m.title,
            "projectId": m.project_id,
            "projectName": m.project.name,
            "clientId": str(m.project.client_id) if m.project.client_id else None,
            "clientName": m.project.client.name if m.project.client else None,
            "amountMinor": int(m.amount_minor),
            "currency": m.currency,
            "dueDate": m.due_date.isoformat() if m.due_date else None,
        }
        for m in Milestone.objects.select_related("project", "project__client")
        .filter(status=Milestone.Status.APPROVED)
        .order_by("due_date", "created_at")[:50]
    ]

    unbilled_time = [
        {
            "id": str(te.id),
            "memberName": te.member.name,
            "projectId": te.project_id,
            "projectName": te.project.name,
            "clientId": str(te.project.client_id) if te.project.client_id else None,
            "workDate": te.work_date.isoformat(),
            "hours": float(te.hours),
            "note": te.note,
        }
        for te in TimeEntry.objects.select_related("member", "project")
        .filter(
            billable=True,
            approval=TimeEntry.Approval.APPROVED,
            invoice_line__isnull=True,
        )
        .order_by("-work_date")[:100]
    ]

    clients = [
        {"id": str(cid), "name": name, "currency": cur}
        for cid, name, cur in Client.objects.order_by("name").values_list("id", "name", "currency")
    ]
    projects = [
        {
            "id": p.id,
            "name": p.name,
            "clientId": str(p.client_id) if p.client_id else None,
        }
        for p in Project.objects.order_by("name")
    ]

    return ok(
        {
            "isOwner": me.role == LabsMember.Role.OWNER,
            "invoices": [_serialize_invoice(inv, today, include_detail=True) for inv in invoices],
            "summary": {
                "totalCount": len(invoices),
                "overdueCount": overdue_count,
                "outstandingByCurrency": outstanding_by_cur,
                "collectedByCurrency": collected_by_cur,
                "readyMilestonesCount": len(ready_milestones),
                "unbilledHours": round(sum(t["hours"] for t in unbilled_time), 2),
            },
            "readyMilestones": ready_milestones,
            "unbilledTime": unbilled_time,
            "clients": clients,
            "projects": projects,
        }
    )


@methods("GET")
def invoice_detail(request: HttpRequest, invoice_id: str) -> HttpResponse:
    me = require_member(request, *FINANCE_ROLES)
    inv = (
        Invoice.objects.select_related("client", "project", "contract")
        .prefetch_related("lines", "payments")
        .filter(id=parse_uuid(invoice_id))
        .first()
    )
    if inv is None:
        raise not_found("That invoice")
    return ok(
        {
            "isOwner": me.role == LabsMember.Role.OWNER,
            "invoice": _serialize_invoice(inv, timezone.localdate(), include_detail=True),
        }
    )


@methods("POST")
def update_invoice_status(request: HttpRequest, invoice_id: str) -> HttpResponse:
    me = require_member(request, *FINANCE_ROLES)
    inv = Invoice.objects.select_related("client").filter(id=parse_uuid(invoice_id)).first()
    if inv is None:
        raise not_found("That invoice")
    body = read_json(request, InvoiceStatusBody)
    if body.status == "void" and inv.paid_minor > 0:
        raise ApiError(400, "invalid_input", "Reverse recorded payments before voiding this invoice.")

    with transaction.atomic():
        Invoice.objects.filter(id=inv.id).update(status=body.status, updated_at=timezone.now())
        if body.status == "void":
            ms_ids = list(
                inv.lines.exclude(milestone_id__isnull=True).values_list("milestone_id", flat=True)
            )
            if ms_ids:
                Milestone.objects.filter(id__in=ms_ids, status=Milestone.Status.INVOICED).update(
                    status=Milestone.Status.APPROVED, updated_at=timezone.now()
                )
            line_ids = list(inv.lines.values_list("id", flat=True))
            if line_ids:
                TimeEntry.objects.filter(invoice_line_id__in=line_ids).update(
                    invoice_line=None, updated_at=timezone.now()
                )

    audit(APP, me, f"Marked invoice {inv.invoice_number} as {body.status}")
    return ok({"ok": True, "status": body.status})


@methods("POST")
def record_payment(request: HttpRequest, invoice_id: str) -> HttpResponse:
    me = require_member(request, *FINANCE_ROLES)
    inv = Invoice.objects.select_related("client").filter(id=parse_uuid(invoice_id)).first()
    if inv is None:
        raise not_found("That invoice")
    if inv.status == Invoice.Status.VOID:
        raise ApiError(400, "invalid_input", "You can't record a payment on a voided invoice.")

    body = read_json(request, PaymentCreateBody)
    with transaction.atomic():
        pay = Payment.objects.create(
            invoice=inv,
            amount_minor=body.amount_minor,
            paid_at=body.paid_at,
            method=body.method,
            reference=body.reference,
            note=body.note,
            recorded_by_id=me.user_id,
            recorded_by_name=me.name,
        )
        next_status = _recalc_invoice_payment_status(inv)

    audit(APP, me, f"Recorded payment on invoice {inv.invoice_number} ({inv.client.name})")
    return ok({"id": str(pay.id), "status": next_status}, status=201)


@methods("POST")
def remove_payment(request: HttpRequest, payment_id: str) -> HttpResponse:
    me = require_member(request, "owner")
    pay = Payment.objects.select_related("invoice").filter(id=parse_uuid(payment_id)).first()
    if pay is None:
        raise not_found("That payment")
    inv = pay.invoice
    with transaction.atomic():
        pay.delete()
        next_status = _recalc_invoice_payment_status(inv)
    audit(APP, me, f"Reversed payment on invoice {inv.invoice_number}")
    return ok({"ok": True, "status": next_status})


# ---- Project Expenses & Cloud Spend -------------------------------------------------------------


class ExpenseBody(BaseModel):
    project_id: Annotated[str, StringConstraints(strip_whitespace=True, max_length=63)] | None = None
    category: ExpenseCategoryCode = "cloud_hosting"
    vendor: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] = ""
    currency: CurrencyCode = "USD"
    amount_minor: Annotated[int, Field(gt=0, le=10**14)]
    incurred_on: date
    recurring_monthly: bool = False
    billable_to_client: bool = False

    model_config = ConfigDict(alias_generator=to_camel)


@methods("GET", "POST")
def expenses_view(request: HttpRequest) -> HttpResponse:
    me = require_member(request, *EXPENSE_ROLES)

    if request.method == "POST":
        ratelimit.hit("erp:expense:write", me.user_id, limit=60, window_seconds=15 * 60)
        body = read_json(request, ExpenseBody)
        project = None
        if body.project_id:
            project = Project.objects.filter(id=parse_slug(body.project_id)).first()
            if project is None:
                raise not_found("That project")
        exp = ProjectExpense.objects.create(
            project=project,
            category=body.category,
            vendor=body.vendor,
            description=body.description,
            currency=body.currency,
            amount_minor=body.amount_minor,
            incurred_on=body.incurred_on,
            recurring_monthly=body.recurring_monthly,
            billable_to_client=body.billable_to_client,
            recorded_by_name=me.name,
        )
        scope_label = project.name if project else "Company overhead"
        audit(APP, me, f"Recorded expense ({body.vendor} · {scope_label})")
        return ok({"id": str(exp.id)}, status=201)

    rows = list(ProjectExpense.objects.select_related("project").order_by("-incurred_on", "-created_at"))
    total_by_cur: dict[str, int] = {}
    recurring_by_cur: dict[str, int] = {}
    billable_by_cur: dict[str, int] = {}
    by_category: dict[str, int] = {}
    for e in rows:
        amt = int(e.amount_minor)
        total_by_cur[e.currency] = total_by_cur.get(e.currency, 0) + amt
        if e.recurring_monthly:
            recurring_by_cur[e.currency] = recurring_by_cur.get(e.currency, 0) + amt
        if e.billable_to_client:
            billable_by_cur[e.currency] = billable_by_cur.get(e.currency, 0) + amt
        by_category[e.category] = by_category.get(e.category, 0) + 1

    projects = [{"id": p.id, "name": p.name} for p in Project.objects.order_by("name")]
    return ok(
        {
            "canDelete": me.role in FINANCE_ROLES,
            "expenses": [
                {
                    "id": str(e.id),
                    "projectId": e.project_id,
                    "projectName": e.project.name if e.project else "Company overhead",
                    "category": e.category,
                    "vendor": e.vendor,
                    "description": e.description,
                    "currency": e.currency,
                    "amountMinor": int(e.amount_minor),
                    "incurredOn": e.incurred_on.isoformat(),
                    "recurringMonthly": e.recurring_monthly,
                    "billableToClient": e.billable_to_client,
                    "recordedByName": e.recorded_by_name,
                }
                for e in rows
            ],
            "summary": {
                "count": len(rows),
                "totalByCurrency": total_by_cur,
                "recurringMonthlyByCurrency": recurring_by_cur,
                "billableByCurrency": billable_by_cur,
                "byCategoryCount": by_category,
            },
            "projects": projects,
        }
    )


@methods("POST")
def remove_expense(request: HttpRequest, expense_id: str) -> HttpResponse:
    me = require_member(request, *FINANCE_ROLES)
    exp = ProjectExpense.objects.filter(id=parse_uuid(expense_id)).first()
    if exp is None:
        raise not_found("That expense")
    vendor = exp.vendor
    exp.delete()
    audit(APP, me, f"Deleted expense ({vendor})")
    return ok({"ok": True})


# ---- Rate Cards (Strictly Owner & Finance) ------------------------------------------------------


class RateCardBody(BaseModel):
    member_id: str | None = None
    role_label: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] = ""
    currency: CurrencyCode = "NGN"
    internal_cost_hourly_minor: Annotated[int, Field(ge=0, le=10**12)] = 0
    default_billable_hourly_minor: Annotated[int, Field(ge=0, le=10**12)] = 0
    effective_from: date

    model_config = ConfigDict(alias_generator=to_camel)

    @model_validator(mode="after")
    def _target(self):
        if not self.member_id and not self.role_label:
            raise ValueError("Pick a teammate or enter a role default (e.g. developer).")
        return self


@methods("GET", "POST")
def rate_cards_view(request: HttpRequest) -> HttpResponse:
    me = require_member(request, *FINANCE_ROLES)

    if request.method == "POST":
        ratelimit.hit("erp:rate:write", me.user_id, limit=40, window_seconds=15 * 60)
        body = read_json(request, RateCardBody)
        member = None
        if body.member_id:
            member = LabsMember.objects.filter(user_id=parse_uuid(body.member_id)).first()
            if member is None:
                raise ApiError(400, "invalid_input", "That teammate doesn't exist.")
        rc = RateCard.objects.create(
            member=member,
            role_label=body.role_label or (member.role if member else ""),
            currency=body.currency,
            internal_cost_hourly_minor=body.internal_cost_hourly_minor,
            default_billable_hourly_minor=body.default_billable_hourly_minor,
            effective_from=body.effective_from,
        )
        who = member.name if member else f"Role: {rc.role_label}"
        audit(APP, me, f"Saved rate card for {who} ({rc.currency})")
        return ok({"id": str(rc.id)}, status=201)

    cards = list(RateCard.objects.select_related("member").order_by("-effective_from", "-created_at"))
    members = [
        {"id": str(uid), "name": name, "role": role}
        for uid, name, role in LabsMember.objects.order_by("name").values_list("user_id", "name", "role")
    ]
    return ok(
        {
            "rateCards": [
                {
                    "id": str(rc.id),
                    "memberId": str(rc.member_id) if rc.member_id else None,
                    "memberName": rc.member.name if rc.member else None,
                    "roleLabel": rc.role_label,
                    "currency": rc.currency,
                    "internalCostHourlyMinor": int(rc.internal_cost_hourly_minor),
                    "defaultBillableHourlyMinor": int(rc.default_billable_hourly_minor),
                    "effectiveFrom": rc.effective_from.isoformat(),
                }
                for rc in cards
            ],
            "members": members,
        }
    )


@methods("POST")
def remove_rate_card(request: HttpRequest, card_id: str) -> HttpResponse:
    me = require_member(request, *FINANCE_ROLES)
    rc = RateCard.objects.select_related("member").filter(id=parse_uuid(card_id)).first()
    if rc is None:
        raise not_found("That rate card")
    who = rc.member.name if rc.member else rc.role_label
    rc.delete()
    audit(APP, me, f"Removed rate card for {who}")
    return ok({"ok": True})


# ---- Project P&L & Executive Margin Dashboard ---------------------------------------------------


@methods("GET")
def finance_pnl_view(request: HttpRequest) -> HttpResponse:
    """
    Per-project profitability & margin report:
    Revenue (Contracted, Invoiced, Collected) vs Delivery Labor Cost (approved hours x rate card)
    + Direct Project Expenses -> Gross Profit & Margin %. Strictly Owner & Finance.
    """
    require_member(request, *FINANCE_ROLES)

    projects = list(Project.objects.select_related("client").order_by("name"))
    contracts = list(Contract.objects.exclude(status=Contract.Status.CANCELLED))
    invoices = list(Invoice.objects.exclude(status=Invoice.Status.VOID))
    expenses = list(ProjectExpense.objects.all())
    rate_cards = list(RateCard.objects.order_by("-effective_from", "-created_at"))
    time_entries = list(
        TimeEntry.objects.select_related("member").filter(approval=TimeEntry.Approval.APPROVED)
    )

    contracted_by_proj: dict[str, tuple[str, int]] = {}
    for k in contracts:
        cur, prev = contracted_by_proj.get(k.project_id, (k.currency, 0))
        contracted_by_proj[k.project_id] = (cur, prev + int(k.total_value_minor))

    invoiced_by_proj: dict[str, int] = {}
    collected_by_proj: dict[str, int] = {}
    inv_cur_by_proj: dict[str, str] = {}
    for inv in invoices:
        if not inv.project_id:
            continue
        inv_cur_by_proj.setdefault(inv.project_id, inv.currency)
        invoiced_by_proj[inv.project_id] = invoiced_by_proj.get(inv.project_id, 0) + int(inv.total_minor)
        collected_by_proj[inv.project_id] = collected_by_proj.get(inv.project_id, 0) + int(inv.paid_minor)

    labor_by_proj: dict[str, int] = {}
    hours_by_proj: dict[str, float] = {}
    billable_hrs_by_proj: dict[str, float] = {}
    for te in time_entries:
        hrs = float(te.hours)
        hours_by_proj[te.project_id] = round(hours_by_proj.get(te.project_id, 0.0) + hrs, 2)
        if te.billable:
            billable_hrs_by_proj[te.project_id] = round(
                billable_hrs_by_proj.get(te.project_id, 0.0) + hrs, 2
            )
        rc = _resolve_rate_card(str(te.member_id), te.member.role, rate_cards)
        if rc:
            labor_by_proj[te.project_id] = labor_by_proj.get(te.project_id, 0) + round(
                hrs * int(rc.internal_cost_hourly_minor)
            )

    direct_exp_by_proj: dict[str, int] = {}
    overhead_by_cur: dict[str, int] = {}
    for e in expenses:
        amt = int(e.amount_minor)
        if e.project_id:
            direct_exp_by_proj[e.project_id] = direct_exp_by_proj.get(e.project_id, 0) + amt
        else:
            overhead_by_cur[e.currency] = overhead_by_cur.get(e.currency, 0) + amt

    rows: list[dict[str, Any]] = []
    tot_invoiced_by_cur: dict[str, int] = {}
    tot_collected_by_cur: dict[str, int] = {}
    tot_cost_by_cur: dict[str, int] = {}

    for p in projects:
        c_cur, contracted = contracted_by_proj.get(p.id, (p.client.currency if p.client else "NGN", 0))
        currency = inv_cur_by_proj.get(p.id, c_cur)
        invoiced = invoiced_by_proj.get(p.id, 0)
        collected = collected_by_proj.get(p.id, 0)
        labor = labor_by_proj.get(p.id, 0)
        direct_exp = direct_exp_by_proj.get(p.id, 0)
        total_cost = labor + direct_exp
        revenue_basis = invoiced if invoiced > 0 else contracted
        gross_profit = revenue_basis - total_cost
        margin_pct = round((gross_profit / revenue_basis) * 100.0, 1) if revenue_basis > 0 else None
        burn_pct = round((total_cost / contracted) * 100.0, 1) if contracted > 0 else None

        tot_invoiced_by_cur[currency] = tot_invoiced_by_cur.get(currency, 0) + invoiced
        tot_collected_by_cur[currency] = tot_collected_by_cur.get(currency, 0) + collected
        tot_cost_by_cur[currency] = tot_cost_by_cur.get(currency, 0) + total_cost

        rows.append(
            {
                "projectId": p.id,
                "projectName": p.name,
                "clientId": str(p.client_id) if p.client_id else None,
                "clientName": p.client.name if p.client else "Internal",
                "currency": currency,
                "contractedMinor": contracted,
                "invoicedMinor": invoiced,
                "collectedMinor": collected,
                "approvedHours": hours_by_proj.get(p.id, 0.0),
                "billableHours": billable_hrs_by_proj.get(p.id, 0.0),
                "laborCostMinor": labor,
                "directExpensesMinor": direct_exp,
                "totalCostMinor": total_cost,
                "grossProfitMinor": gross_profit,
                "marginPct": margin_pct,
                "budgetBurnPct": burn_pct,
            }
        )

    cards_out = [
        {
            "id": str(rc.id),
            "memberId": str(rc.member_id) if rc.member_id else None,
            "memberName": rc.member.name if rc.member else None,
            "roleLabel": rc.role_label,
            "currency": rc.currency,
            "internalCostHourlyMinor": int(rc.internal_cost_hourly_minor),
            "defaultBillableHourlyMinor": int(rc.default_billable_hourly_minor),
            "effectiveFrom": rc.effective_from.isoformat(),
        }
        for rc in rate_cards
    ]
    members = [
        {"id": str(uid), "name": name, "role": role}
        for uid, name, role in LabsMember.objects.order_by("name").values_list("user_id", "name", "role")
    ]

    return ok(
        {
            "rows": rows,
            "summary": {
                "invoicedByCurrency": tot_invoiced_by_cur,
                "collectedByCurrency": tot_collected_by_cur,
                "deliveryCostByCurrency": tot_cost_by_cur,
                "overheadByCurrency": overhead_by_cur,
                "totalApprovedHours": round(sum(hours_by_proj.values()), 2),
            },
            "rateCards": cards_out,
            "members": members,
        }
    )


@methods("GET")
def payroll_export_csv(request: HttpRequest) -> HttpResponse:
    """Monthly payroll & contractor payout CSV combining approved hours x internal cost rate."""
    me = require_member(request, *FINANCE_ROLES)
    raw_month = (request.GET.get("month") or "").strip()
    today = timezone.localdate()
    if raw_month and len(raw_month) == 7:
        try:
            year, month = map(int, raw_month.split("-"))
            start = date(year, month, 1)
        except ValueError:
            raise ApiError(400, "invalid_input", "Use YYYY-MM for month.") from None
    else:
        start = date(today.year, today.month, 1)

    next_month = date(start.year + 1, 1, 1) if start.month == 12 else date(start.year, start.month + 1, 1)
    end = next_month - timedelta(days=1)

    members = list(LabsMember.objects.order_by("name"))
    rate_cards = list(RateCard.objects.order_by("-effective_from", "-created_at"))
    entries = list(
        TimeEntry.objects.filter(
            approval=TimeEntry.Approval.APPROVED,
            work_date__gte=start,
            work_date__lte=end,
        )
    )

    by_member: dict[str, list[TimeEntry]] = {}
    for te in entries:
        by_member.setdefault(str(te.member_id), []).append(te)

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Month",
            "Teammate",
            "Role",
            "Approved Hours",
            "Billable Hours",
            "Internal Hours",
            "Currency",
            "Hourly Cost Rate",
            "Estimated Labor Cost",
        ]
    )
    month_str = start.strftime("%Y-%m")
    for m in members:
        mid = str(m.user_id)
        rows = by_member.get(mid, [])
        tot_h = sum(float(r.hours) for r in rows)
        bill_h = sum(float(r.hours) for r in rows if r.billable)
        rc = _resolve_rate_card(mid, m.role, rate_cards)
        cur = rc.currency if rc else "NGN"
        rate_major = (int(rc.internal_cost_hourly_minor) / 100.0) if rc else 0.0
        cost_major = round(tot_h * rate_major, 2)
        writer.writerow(
            [
                month_str,
                m.name,
                m.role,
                f"{tot_h:.2f}",
                f"{bill_h:.2f}",
                f"{tot_h - bill_h:.2f}",
                cur,
                f"{rate_major:.2f}",
                f"{cost_major:.2f}",
            ]
        )

    audit(APP, me, f"Exported payroll summary CSV ({month_str})")
    resp = HttpResponse(buf.getvalue(), content_type="text/csv; charset=utf-8")
    resp["Content-Disposition"] = f'attachment; filename="legend-labs-payroll-{month_str}.csv"'
    resp["Cache-Control"] = "no-store"
    return resp
