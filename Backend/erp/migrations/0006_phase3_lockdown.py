"""Enable Supabase Row Level Security (zero policies) and revoke public API role grants on Phase 3 ERP tables."""

from django.db import migrations

PHASE3_TABLES = (
    "erp_rate_cards",
    "erp_invoices",
    "erp_invoice_lines",
    "erp_payments",
    "erp_project_expenses",
)

LOCKDOWN_SQL = "\n".join(
    f"alter table public.{t} enable row level security;\n"
    f"revoke all on table public.{t} from anon, authenticated;"
    for t in PHASE3_TABLES
)


class Migration(migrations.Migration):
    dependencies = [
        ("erp", "0005_phase3_finance_pnl"),
    ]

    operations = [
        migrations.RunSQL(LOCKDOWN_SQL, migrations.RunSQL.noop),
    ]
