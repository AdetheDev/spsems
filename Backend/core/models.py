"""Shared tables, plus read-only views of the Supabase Auth tables the backend needs."""

from django.db import models
from django.db.models.functions import Length, Now
from django.db.models.lookups import LessThanOrEqual


class AuthUser(models.Model):
    """Supabase's auth.users. Owned by Supabase: never migrated or written by Django."""

    id = models.UUIDField(primary_key=True)
    email = models.TextField()
    raw_user_meta_data = models.JSONField(default=dict)

    class Meta:
        managed = False
        db_table = 'auth"."users'


class MfaFactor(models.Model):
    """Supabase's auth.mfa_factors: authenticator apps people have set up."""

    id = models.UUIDField(primary_key=True)
    user = models.ForeignKey(AuthUser, on_delete=models.DO_NOTHING, db_constraint=False, related_name="+")
    factor_type = models.TextField()
    status = models.TextField()

    class Meta:
        managed = False
        db_table = 'auth"."mfa_factors'


class AppSession(models.Model):
    """
    One row per signed-in Supabase session, per app. Lets the backend end a session at once
    (sign-out, idle timeout) instead of waiting for its access token to expire.
    """

    class App(models.TextChoices):
        CONSOLE = "console"
        LABS = "labs"

    session_id = models.UUIDField(primary_key=True)
    user = models.ForeignKey(AuthUser, on_delete=models.DB_CASCADE, related_name="+")
    app = models.TextField(choices=App.choices)
    needs_mfa = models.BooleanField()
    # Second step proven in the other app and carried over by a handoff (the token stays aal1).
    mfa_verified = models.BooleanField(db_default=False)
    created_at = models.DateTimeField(db_default=Now())
    last_seen_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "app_sessions"
        constraints = [
            models.CheckConstraint(
                condition=models.Q(app__in=["console", "labs"]), name="app_sessions_app_valid"
            )
        ]


class RecoveryCode(models.Model):
    """Single-use two-step recovery codes. Only an HMAC of each code is stored."""

    user = models.ForeignKey(AuthUser, on_delete=models.DB_CASCADE, related_name="+")
    code_hash = models.TextField(unique=True)
    used_at = models.DateTimeField(null=True)
    created_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "mfa_recovery_codes"


class Handoff(models.Model):
    """
    A one-time code that moves a signed-in person from one app to the other without signing in
    again. Only a hash is stored; it lasts a minute and works once.
    """

    code_hash = models.TextField(primary_key=True)
    user = models.ForeignKey(AuthUser, on_delete=models.DB_CASCADE, related_name="+")
    to_app = models.TextField(choices=AppSession.App.choices)
    # The second step was done in the app the person came from.
    mfa_verified = models.BooleanField()
    created_at = models.DateTimeField(db_default=Now())
    used_at = models.DateTimeField(null=True)

    class Meta:
        db_table = "auth_handoffs"


class RateLimit(models.Model):
    """Attempts counted in one rate-limit window (core/ratelimit.py). Expired rows are deleted."""

    key_hash = models.TextField(primary_key=True)
    count = models.IntegerField()
    expires_at = models.DateTimeField(db_index=True)

    class Meta:
        db_table = "rate_limits"


class Profile(models.Model):
    """What people say about themselves, shared by both apps. Sign-in stays by email."""

    user = models.OneToOneField(AuthUser, primary_key=True, on_delete=models.DB_CASCADE, related_name="+")
    # Lowercase letters, numbers and underscores; unique across both apps.
    username = models.TextField(null=True, unique=True)
    bio = models.TextField(db_default="")
    # A small square photo (the browser shrinks it first), served by core/profile.py.
    avatar = models.BinaryField(null=True)
    avatar_type = models.TextField(null=True)
    avatar_version = models.IntegerField(db_default=0)
    updated_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "profiles"
        constraints = [
            models.CheckConstraint(
                condition=models.Q(username__isnull=True) | models.Q(username__regex=r"^[a-z0-9_]{3,30}$"),
                name="profiles_username_valid",
            ),
            models.CheckConstraint(condition=LessThanOrEqual(Length("bio"), 300), name="profiles_bio_length"),
            models.CheckConstraint(
                condition=models.Q(avatar__isnull=True)
                | models.Q(avatar_type__in=["image/webp", "image/png", "image/jpeg"]),
                name="profiles_avatar_type_valid",
            ),
        ]


class Task(models.Model):
    """
    A row on a team's task sheet (Labs or the console): who did what, and when. Everyone adds
    their own; Labs owners and admins and console team leads can add and change anyone's.
    """

    class Status(models.TextChoices):
        NOT_STARTED = "not_started"
        IN_PROGRESS = "in_progress"
        DONE = "done"

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    app = models.TextField()
    assignee = models.ForeignKey(AuthUser, null=True, on_delete=models.DB_SET_NULL, related_name="+")
    # Kept so the sheet still reads right after someone leaves.
    assignee_name = models.TextField()
    title = models.TextField()
    description = models.TextField(db_default="")
    start_date = models.DateField()
    finish_date = models.DateField(null=True)
    status = models.TextField(choices=Status.choices, db_default="not_started")
    # Tasks people add for themselves wait for a lead; tasks a lead adds or assigns don't.
    approval = models.TextField(db_default="approved")
    decided_by_name = models.TextField(null=True)
    decided_at = models.DateTimeField(null=True)
    created_by = models.ForeignKey(AuthUser, null=True, on_delete=models.DB_SET_NULL, related_name="+")
    created_at = models.DateTimeField(db_default=Now())
    updated_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "team_tasks"
        indexes = [models.Index(fields=["app", "-start_date"], name="team_tasks_app_start_idx")]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(app__in=["labs", "console"]), name="team_tasks_app_valid"
            ),
            models.CheckConstraint(
                condition=models.Q(status__in=["not_started", "in_progress", "done"]),
                name="team_tasks_status_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(approval__in=["pending", "approved", "declined"]),
                name="team_tasks_approval_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(finish_date__isnull=True)
                | models.Q(finish_date__gte=models.F("start_date")),
                name="team_tasks_finish_after_start",
            ),
            models.CheckConstraint(
                condition=LessThanOrEqual(Length("title"), 200), name="team_tasks_title_length"
            ),
            models.CheckConstraint(
                condition=LessThanOrEqual(Length("description"), 2000), name="team_tasks_description_length"
            ),
        ]


class TeamPlacement(models.Model):
    """
    Who a team member reports to, in one app. A lead assigns and approves tasks for the people
    placed under them; someone with no lead (or whose lead has left or stepped down) can be
    handled by any lead.
    """

    app = models.TextField()
    member = models.ForeignKey(AuthUser, on_delete=models.DB_CASCADE, related_name="+")
    lead = models.ForeignKey(AuthUser, on_delete=models.DB_CASCADE, related_name="+")
    updated_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "team_placements"
        constraints = [
            models.UniqueConstraint(fields=["app", "member"], name="team_placements_one_lead"),
            models.CheckConstraint(
                condition=models.Q(app__in=["labs", "console"]), name="team_placements_app_valid"
            ),
            models.CheckConstraint(
                condition=~models.Q(member=models.F("lead")), name="team_placements_not_self"
            ),
        ]
