"""Rate-limit counters, closed to the public API roles like every other table."""

from django.db import migrations, models

LOCKDOWN = """
alter table public.rate_limits enable row level security;
revoke all on table public.rate_limits from anon, authenticated;
"""


class Migration(migrations.Migration):
    dependencies = [("core", "0004_lockdown_new_tables")]

    operations = [
        migrations.CreateModel(
            name="RateLimit",
            fields=[
                ("key_hash", models.TextField(primary_key=True, serialize=False)),
                ("count", models.IntegerField()),
                ("expires_at", models.DateTimeField(db_index=True)),
            ],
            options={"db_table": "rate_limits"},
        ),
        migrations.RunSQL(LOCKDOWN, migrations.RunSQL.noop),
    ]
