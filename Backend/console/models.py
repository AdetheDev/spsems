"""SPSEMS console: the SPSEMS team that runs the platform for universities."""

from django.db import models
from django.db.models.functions import Now

from core.models import AuthUser


class ConsoleMember(models.Model):
    class Role(models.TextChoices):
        TEAM_LEAD = "team_lead"
        SUPPORT = "support"

    user = models.OneToOneField(AuthUser, primary_key=True, on_delete=models.DB_CASCADE, related_name="+")
    name = models.CharField(max_length=120)
    role = models.TextField(choices=Role.choices)
    created_at = models.DateTimeField(db_default=Now())
    last_active_at = models.DateTimeField(null=True)

    class Meta:
        db_table = "console_members"
        constraints = [
            models.CheckConstraint(
                condition=models.Q(role__in=["team_lead", "support"]), name="console_members_role_valid"
            )
        ]


class Institution(models.Model):
    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    name = models.CharField(max_length=200)
    short_name = models.CharField(max_length=30)
    created_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "institutions"
        constraints = [
            models.UniqueConstraint(
                models.functions.Lower("short_name"), name="institutions_short_name_unique"
            ),
        ]


class SupportRequest(models.Model):
    class Status(models.TextChoices):
        NEW = "new"
        OPEN = "open"
        SOLVED = "solved"

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    institution = models.ForeignKey(Institution, on_delete=models.DO_NOTHING, related_name="support_requests")
    subject = models.CharField(max_length=200)
    status = models.TextField(choices=Status.choices, db_default="new")
    assigned_to = models.ForeignKey(
        ConsoleMember, null=True, on_delete=models.DB_SET_NULL, db_column="assigned_to", related_name="+"
    )
    opened_at = models.DateTimeField(db_default=Now())
    solved_at = models.DateTimeField(null=True)

    class Meta:
        db_table = "support_requests"
        indexes = [models.Index(fields=["status", "-opened_at"], name="support_requests_status_idx")]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(status__in=["new", "open", "solved"]), name="support_status_valid"
            )
        ]


class SupportMessage(models.Model):
    request = models.ForeignKey(SupportRequest, on_delete=models.DB_CASCADE, related_name="messages")
    # Set when a console member wrote it; null for messages from a project office.
    author = models.ForeignKey(ConsoleMember, null=True, on_delete=models.DB_SET_NULL, related_name="+")
    author_name = models.CharField(max_length=200)
    body = models.TextField()
    sent_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "support_messages"
        indexes = [models.Index(fields=["request", "sent_at"], name="support_messages_request_idx")]


class ConsoleAuditEntry(models.Model):
    """Append-only: a database trigger refuses updates and deletes."""

    at = models.DateTimeField(db_default=Now())
    actor = models.ForeignKey(AuthUser, null=True, on_delete=models.DB_SET_NULL, related_name="+")
    actor_name = models.TextField()
    action = models.TextField()
    subject = models.TextField(null=True)
    institution = models.ForeignKey(Institution, null=True, on_delete=models.DB_SET_NULL, related_name="+")

    class Meta:
        db_table = "console_audit_log"
        indexes = [models.Index(fields=["-at"], name="console_audit_log_at_idx")]


class SetupCode(models.Model):
    """
    A one-time code a university's project office uses to set up SPSEMS for their institution.
    Shown once when issued; only a keyed hash is stored. Redeemed by the university-facing app.
    """

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    institution = models.ForeignKey(Institution, on_delete=models.DB_CASCADE, related_name="setup_codes")
    code_hash = models.TextField(unique=True)
    # The last four characters, so people can tell codes apart without the code itself.
    last_four = models.CharField(max_length=4)
    created_by = models.ForeignKey(AuthUser, null=True, on_delete=models.DB_SET_NULL, related_name="+")
    created_by_name = models.TextField()
    created_at = models.DateTimeField(db_default=Now())
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True)
    revoked_at = models.DateTimeField(null=True)

    class Meta:
        db_table = "console_setup_codes"
        indexes = [models.Index(fields=["-created_at"], name="setup_codes_created_idx")]


class ConsoleAccessRequest(models.Model):
    """Someone signed in without console access asking the team lead for it."""

    class Status(models.TextChoices):
        WAITING = "waiting"
        APPROVED = "approved"
        DECLINED = "declined"

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    user = models.ForeignKey(AuthUser, on_delete=models.DB_CASCADE, related_name="+")
    name = models.TextField()
    email = models.TextField()
    status = models.TextField(choices=Status.choices, db_default="waiting")
    created_at = models.DateTimeField(db_default=Now())
    decided_at = models.DateTimeField(null=True)
    decided_by = models.ForeignKey(AuthUser, null=True, on_delete=models.DB_SET_NULL, related_name="+")

    class Meta:
        db_table = "console_access_requests"
        constraints = [
            models.UniqueConstraint(
                fields=["user"],
                condition=models.Q(status="waiting"),
                name="console_access_requests_one_waiting",
            ),
        ]
