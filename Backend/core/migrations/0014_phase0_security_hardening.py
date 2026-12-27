"""Add sliding expiration (`expires_at`) to `device_notification_tokens` for Phase 0 hardening."""

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("core", "0013_device_notifications")]

    operations = [
        migrations.AddField(
            model_name="devicenotificationtoken",
            name="expires_at",
            field=models.DateTimeField(db_index=True, null=True),
        ),
        migrations.RunSQL(
            sql="UPDATE device_notification_tokens SET expires_at = COALESCE(last_seen_at, created_at, now()) + interval '30 days' WHERE expires_at IS NULL;",
            reverse_sql=migrations.RunSQL.noop,
        ),
    ]
