"""Profiles: username, bio and photo, closed to the public API roles like every other table."""

import django.db.models.deletion
import django.db.models.functions.datetime
import django.db.models.functions.text
import django.db.models.lookups
from django.db import migrations, models

LOCKDOWN = """
alter table public.profiles enable row level security;
revoke all on table public.profiles from anon, authenticated;
"""


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0005_rate_limits"),
    ]

    operations = [
        migrations.CreateModel(
            name="Profile",
            fields=[
                (
                    "user",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.DB_CASCADE,
                        primary_key=True,
                        related_name="+",
                        serialize=False,
                        to="core.authuser",
                    ),
                ),
                ("username", models.TextField(null=True, unique=True)),
                ("bio", models.TextField(db_default="")),
                ("avatar", models.BinaryField(null=True)),
                ("avatar_type", models.TextField(null=True)),
                ("avatar_version", models.IntegerField(db_default=0)),
                ("updated_at", models.DateTimeField(db_default=django.db.models.functions.datetime.Now())),
            ],
            options={
                "db_table": "profiles",
                "constraints": [
                    models.CheckConstraint(
                        condition=models.Q(
                            ("username__isnull", True),
                            ("username__regex", "^[a-z0-9_]{3,30}$"),
                            _connector="OR",
                        ),
                        name="profiles_username_valid",
                    ),
                    models.CheckConstraint(
                        condition=django.db.models.lookups.LessThanOrEqual(
                            django.db.models.functions.text.Length("bio"), 300
                        ),
                        name="profiles_bio_length",
                    ),
                    models.CheckConstraint(
                        condition=models.Q(
                            ("avatar__isnull", True),
                            ("avatar_type__in", ["image/webp", "image/png", "image/jpeg"]),
                            _connector="OR",
                        ),
                        name="profiles_avatar_type_valid",
                    ),
                ],
            },
        ),
        migrations.RunSQL(LOCKDOWN, migrations.RunSQL.noop),
    ]
