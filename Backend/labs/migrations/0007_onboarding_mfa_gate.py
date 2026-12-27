"""Add `mfa_required` flag to `labs_members` so self-onboarded accounts cannot bypass 2FA."""

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("labs", "0006_teams")]

    operations = [
        migrations.AddField(
            model_name="labsmember",
            name="mfa_required",
            field=models.BooleanField(db_default=False),
        ),
    ]
