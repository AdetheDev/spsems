"""ERP Phase 3 test suite: Multi-Currency Invoicing, Payments, Cloud Expenses, Rate Cards,
Project P&L Margins, Payroll CSV Export, Finance RBAC, and Phase 3 Supabase RLS lockdown.
"""

from datetime import date
from decimal import Decimal
from pathlib import Path

import pytest
from pydantic import ValidationError

from erp.models import Invoice, InvoiceLine, Milestone, Payment, ProjectExpense, RateCard, TimeEntry
from erp.phase3_views import (
    ExpenseBody,
    InvoiceCreateBody,
    InvoiceLineInput,
    PaymentCreateBody,
    RateCardBody,
    _effective_status,
)
from labs.models import Project

from .fakes import error_code, make_user, post, sign_in

# ---------------------------------------------------------------------------
# Pure unit tests (run offline without Postgres)
# ---------------------------------------------------------------------------


def test_phase3_pydantic_validation_and_overdue_logic():
    inv_body = InvoiceCreateBody(
        clientId="11111111-1111-1111-1111-111111111111",
        currency="NGN",
        issueDate="2026-05-01",
        dueDate="2026-05-15",
        taxRateBps=750,
        lines=[
            InvoiceLineInput(
                description="Phase 1 build", quantity=Decimal("1"), unitPriceMinor=500_000_00
            )
        ],
    )
    assert inv_body.tax_rate_bps == 750

    with pytest.raises(ValidationError):
        InvoiceCreateBody(
            clientId="11111111-1111-1111-1111-111111111111",
            issueDate="2026-05-15",
            dueDate="2026-05-01",
            lines=[InvoiceLineInput(description="Bad dates")],
        )

    with pytest.raises(ValidationError):
        InvoiceCreateBody(
            clientId="11111111-1111-1111-1111-111111111111",
            issueDate="2026-05-01",
            dueDate="2026-05-15",
        )

    pay = PaymentCreateBody(amountMinor=100_000_00, paidAt="2026-05-10", method="paystack")
    assert pay.method == "paystack"

    with pytest.raises(ValidationError):
        PaymentCreateBody(amountMinor=0, paidAt="2026-05-10")

    exp = ExpenseBody(
        vendor="Vercel",
        category="cloud_hosting",
        currency="USD",
        amountMinor=2000,
        incurredOn="2026-05-01",
    )
    assert exp.amount_minor == 2000

    rc = RateCardBody(
        roleLabel="developer",
        currency="NGN",
        internalCostHourlyMinor=8000_00,
        defaultBillableHourlyMinor=25000_00,
        effectiveFrom="2026-01-01",
    )
    assert rc.role_label == "developer"

    with pytest.raises(ValidationError):
        RateCardBody(effectiveFrom="2026-01-01")

    # Effective overdue status check
    mock_inv = Invoice(status=Invoice.Status.SENT, issue_date=date(2026, 4, 1), due_date=date(2026, 4, 15))
    assert _effective_status(mock_inv, date(2026, 4, 20)) == Invoice.Status.OVERDUE
    assert _effective_status(mock_inv, date(2026, 4, 10)) == Invoice.Status.SENT


def test_phase3_lockdown_migration_covers_all_phase3_tables():
    from erp.migrations import __path__ as mig_path

    lockdown_sql = (Path(mig_path[0]) / "0006_phase3_lockdown.py").read_text(encoding="utf-8")
    for model in (RateCard, Invoice, InvoiceLine, Payment, ProjectExpense):
        table = model._meta.db_table
        assert table in lockdown_sql, f"{table} missing from erp/migrations/0006_phase3_lockdown.py"


# ---------------------------------------------------------------------------
# Full Django DB + API RBAC, Invoicing, Payments, P&L & Payroll tests
# ---------------------------------------------------------------------------


@pytest.mark.django_db
def test_phase3_finance_rbac_invoicing_payments_and_pnl(auth):
    make_user(auth, "owner@legendlabs.dev", labs="owner", two_step=True, name="Owner User")
    make_user(auth, "fin@legendlabs.dev", labs="finance", two_step=True, name="Finance Lead")
    make_user(auth, "admin@legendlabs.dev", labs="admin", two_step=True, name="Admin PM")
    dev_u = make_user(auth, "dev@legendlabs.dev", labs="developer", two_step=True, name="Dev Eng")

    owner = sign_in("labs", "owner@legendlabs.dev")
    fin = sign_in("labs", "fin@legendlabs.dev")
    admin = sign_in("labs", "admin@legendlabs.dev")
    dev = sign_in("labs", "dev@legendlabs.dev")

    # Strict Finance RBAC: Developer & Admin cannot view invoices, rate cards, P&L, or payroll CSV.
    for blocked in (dev, admin):
        assert error_code(blocked.get("/labs/erp/invoices")) == "forbidden"
        assert error_code(blocked.get("/labs/erp/rate-cards")) == "forbidden"
        assert error_code(blocked.get("/labs/erp/finance/pnl")) == "forbidden"
        assert error_code(blocked.get("/labs/erp/finance/payroll.csv")) == "forbidden"
    # Developer blocked from expenses; Admin allowed to log expenses.
    assert error_code(dev.get("/labs/erp/expenses")) == "forbidden"
    assert admin.get("/labs/erp/expenses").status_code == 200

    # Setup client, project, approved milestone, approved time entry, rate card, and direct expense.
    c_id = post(owner, "/labs/erp/clients", {"name": "Nova Bank", "currency": "NGN"}).json()["id"]
    proj = Project.objects.create(id="nova-app", name="Nova Banking App", client_id=c_id)
    ms = Milestone.objects.create(
        project=proj,
        title="Core Ledger Delivery",
        amount_minor=2_000_000_00,
        currency="NGN",
        status=Milestone.Status.APPROVED,
    )
    te = TimeEntry.objects.create(
        member_id=dev_u.id,
        project=proj,
        work_date=date(2026, 5, 5),
        hours=Decimal("10.00"),
        billable=True,
        approval=TimeEntry.Approval.APPROVED,
    )
    assert (
        post(
            fin,
            "/labs/erp/rate-cards",
            {
                "roleLabel": "developer",
                "currency": "NGN",
                "internalCostHourlyMinor": 10_000_00,
                "defaultBillableHourlyMinor": 30_000_00,
                "effectiveFrom": "2026-01-01",
            },
        ).status_code
        == 201
    )
    assert (
        post(
            admin,
            "/labs/erp/expenses",
            {
                "projectId": "nova-app",
                "category": "cloud_hosting",
                "vendor": "Vercel",
                "currency": "NGN",
                "amountMinor": 150_000_00,
                "incurredOn": "2026-05-06",
            },
        ).status_code
        == 201
    )

    # Finance generates one-click invoice pulling both approved milestone and billable time (7.5% VAT).
    inv_res = post(
        fin,
        "/labs/erp/invoices",
        {
            "clientId": c_id,
            "projectId": "nova-app",
            "currency": "NGN",
            "issueDate": "2026-05-10",
            "dueDate": "2026-05-24",
            "taxRateBps": 750,
            "status": "sent",
            "milestoneIds": [str(ms.id)],
            "timeEntryIds": [str(te.id)],
        },
    )
    assert inv_res.status_code == 201
    inv_id = inv_res.json()["id"]
    assert Milestone.objects.get(id=ms.id).status == Milestone.Status.INVOICED
    assert TimeEntry.objects.get(id=te.id).invoice_line_id is not None

    # Subtotal = 2,000,000 + (10h * 30,000 = 300,000) = 2,300,000; 7.5% tax = 172,500; total = 2,472,500.
    detail = fin.get(f"/labs/erp/invoices/{inv_id}").json()["invoice"]
    assert detail["subtotalMinor"] == 2_300_000_00
    assert detail["taxMinor"] == 172_500_00
    assert detail["totalMinor"] == 2_472_500_00

    # Partial payment -> part_paid; remaining payment -> paid.
    p1 = post(
        fin,
        f"/labs/erp/invoices/{inv_id}/payments",
        {"amountMinor": 1_000_000_00, "paidAt": "2026-05-12", "method": "bank_transfer"},
    )
    assert p1.status_code == 201 and p1.json()["status"] == "part_paid"

    p2 = post(
        fin,
        f"/labs/erp/invoices/{inv_id}/payments",
        {"amountMinor": 1_472_500_00, "paidAt": "2026-05-15", "method": "paystack"},
    )
    assert p2.status_code == 201 and p2.json()["status"] == "paid"

    # P&L calculates Labor (10h * 10,000 = 100,000) + Direct Expense (150,000) = 250,000 cost.
    pnl = fin.get("/labs/erp/finance/pnl").json()
    row = next(r for r in pnl["rows"] if r["projectId"] == "nova-app")
    assert row["invoicedMinor"] == 2_472_500_00
    assert row["collectedMinor"] == 2_472_500_00
    assert row["laborCostMinor"] == 100_000_00
    assert row["directExpensesMinor"] == 150_000_00
    assert row["grossProfitMinor"] == 2_222_500_00

    # Payroll CSV export succeeds for Finance & includes Dev Eng's 10.00h.
    csv_res = fin.get("/labs/erp/finance/payroll.csv?month=2026-05")
    assert csv_res.status_code == 200
    assert "Dev Eng" in csv_res.content.decode("utf-8")
