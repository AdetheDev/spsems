"""
Legend Labs Software Solutions ERP — Phase 1 Commercial & Delivery Models:
Clients, Client Contacts, Sales/Scoping Deals, Contracts, Deliverable Milestones, and
Billable Change Requests. All monetary values are stored in minor units (BIGINT, e.g. kobo/cents)
to guarantee zero floating-point rounding errors.
"""

from django.db import models
from django.db.models.functions import Length, Now
from django.db.models.lookups import LessThanOrEqual

from core.models import Task
from labs.models import SLUG, LabsMember, Project

CURRENCIES = ("NGN", "USD", "GBP", "EUR")
BILLING_MODELS = ("fixed", "tm", "retainer", "saas")


class Client(models.Model):
    class Status(models.TextChoices):
        LEAD = "lead"
        ACTIVE = "active"
        RETAINER = "retainer"
        PAUSED = "paused"
        CHURNED = "churned"

    class Currency(models.TextChoices):
        NGN = "NGN"
        USD = "USD"
        GBP = "GBP"
        EUR = "EUR"

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    name = models.CharField(max_length=160)
    slug = models.TextField(unique=True)
    status = models.TextField(choices=Status.choices, db_default="active")
    currency = models.TextField(choices=Currency.choices, db_default="NGN")
    billing_email = models.TextField(null=True)
    tax_id = models.TextField(null=True)
    billing_address = models.TextField(db_default="")
    notes = models.TextField(db_default="")
    account_owner = models.ForeignKey(
        LabsMember, null=True, on_delete=models.DB_SET_NULL, db_column="account_owner_id", related_name="+"
    )
    created_at = models.DateTimeField(db_default=Now())
    updated_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "erp_clients"
        indexes = [models.Index(fields=["status", "name"], name="erp_clients_status_name_idx")]
        constraints = [
            models.CheckConstraint(condition=models.Q(slug__regex=SLUG), name="erp_clients_slug_valid"),
            models.CheckConstraint(
                condition=models.Q(status__in=["lead", "active", "retainer", "paused", "churned"]),
                name="erp_clients_status_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(currency__in=CURRENCIES), name="erp_clients_currency_valid"
            ),
        ]


class ClientContact(models.Model):
    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    client = models.ForeignKey(Client, on_delete=models.DB_CASCADE, related_name="contacts")
    name = models.CharField(max_length=120)
    email = models.TextField()
    phone = models.TextField(db_default="")
    role_title = models.TextField(db_default="")
    is_primary = models.BooleanField(db_default=False)
    is_billing = models.BooleanField(db_default=False)
    created_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "erp_client_contacts"
        indexes = [models.Index(fields=["client"], name="erp_contacts_client_idx")]


class Deal(models.Model):
    class Stage(models.TextChoices):
        LEAD = "lead"
        DISCOVERY = "discovery"
        PROPOSAL = "proposal"
        NEGOTIATION = "negotiation"
        WON = "won"
        LOST = "lost"

    class BillingModel(models.TextChoices):
        FIXED = "fixed"
        TM = "tm"
        RETAINER = "retainer"
        SAAS = "saas"

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    client = models.ForeignKey(Client, on_delete=models.DB_CASCADE, related_name="deals")
    title = models.CharField(max_length=180)
    stage = models.TextField(choices=Stage.choices, db_default="lead")
    billing_model = models.TextField(choices=BillingModel.choices, db_default="fixed")
    currency = models.TextField(choices=Client.Currency.choices, db_default="NGN")
    estimated_value_minor = models.BigIntegerField(db_default=0)
    probability = models.IntegerField(db_default=25)
    expected_start = models.DateField(null=True)
    notes = models.TextField(db_default="")
    owner = models.ForeignKey(
        LabsMember, null=True, on_delete=models.DB_SET_NULL, db_column="owner_id", related_name="+"
    )
    converted_project = models.ForeignKey(
        Project, null=True, on_delete=models.DB_SET_NULL, related_name="+"
    )
    created_at = models.DateTimeField(db_default=Now())
    updated_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "erp_deals"
        indexes = [models.Index(fields=["stage", "-updated_at"], name="erp_deals_stage_upd_idx")]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(stage__in=["lead", "discovery", "proposal", "negotiation", "won", "lost"]),
                name="erp_deals_stage_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(billing_model__in=BILLING_MODELS), name="erp_deals_billing_valid"
            ),
            models.CheckConstraint(
                condition=models.Q(currency__in=CURRENCIES), name="erp_deals_currency_valid"
            ),
            models.CheckConstraint(
                condition=models.Q(estimated_value_minor__gte=0), name="erp_deals_value_nonneg"
            ),
            models.CheckConstraint(
                condition=models.Q(probability__gte=0, probability__lte=100), name="erp_deals_prob_range"
            ),
        ]


class Contract(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft"
        ACTIVE = "active"
        COMPLETED = "completed"
        CANCELLED = "cancelled"

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    client = models.ForeignKey(Client, on_delete=models.DB_CASCADE, related_name="contracts")
    project = models.ForeignKey(Project, on_delete=models.DB_CASCADE, related_name="contracts")
    title = models.CharField(max_length=180)
    billing_model = models.TextField(choices=Deal.BillingModel.choices, db_default="fixed")
    status = models.TextField(choices=Status.choices, db_default="active")
    currency = models.TextField(choices=Client.Currency.choices, db_default="NGN")
    total_value_minor = models.BigIntegerField(db_default=0)
    monthly_retainer_minor = models.BigIntegerField(null=True)
    included_hours_monthly = models.DecimalField(max_digits=7, decimal_places=2, null=True)
    start_date = models.DateField(null=True)
    end_date = models.DateField(null=True)
    renewal_date = models.DateField(null=True)
    document_url = models.TextField(null=True)
    notes = models.TextField(db_default="")
    created_at = models.DateTimeField(db_default=Now())
    updated_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "erp_contracts"
        indexes = [models.Index(fields=["project", "status"], name="erp_contracts_proj_st_idx")]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(billing_model__in=BILLING_MODELS), name="erp_contracts_billing_valid"
            ),
            models.CheckConstraint(
                condition=models.Q(status__in=["draft", "active", "completed", "cancelled"]),
                name="erp_contracts_status_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(currency__in=CURRENCIES), name="erp_contracts_currency_valid"
            ),
            models.CheckConstraint(
                condition=models.Q(total_value_minor__gte=0), name="erp_contracts_value_nonneg"
            ),
            models.CheckConstraint(
                condition=models.Q(monthly_retainer_minor__isnull=True)
                | models.Q(monthly_retainer_minor__gte=0),
                name="erp_contracts_retainer_nonneg",
            ),
            models.CheckConstraint(
                condition=models.Q(document_url__isnull=True)
                | models.Q(document_url__startswith="https://"),
                name="erp_contracts_doc_https",
            ),
        ]


class Milestone(models.Model):
    class Status(models.TextChoices):
        PLANNED = "planned"
        IN_PROGRESS = "in_progress"
        CLIENT_REVIEW = "client_review"
        APPROVED = "approved"
        INVOICED = "invoiced"

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    project = models.ForeignKey(Project, on_delete=models.DB_CASCADE, related_name="milestones")
    contract = models.ForeignKey(Contract, null=True, on_delete=models.DB_SET_NULL, related_name="milestones")
    title = models.CharField(max_length=180)
    description = models.TextField(db_default="")
    due_date = models.DateField(null=True)
    amount_minor = models.BigIntegerField(db_default=0)
    currency = models.TextField(choices=Client.Currency.choices, db_default="NGN")
    status = models.TextField(choices=Status.choices, db_default="planned")
    approved_by_name = models.TextField(null=True)
    approved_at = models.DateTimeField(null=True)
    position = models.IntegerField(db_default=0)
    created_at = models.DateTimeField(db_default=Now())
    updated_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "erp_milestones"
        indexes = [models.Index(fields=["project", "position", "due_date"], name="erp_milestones_proj_idx")]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(
                    status__in=["planned", "in_progress", "client_review", "approved", "invoiced"]
                ),
                name="erp_milestones_status_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(currency__in=CURRENCIES), name="erp_milestones_currency_valid"
            ),
            models.CheckConstraint(
                condition=models.Q(amount_minor__gte=0), name="erp_milestones_amount_nonneg"
            ),
            models.CheckConstraint(
                condition=LessThanOrEqual(Length("description"), 2000), name="erp_milestones_desc_len"
            ),
        ]


class ChangeRequest(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft"
        SENT = "sent"
        APPROVED = "approved"
        DECLINED = "declined"

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    project = models.ForeignKey(Project, on_delete=models.DB_CASCADE, related_name="change_requests")
    contract = models.ForeignKey(
        Contract, null=True, on_delete=models.DB_SET_NULL, related_name="change_requests"
    )
    source_channel_id = models.TextField(null=True)
    title = models.CharField(max_length=180)
    scope_summary = models.TextField(db_default="")
    extra_hours = models.DecimalField(max_digits=7, decimal_places=2, db_default=0)
    amount_minor = models.BigIntegerField(db_default=0)
    currency = models.TextField(choices=Client.Currency.choices, db_default="NGN")
    timeline_days_delta = models.IntegerField(db_default=0)
    status = models.TextField(choices=Status.choices, db_default="draft")
    decided_by_name = models.TextField(null=True)
    decided_at = models.DateTimeField(null=True)
    created_by_name = models.TextField(db_default="")
    created_at = models.DateTimeField(db_default=Now())
    updated_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "erp_change_requests"
        indexes = [models.Index(fields=["project", "-created_at"], name="erp_cr_proj_created_idx")]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(status__in=["draft", "sent", "approved", "declined"]),
                name="erp_cr_status_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(currency__in=CURRENCIES), name="erp_cr_currency_valid"
            ),
            models.CheckConstraint(
                condition=models.Q(amount_minor__gte=0), name="erp_cr_amount_nonneg"
            ),
            models.CheckConstraint(
                condition=models.Q(extra_hours__gte=0), name="erp_cr_hours_nonneg"
            ),
            models.CheckConstraint(
                condition=LessThanOrEqual(Length("scope_summary"), 2000), name="erp_cr_scope_len"
            ),
        ]


class TimeEntry(models.Model):
    """Billable or internal hours logged by a teammate against a project (optionally task/milestone)."""

    class Approval(models.TextChoices):
        PENDING = "pending"
        APPROVED = "approved"
        DECLINED = "declined"

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    member = models.ForeignKey(LabsMember, on_delete=models.DB_CASCADE, related_name="time_entries")
    project = models.ForeignKey(Project, on_delete=models.DB_CASCADE, related_name="time_entries")
    task = models.ForeignKey(Task, null=True, on_delete=models.DB_SET_NULL, related_name="time_entries")
    milestone = models.ForeignKey(
        Milestone, null=True, on_delete=models.DB_SET_NULL, related_name="time_entries"
    )
    work_date = models.DateField()
    hours = models.DecimalField(max_digits=5, decimal_places=2)
    billable = models.BooleanField(db_default=True)
    note = models.TextField(db_default="")
    approval = models.TextField(choices=Approval.choices, db_default="pending")
    approved_by = models.ForeignKey(
        LabsMember, null=True, on_delete=models.DB_SET_NULL, related_name="approved_time_entries"
    )
    approved_by_name = models.TextField(null=True)
    approved_at = models.DateTimeField(null=True)
    decision_note = models.TextField(null=True)
    invoice_line = models.ForeignKey(
        "InvoiceLine", null=True, on_delete=models.DB_SET_NULL, related_name="time_entries"
    )
    created_at = models.DateTimeField(db_default=Now())
    updated_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "erp_time_entries"
        indexes = [
            models.Index(fields=["member", "-work_date"], name="erp_time_member_date_idx"),
            models.Index(fields=["project", "-work_date"], name="erp_time_proj_date_idx"),
            models.Index(fields=["approval", "-work_date"], name="erp_time_approval_date_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(hours__gt=0) & models.Q(hours__lte=24),
                name="erp_time_hours_range",
            ),
            models.CheckConstraint(
                condition=models.Q(approval__in=["pending", "approved", "declined"]),
                name="erp_time_approval_valid",
            ),
            models.CheckConstraint(
                condition=LessThanOrEqual(Length("note"), 500),
                name="erp_time_note_len",
            ),
            models.CheckConstraint(
                condition=models.Q(decision_note__isnull=True)
                | LessThanOrEqual(Length("decision_note"), 400),
                name="erp_time_decision_note_len",
            ),
        ]


class Allocation(models.Model):
    """Planned weekly hours for one teammate on one project (week_start is always a Monday)."""

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    member = models.ForeignKey(LabsMember, on_delete=models.DB_CASCADE, related_name="allocations")
    project = models.ForeignKey(Project, on_delete=models.DB_CASCADE, related_name="allocations")
    week_start = models.DateField()
    planned_hours = models.DecimalField(max_digits=5, decimal_places=2)
    note = models.TextField(db_default="")
    updated_by = models.ForeignKey(
        LabsMember, null=True, on_delete=models.DB_SET_NULL, related_name="+"
    )
    created_at = models.DateTimeField(db_default=Now())
    updated_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "erp_allocations"
        indexes = [
            models.Index(fields=["week_start", "member"], name="erp_alloc_week_member_idx"),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["member", "project", "week_start"],
                name="erp_alloc_member_proj_week_uniq",
            ),
            models.CheckConstraint(
                condition=models.Q(planned_hours__gte=0) & models.Q(planned_hours__lte=80),
                name="erp_alloc_hours_range",
            ),
            models.CheckConstraint(
                condition=LessThanOrEqual(Length("note"), 300),
                name="erp_alloc_note_len",
            ),
        ]


class LeaveRequest(models.Model):
    """Time-off / PTO requests that automatically deduct weekly capacity once approved."""

    class Kind(models.TextChoices):
        ANNUAL = "annual"
        SICK = "sick"
        UNPAID = "unpaid"
        PUBLIC = "public"

    class Status(models.TextChoices):
        WAITING = "waiting"
        APPROVED = "approved"
        DECLINED = "declined"

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    member = models.ForeignKey(LabsMember, on_delete=models.DB_CASCADE, related_name="leave_requests")
    kind = models.TextField(choices=Kind.choices, db_default="annual")
    start_date = models.DateField()
    end_date = models.DateField()
    reason = models.TextField(db_default="")
    status = models.TextField(choices=Status.choices, db_default="waiting")
    decided_by = models.ForeignKey(
        LabsMember, null=True, on_delete=models.DB_SET_NULL, related_name="decided_leave_requests"
    )
    decided_by_name = models.TextField(null=True)
    decided_at = models.DateTimeField(null=True)
    decision_note = models.TextField(null=True)
    created_at = models.DateTimeField(db_default=Now())
    updated_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "erp_leave_requests"
        indexes = [
            models.Index(fields=["status", "start_date"], name="erp_leave_status_start_idx"),
            models.Index(fields=["member", "-start_date"], name="erp_leave_member_start_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(kind__in=["annual", "sick", "unpaid", "public"]),
                name="erp_leave_kind_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(status__in=["waiting", "approved", "declined"]),
                name="erp_leave_status_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(end_date__gte=models.F("start_date")),
                name="erp_leave_end_after_start",
            ),
            models.CheckConstraint(
                condition=LessThanOrEqual(Length("reason"), 500),
                name="erp_leave_reason_len",
            ),
            models.CheckConstraint(
                condition=models.Q(decision_note__isnull=True)
                | LessThanOrEqual(Length("decision_note"), 400),
                name="erp_leave_decision_note_len",
            ),
        ]


class RateCard(models.Model):
    """Internal labor cost & default billable hourly rate (minor units). Strictly Owner & Finance."""

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    member = models.ForeignKey(
        LabsMember, null=True, on_delete=models.DB_CASCADE, related_name="rate_cards"
    )
    role_label = models.CharField(max_length=80, db_default="")
    currency = models.TextField(choices=Client.Currency.choices, db_default="NGN")
    internal_cost_hourly_minor = models.BigIntegerField(db_default=0)
    default_billable_hourly_minor = models.BigIntegerField(db_default=0)
    effective_from = models.DateField()
    created_at = models.DateTimeField(db_default=Now())
    updated_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "erp_rate_cards"
        indexes = [models.Index(fields=["member", "-effective_from"], name="erp_rates_member_eff_idx")]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(currency__in=CURRENCIES), name="erp_rates_currency_valid"
            ),
            models.CheckConstraint(
                condition=models.Q(internal_cost_hourly_minor__gte=0), name="erp_rates_cost_nonneg"
            ),
            models.CheckConstraint(
                condition=models.Q(default_billable_hourly_minor__gte=0),
                name="erp_rates_billable_nonneg",
            ),
        ]


class Invoice(models.Model):
    """Multi-currency client invoice generated manually or from approved milestones/timesheets."""

    class Status(models.TextChoices):
        DRAFT = "draft"
        SENT = "sent"
        PART_PAID = "part_paid"
        PAID = "paid"
        OVERDUE = "overdue"
        VOID = "void"

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    invoice_number = models.CharField(max_length=40, unique=True)
    client = models.ForeignKey(Client, on_delete=models.DB_CASCADE, related_name="invoices")
    project = models.ForeignKey(Project, null=True, on_delete=models.DB_SET_NULL, related_name="invoices")
    contract = models.ForeignKey(Contract, null=True, on_delete=models.DB_SET_NULL, related_name="invoices")
    currency = models.TextField(choices=Client.Currency.choices, db_default="NGN")
    issue_date = models.DateField()
    due_date = models.DateField()
    subtotal_minor = models.BigIntegerField(db_default=0)
    tax_rate_bps = models.IntegerField(db_default=0)
    tax_minor = models.BigIntegerField(db_default=0)
    total_minor = models.BigIntegerField(db_default=0)
    paid_minor = models.BigIntegerField(db_default=0)
    status = models.TextField(choices=Status.choices, db_default="draft")
    notes = models.TextField(db_default="")
    created_by_name = models.TextField(db_default="")
    created_at = models.DateTimeField(db_default=Now())
    updated_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "erp_invoices"
        indexes = [
            models.Index(fields=["status", "due_date"], name="erp_inv_status_due_idx"),
            models.Index(fields=["client", "-issue_date"], name="erp_inv_client_issue_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(status__in=["draft", "sent", "part_paid", "paid", "overdue", "void"]),
                name="erp_inv_status_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(currency__in=CURRENCIES), name="erp_inv_currency_valid"
            ),
            models.CheckConstraint(
                condition=models.Q(subtotal_minor__gte=0)
                & models.Q(tax_minor__gte=0)
                & models.Q(total_minor__gte=0)
                & models.Q(paid_minor__gte=0),
                name="erp_inv_amounts_nonneg",
            ),
            models.CheckConstraint(
                condition=models.Q(tax_rate_bps__gte=0) & models.Q(tax_rate_bps__lte=5000),
                name="erp_inv_tax_bps_range",
            ),
            models.CheckConstraint(
                condition=models.Q(due_date__gte=models.F("issue_date")),
                name="erp_inv_due_after_issue",
            ),
            models.CheckConstraint(
                condition=LessThanOrEqual(Length("notes"), 2000), name="erp_inv_notes_len"
            ),
        ]


class InvoiceLine(models.Model):
    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    invoice = models.ForeignKey(Invoice, on_delete=models.DB_CASCADE, related_name="lines")
    description = models.CharField(max_length=240)
    quantity = models.DecimalField(max_digits=10, decimal_places=2, db_default=1)
    unit_price_minor = models.BigIntegerField(db_default=0)
    amount_minor = models.BigIntegerField(db_default=0)
    milestone = models.ForeignKey(
        Milestone, null=True, on_delete=models.DB_SET_NULL, related_name="invoice_lines"
    )
    position = models.IntegerField(db_default=0)

    class Meta:
        db_table = "erp_invoice_lines"
        indexes = [models.Index(fields=["invoice", "position"], name="erp_inv_lines_pos_idx")]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity__gt=0), name="erp_inv_lines_qty_pos"
            ),
            models.CheckConstraint(
                condition=models.Q(unit_price_minor__gte=0) & models.Q(amount_minor__gte=0),
                name="erp_inv_lines_amounts_nonneg",
            ),
        ]


class Payment(models.Model):
    class Method(models.TextChoices):
        BANK_TRANSFER = "bank_transfer"
        PAYSTACK = "paystack"
        STRIPE = "stripe"
        CARD = "card"
        CASH = "cash"
        OTHER = "other"

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    invoice = models.ForeignKey(Invoice, on_delete=models.DB_CASCADE, related_name="payments")
    amount_minor = models.BigIntegerField()
    paid_at = models.DateField()
    method = models.TextField(choices=Method.choices, db_default="bank_transfer")
    reference = models.CharField(max_length=120, db_default="")
    note = models.TextField(db_default="")
    recorded_by = models.ForeignKey(
        LabsMember, null=True, on_delete=models.DB_SET_NULL, related_name="recorded_payments"
    )
    recorded_by_name = models.TextField(db_default="")
    created_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "erp_payments"
        indexes = [models.Index(fields=["invoice", "-paid_at"], name="erp_pay_inv_date_idx")]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(amount_minor__gt=0), name="erp_pay_amount_pos"
            ),
            models.CheckConstraint(
                condition=models.Q(
                    method__in=["bank_transfer", "paystack", "stripe", "card", "cash", "other"]
                ),
                name="erp_pay_method_valid",
            ),
            models.CheckConstraint(
                condition=LessThanOrEqual(Length("note"), 500), name="erp_pay_note_len"
            ),
        ]


class ProjectExpense(models.Model):
    """Cloud hosting, DB, AI API, domain/SSL, contractor, seat, or overhead spend."""

    class Category(models.TextChoices):
        CLOUD_HOSTING = "cloud_hosting"
        DATABASE = "database"
        AI_API = "ai_api"
        DOMAIN_SSL = "domain_ssl"
        CONTRACTOR = "contractor"
        SOFTWARE_SEAT = "software_seat"
        HARDWARE = "hardware"
        OTHER = "other"

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    project = models.ForeignKey(Project, null=True, on_delete=models.DB_SET_NULL, related_name="expenses")
    category = models.TextField(choices=Category.choices, db_default="cloud_hosting")
    vendor = models.CharField(max_length=120)
    description = models.TextField(db_default="")
    currency = models.TextField(choices=Client.Currency.choices, db_default="USD")
    amount_minor = models.BigIntegerField()
    incurred_on = models.DateField()
    recurring_monthly = models.BooleanField(db_default=False)
    billable_to_client = models.BooleanField(db_default=False)
    recorded_by_name = models.TextField(db_default="")
    created_at = models.DateTimeField(db_default=Now())
    updated_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "erp_project_expenses"
        indexes = [
            models.Index(fields=["project", "-incurred_on"], name="erp_exp_proj_date_idx"),
            models.Index(fields=["category", "-incurred_on"], name="erp_exp_cat_date_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(
                    category__in=[
                        "cloud_hosting",
                        "database",
                        "ai_api",
                        "domain_ssl",
                        "contractor",
                        "software_seat",
                        "hardware",
                        "other",
                    ]
                ),
                name="erp_exp_category_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(currency__in=CURRENCIES), name="erp_exp_currency_valid"
            ),
            models.CheckConstraint(
                condition=models.Q(amount_minor__gt=0), name="erp_exp_amount_pos"
            ),
            models.CheckConstraint(
                condition=LessThanOrEqual(Length("description"), 500), name="erp_exp_desc_len"
            ),
        ]


class SlaPolicy(models.Model):
    """Per-project response, resolution, and uptime SLA targets."""

    class Priority(models.TextChoices):
        URGENT = "urgent"
        HIGH = "high"
        NORMAL = "normal"
        LOW = "low"

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    project = models.ForeignKey(Project, on_delete=models.DB_CASCADE, related_name="sla_policies")
    priority = models.TextField(choices=Priority.choices, db_default="high")
    first_response_minutes = models.IntegerField(db_default=60)
    resolution_minutes = models.IntegerField(db_default=240)
    # Basis points: 9990 = 99.90%, 9950 = 99.50%.
    uptime_target_bps = models.IntegerField(db_default=9990)
    created_at = models.DateTimeField(db_default=Now())
    updated_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "erp_sla_policies"
        constraints = [
            models.UniqueConstraint(fields=["project", "priority"], name="erp_sla_proj_priority_uniq"),
            models.CheckConstraint(
                condition=models.Q(priority__in=["urgent", "high", "normal", "low"]),
                name="erp_sla_priority_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(first_response_minutes__gt=0)
                & models.Q(resolution_minutes__gte=models.F("first_response_minutes")),
                name="erp_sla_minutes_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(uptime_target_bps__gte=5000) & models.Q(uptime_target_bps__lte=10000),
                name="erp_sla_uptime_bps_range",
            ),
        ]


class AssetLicense(models.Model):
    """Hardware, software seats, domains/SSLs, and API keys assigned to teammates or projects."""

    class Kind(models.TextChoices):
        HARDWARE = "hardware"
        SOFTWARE_SEAT = "software_seat"
        DOMAIN = "domain"
        SSL_CERT = "ssl_cert"
        API_KEY = "api_key"

    class BillingCycle(models.TextChoices):
        ONE_TIME = "one_time"
        MONTHLY = "monthly"
        ANNUAL = "annual"

    class Status(models.TextChoices):
        ACTIVE = "active"
        RECLAIMED = "reclaimed"
        RETIRED = "retired"

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    kind = models.TextField(choices=Kind.choices, db_default="software_seat")
    name = models.CharField(max_length=160)
    vendor = models.CharField(max_length=120, db_default="")
    identifier = models.CharField(max_length=120, db_default="")
    assigned_member = models.ForeignKey(
        LabsMember, null=True, on_delete=models.DB_SET_NULL, related_name="assets"
    )
    project = models.ForeignKey(Project, null=True, on_delete=models.DB_SET_NULL, related_name="assets")
    currency = models.TextField(choices=Client.Currency.choices, db_default="USD")
    cost_minor = models.BigIntegerField(db_default=0)
    billing_cycle = models.TextField(choices=BillingCycle.choices, db_default="monthly")
    renewal_date = models.DateField(null=True)
    status = models.TextField(choices=Status.choices, db_default="active")
    notes = models.TextField(db_default="")
    created_at = models.DateTimeField(db_default=Now())
    updated_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "erp_assets_licenses"
        indexes = [
            models.Index(fields=["status", "renewal_date"], name="erp_asset_status_renew_idx"),
            models.Index(fields=["assigned_member", "status"], name="erp_asset_member_status_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(kind__in=["hardware", "software_seat", "domain", "ssl_cert", "api_key"]),
                name="erp_asset_kind_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(billing_cycle__in=["one_time", "monthly", "annual"]),
                name="erp_asset_cycle_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(status__in=["active", "reclaimed", "retired"]),
                name="erp_asset_status_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(currency__in=CURRENCIES), name="erp_asset_currency_valid"
            ),
            models.CheckConstraint(
                condition=models.Q(cost_minor__gte=0), name="erp_asset_cost_nonneg"
            ),
            models.CheckConstraint(
                condition=LessThanOrEqual(Length("notes"), 1000), name="erp_asset_notes_len"
            ),
        ]


class ClientPortalLink(models.Model):
    """Hashed bearer link granting a client scoped portal access (deliverables, invoices, SLA report)."""

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    client = models.ForeignKey(Client, on_delete=models.DB_CASCADE, related_name="portal_links")
    label = models.CharField(max_length=120, db_default="Client portal")
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField(null=True)
    last_accessed_at = models.DateTimeField(null=True)
    revoked_at = models.DateTimeField(null=True)
    created_by_name = models.TextField(db_default="")
    created_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "erp_client_portal_links"
        indexes = [models.Index(fields=["client", "-created_at"], name="erp_portal_client_idx")]
