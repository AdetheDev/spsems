"""Enable Supabase Row Level Security (zero policies) and revoke public API role grants on Phase 4 ERP tables."""

from django.db import migrations

PHASE4_TABLES = (
    "erp_sla_policies",
    "erp_assets_licenses",
    "erp_client_portal_links",
)

LOCKDOWN_SQL = "\n".join(
    f"alter table public.{t} enable row level security;\n"
    f"revoke all on table public.{t} from anon, authenticated;"
    for t in PHASE4_TABLES
)


class Migration(migrations.Migration):
    dependencies = [
        ("erp", "0007_phase4_sla_assets_portal"),
    ]

    operations = [
        migrations.RunSQL(LOCKDOWN_SQL, migrations.RunSQL.noop),
    ]
