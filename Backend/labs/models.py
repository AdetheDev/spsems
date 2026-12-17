"""Legend Labs console: the team that builds SPSEMS and its other projects."""

from django.db import models
from django.db.models.functions import Now

from core.models import AuthUser

SLUG = r"^[a-z0-9][a-z0-9-]{0,62}$"


class LabsMember(models.Model):
    class Role(models.TextChoices):
        OWNER = "owner"
        ADMIN = "admin"
        DEVELOPER = "developer"

    user = models.OneToOneField(AuthUser, primary_key=True, on_delete=models.DB_CASCADE, related_name="+")
    name = models.CharField(max_length=120)
    role = models.TextField(choices=Role.choices)
    created_at = models.DateTimeField(db_default=Now())
    last_active_at = models.DateTimeField(null=True)

    class Meta:
        db_table = "labs_members"
        constraints = [
            models.CheckConstraint(
                condition=models.Q(role__in=["owner", "admin", "developer"]), name="labs_members_role_valid"
            )
        ]


class Project(models.Model):
    class Stage(models.TextChoices):
        """How far along it is, in order. The labels are in Frontend/labs/lib/types.ts."""

        PLANNING = "planning"
        DESIGN_SYSTEM = "design_system"
        DESIGN = "design"
        DEVELOPMENT = "development"
        TESTING = "testing"
        LIVE = "live"

    id = models.TextField(primary_key=True)
    name = models.TextField()
    description = models.TextField(db_default="")
    summary = models.TextField(db_default="")
    repo_url = models.TextField(null=True)
    # Where the project's own admin console runs, if it has one.
    console_url = models.TextField(null=True)
    stack = models.JSONField(db_default=models.Value([], models.JSONField()))
    # [{"name": "Web app", "tech": "Next.js"}, ...]
    parts = models.JSONField(db_default=models.Value([], models.JSONField()))
    # Null for projects added before stages existed, until someone picks one.
    stage = models.TextField(choices=Stage.choices, null=True)
    created_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "labs_projects"
        constraints = [
            models.CheckConstraint(condition=models.Q(id__regex=SLUG), name="labs_projects_id_slug"),
            models.CheckConstraint(
                condition=models.Q(repo_url__isnull=True) | models.Q(repo_url__startswith="https://"),
                name="labs_projects_repo_https",
            ),
            models.CheckConstraint(
                condition=models.Q(console_url__isnull=True) | models.Q(console_url__startswith="https://"),
                name="labs_projects_console_https",
            ),
            models.CheckConstraint(
                condition=models.Q(stage__isnull=True)
                | models.Q(
                    stage__in=["planning", "design_system", "design", "development", "testing", "live"]
                ),
                name="labs_projects_stage_valid",
            ),
        ]


class ProjectMember(models.Model):
    project = models.ForeignKey(Project, on_delete=models.DB_CASCADE, related_name="+")
    member = models.ForeignKey(LabsMember, on_delete=models.DB_CASCADE, db_column="user_id", related_name="+")

    class Meta:
        db_table = "labs_project_members"
        constraints = [
            models.UniqueConstraint(fields=["project", "member"], name="labs_project_members_unique")
        ]


class Environment(models.Model):
    class Kind(models.TextChoices):
        STAGING = "staging"
        PRODUCTION = "production"

    id = models.TextField(primary_key=True)
    project = models.ForeignKey(Project, on_delete=models.DB_CASCADE, related_name="environments")
    name = models.TextField()
    kind = models.TextField(choices=Kind.choices)
    healthy = models.BooleanField(db_default=True)

    class Meta:
        db_table = "labs_environments"
        constraints = [
            models.CheckConstraint(condition=models.Q(id__regex=SLUG), name="labs_environments_id_slug"),
            models.CheckConstraint(
                condition=models.Q(kind__in=["staging", "production"]), name="labs_env_kind_valid"
            ),
        ]


class Deploy(models.Model):
    class Result(models.TextChoices):
        SUCCEEDED = "succeeded"
        FAILED = "failed"

    class Source(models.TextChoices):
        MANUAL = "manual"
        VERCEL = "vercel"
        GITHUB = "github"

    environment = models.ForeignKey(Environment, on_delete=models.DB_CASCADE, related_name="deploys")
    by = models.ForeignKey(AuthUser, null=True, on_delete=models.DB_SET_NULL, related_name="+")
    by_name = models.TextField()
    result = models.TextField(choices=Result.choices)
    at = models.DateTimeField(db_default=Now())
    # Who reported it: a person on the Environments page, or a connected hosting platform.
    source = models.TextField(choices=Source.choices, db_default="manual")
    # The platform's own id for the deploy, so a repeated report isn't recorded twice.
    external_id = models.TextField(null=True)
    # Where to see it on the platform.
    link = models.TextField(null=True)
    # The end of the build log, for failed deploys.
    log = models.TextField(null=True)

    class Meta:
        db_table = "labs_deploys"
        indexes = [models.Index(fields=["-at"], name="labs_deploys_at_idx")]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(source__in=["manual", "vercel", "github"]),
                name="labs_deploys_source_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(link__isnull=True) | models.Q(link__startswith="https://"),
                name="labs_deploys_link_https",
            ),
            models.UniqueConstraint(
                fields=["source", "external_id"],
                condition=models.Q(external_id__isnull=False),
                name="labs_deploys_external_unique",
            ),
        ]


class HostingConnection(models.Model):
    """A hosting platform that reports a project's deploys to Labs by itself."""

    class Provider(models.TextChoices):
        VERCEL = "vercel"
        GITHUB = "github"

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    project = models.ForeignKey(Project, on_delete=models.DB_CASCADE, related_name="+")
    provider = models.TextField(choices=Provider.choices)
    # Both encrypted (core/secrets.py). The secret proves a report came from the platform; the
    # access key (Vercel only, optional) lets Labs fetch a failed build's log.
    secret = models.BinaryField(null=True)
    access_key = models.BinaryField(null=True)
    created_at = models.DateTimeField(db_default=Now())
    created_by_name = models.TextField()
    last_report_at = models.DateTimeField(null=True)

    class Meta:
        db_table = "labs_hosting_connections"
        constraints = [
            models.CheckConstraint(
                condition=models.Q(provider__in=["vercel", "github"]), name="labs_hosting_provider_valid"
            ),
            models.UniqueConstraint(fields=["project", "provider"], name="labs_hosting_one_per_provider"),
        ]


class AccessRequest(models.Model):
    class Status(models.TextChoices):
        WAITING = "waiting"
        APPROVED = "approved"
        DECLINED = "declined"

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    user = models.ForeignKey(AuthUser, on_delete=models.DB_CASCADE, related_name="+")
    name = models.TextField()
    email = models.TextField()
    requested_role = models.TextField(choices=LabsMember.Role.choices)
    status = models.TextField(choices=Status.choices, db_default="waiting")
    created_at = models.DateTimeField(db_default=Now())
    decided_at = models.DateTimeField(null=True)
    decided_by = models.ForeignKey(AuthUser, null=True, on_delete=models.DB_SET_NULL, related_name="+")

    class Meta:
        db_table = "labs_access_requests"
        constraints = [
            models.CheckConstraint(
                condition=models.Q(requested_role__in=["admin", "developer"]),
                name="labs_request_role_not_owner",
            ),
            # One open request per person.
            models.UniqueConstraint(
                fields=["user"], condition=models.Q(status="waiting"), name="labs_access_requests_one_waiting"
            ),
        ]


class Settings(models.Model):
    """Exactly one row (id is always true)."""

    id = models.BooleanField(primary_key=True, db_default=True)
    require_two_step_for_production = models.BooleanField(db_default=True)
    sign_out_after_idle = models.BooleanField(db_default=True)
    weekly_access_summary = models.BooleanField(db_default=False)
    workspace_name = models.CharField(max_length=80, db_default="LEGEND LABS")
    allowed_email_domain = models.TextField(db_default="example.com")
    updated_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "labs_settings"
        constraints = [
            models.CheckConstraint(condition=models.Q(id=True), name="labs_settings_single_row"),
            models.CheckConstraint(
                condition=models.Q(allowed_email_domain__regex=r"^[a-z0-9-]+(\.[a-z0-9-]+)+$"),
                name="labs_settings_domain_valid",
            ),
        ]

    @classmethod
    def load(cls) -> "Settings":
        return cls.objects.get(id=True)


class LabsAuditEntry(models.Model):
    """Append-only: a database trigger refuses updates and deletes."""

    at = models.DateTimeField(db_default=Now())
    actor = models.ForeignKey(AuthUser, null=True, on_delete=models.DB_SET_NULL, related_name="+")
    actor_name = models.TextField()
    action = models.TextField()

    class Meta:
        db_table = "labs_audit_log"
        indexes = [models.Index(fields=["-at"], name="labs_audit_log_at_idx")]
