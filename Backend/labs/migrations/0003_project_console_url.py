from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("labs", "0002_project_stage"),
    ]

    operations = [
        migrations.AddField(
            model_name="project",
            name="console_url",
            field=models.TextField(null=True),
        ),
        migrations.AddConstraint(
            model_name="project",
            constraint=models.CheckConstraint(
                condition=models.Q(
                    ("console_url__isnull", True), ("console_url__startswith", "https://"), _connector="OR"
                ),
                name="labs_projects_console_https",
            ),
        ),
    ]
