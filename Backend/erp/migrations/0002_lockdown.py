"""Enable Supabase Row Level Security (zero policies) and revoke public API role grants on all ERP tables."""

from django.db import migrations

ERP_TABLES = (
    "erp_clients",
    "erp_client_contacts",
    "erp_deals",
    "erp_contracts",
    "erp_milestones",
    "erp_change_requests",
)

LOCKDOWN_SQL = "\n".join(
    f"alter table public.{t} enable row level security;\n"
    f"revoke all on table public.{t} from anon, authenticated;"
    for t in ERP_TABLES
)


class Migration(migrations.Migration):
    dependencies = [
        ("erp", "0001_initial"),
    ]

    operations = [
        migrations.RunSQL(LOCKDOWN_SQL, migrations.RunSQL.noop),
    ]
