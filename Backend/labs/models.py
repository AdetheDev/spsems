"""Legend Labs console: the team that builds SPSEMS and its other projects."""

from django.db import models
from django.db.models.functions import Length, Lower, Now
from django.db.models.lookups import LessThanOrEqual

from core.models import AuthUser

SLUG = r"^[a-z0-9][a-z0-9-]{0,62}$"


class LabsMember(models.Model):
    class Role(models.TextChoices):
        OWNER = "owner"
        ADMIN = "admin"
        FINANCE = "finance"
        DEVELOPER = "developer"

    class Alerts(models.TextChoices):
        """Which alerts this person is emailed about (for projects they're on, or all for owners/admins)."""

        NONE = "none"
        PRODUCTION = "production"
        ALL = "all"

    user = models.OneToOneField(AuthUser, primary_key=True, on_delete=models.DB_CASCADE, related_name="+")
    name = models.CharField(max_length=120)
    role = models.TextField(choices=Role.choices)
    created_at = models.DateTimeField(db_default=Now())
    last_active_at = models.DateTimeField(null=True)
    alerts = models.TextField(choices=Alerts.choices, db_default="production")
    # When they picked their teams. Null: ask them when they next open Labs (labs/teams.py).
    teams_chosen_at = models.DateTimeField(null=True)
    # Self-onboarded teammates must finish authenticator enrollment before reaching the workspace.
    mfa_required = models.BooleanField(db_default=False)

    class Meta:
        db_table = "labs_members"
        constraints = [
            models.CheckConstraint(
                condition=models.Q(role__in=["owner", "admin", "finance", "developer"]),
                name="labs_members_role_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(alerts__in=["none", "production", "all"]), name="labs_members_alerts_valid"
            ),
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
    # ERP Phase 1 links: owning client organization and target launch date.
    client = models.ForeignKey("erp.Client", null=True, on_delete=models.DB_SET_NULL, related_name="projects")
    target_launch_date = models.DateField(null=True)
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


class Team(models.Model):
    """A team on one project. Owners and admins add them; not every project needs the same ones."""

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    project = models.ForeignKey(Project, on_delete=models.DB_CASCADE, related_name="+")
    name = models.TextField()
    created_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "labs_teams"
        constraints = [
            models.UniqueConstraint("project", Lower("name"), name="labs_teams_name_unique"),
            models.CheckConstraint(
                condition=LessThanOrEqual(Length("name"), 60), name="labs_teams_name_length"
            ),
        ]


class TeamMember(models.Model):
    """Someone on a team. People can be on several, and lead some of them without leading others."""

    team = models.ForeignKey(Team, on_delete=models.DB_CASCADE, related_name="+")
    member = models.ForeignKey(LabsMember, on_delete=models.DB_CASCADE, db_column="user_id", related_name="+")
    is_lead = models.BooleanField(db_default=False)

    class Meta:
        db_table = "labs_team_members"
        constraints = [models.UniqueConstraint(fields=["team", "member"], name="labs_team_members_unique")]


class Environment(models.Model):
    class Kind(models.TextChoices):
        STAGING = "staging"
        PRODUCTION = "production"

    id = models.TextField(primary_key=True)
    project = models.ForeignKey(Project, on_delete=models.DB_CASCADE, related_name="environments")
    name = models.TextField()
    kind = models.TextField(choices=Kind.choices)
    # Whether the last deploy worked.
    healthy = models.BooleanField(db_default=True)
    # The address the uptime check visits (labs/uptime.py). Null: not checked.
    url = models.TextField(null=True)
    # Null until the first check after the address is set. False only after two failed checks.
    site_up = models.BooleanField(null=True)
    checked_at = models.DateTimeField(null=True)
    down_since = models.DateTimeField(null=True)
    fail_streak = models.IntegerField(db_default=0)

    class Meta:
        db_table = "labs_environments"
        constraints = [
            models.CheckConstraint(
                condition=models.Q(url__isnull=True) | models.Q(url__startswith="https://"),
                name="labs_environments_url_https",
            ),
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


class UptimeCheck(models.Model):
    """One visit to an environment's address. Kept for 30 days."""

    environment = models.ForeignKey(Environment, on_delete=models.DB_CASCADE, related_name="+")
    at = models.DateTimeField(db_default=Now())
    up = models.BooleanField()
    status_code = models.IntegerField(null=True)
    ms = models.IntegerField(null=True)
    error = models.TextField(null=True)

    class Meta:
        db_table = "labs_uptime_checks"
        indexes = [models.Index(fields=["environment", "-at"], name="labs_uptime_env_at_idx")]


class SiteTracking(models.Model):
    """
    Turns on page-view and error tracking for a project. `key` goes in the snippet the team adds
    to their site, so it is public: it only lets someone add hits to this project, nothing more.
    """

    project = models.OneToOneField(Project, primary_key=True, on_delete=models.DB_CASCADE, related_name="+")
    key = models.TextField(unique=True)
    created_at = models.DateTimeField(db_default=Now())
    last_hit_at = models.DateTimeField(null=True)

    class Meta:
        db_table = "labs_site_tracking"


class PageView(models.Model):
    """One page view on a tracked site. Kept for 90 days. No cookies and no IP address are kept:
    `visitor` is a hash that changes every day, so it only counts distinct visitors per day."""

    project = models.ForeignKey(Project, on_delete=models.DB_CASCADE, related_name="+")
    environment = models.ForeignKey(Environment, null=True, on_delete=models.DB_SET_NULL, related_name="+")
    at = models.DateTimeField(db_default=Now())
    path = models.TextField()
    referrer = models.TextField(null=True)
    visitor = models.TextField()
    mobile = models.BooleanField(db_default=False)

    class Meta:
        db_table = "labs_page_views"
        indexes = [models.Index(fields=["project", "-at"], name="labs_page_views_at_idx")]


class SiteError(models.Model):
    """A JavaScript error in a visitor's browser on a tracked site. Kept for 30 days."""

    project = models.ForeignKey(Project, on_delete=models.DB_CASCADE, related_name="+")
    environment = models.ForeignKey(Environment, null=True, on_delete=models.DB_SET_NULL, related_name="+")
    at = models.DateTimeField(db_default=Now())
    message = models.TextField()
    source = models.TextField(null=True)
    path = models.TextField(null=True)

    class Meta:
        db_table = "labs_site_errors"
        indexes = [models.Index(fields=["project", "-at"], name="labs_site_errors_at_idx")]


class Alert(models.Model):
    """Something the team should know about: shown in Labs and emailed to whoever asked for it."""

    class Kind(models.TextChoices):
        DEPLOY_FAILED = "deploy_failed"
        SITE_DOWN = "site_down"
        SITE_UP = "site_up"

    at = models.DateTimeField(db_default=Now())
    project = models.ForeignKey(Project, on_delete=models.DB_CASCADE, related_name="+")
    environment = models.ForeignKey(Environment, null=True, on_delete=models.DB_SET_NULL, related_name="+")
    kind = models.TextField(choices=Kind.choices)
    title = models.TextField()
    detail = models.TextField(db_default="")
    emailed = models.IntegerField(db_default=0)

    class Meta:
        db_table = "labs_alerts"
        indexes = [models.Index(fields=["-at"], name="labs_alerts_at_idx")]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(kind__in=["deploy_failed", "site_down", "site_up"]),
                name="labs_alerts_kind_valid",
            )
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
                condition=models.Q(requested_role__in=["admin", "finance", "developer"]),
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
    # When the last weekly access summary went out, so it goes once a week.
    weekly_summary_sent_at = models.DateTimeField(null=True)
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
