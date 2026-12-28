"""Enable Supabase Row Level Security (zero policies) and revoke public API role grants on Phase 2 ERP tables."""

from django.db import migrations

PHASE2_TABLES = (
    "erp_time_entries",
    "erp_allocations",
    "erp_leave_requests",
)

LOCKDOWN_SQL = "\n".join(
    f"alter table public.{t} enable row level security;\n"
    f"revoke all on table public.{t} from anon, authenticated;"
    for t in PHASE2_TABLES
)


class Migration(migrations.Migration):
    dependencies = [
        ("erp", "0003_phase2_time_capacity_leave"),
    ]

    operations = [
        migrations.RunSQL(LOCKDOWN_SQL, migrations.RunSQL.noop),
    ]
