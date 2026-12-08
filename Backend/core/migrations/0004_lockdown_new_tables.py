"""Row level security with no policies, and no grants to the public API roles, for new tables."""

from django.db import migrations

TABLES = ["auth_handoffs", "console_setup_codes", "console_access_requests"]

FORWARD = "\n".join(
    f"alter table public.{t} enable row level security;\nrevoke all on table public.{t} from anon, authenticated;"
    for t in TABLES
)


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0003_appsession_mfa_verified_handoff"),
        ("console", "0002_consoleaccessrequest_setupcode_and_more"),
    ]

    operations = [migrations.RunSQL(FORWARD, migrations.RunSQL.noop)]
