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


APP_SLUG_RE = r"^[a-z0-9][a-z0-9_-]{0,40}$"


class Task(models.Model):
    """
    A row on a team's task sheet (Labs, SPSEMS Console, or any future console): who did what,
    priority, deadlines, approval note, optional linked entity, and status.
    """

    class Status(models.TextChoices):
        NOT_STARTED = "not_started"
        IN_PROGRESS = "in_progress"
        DONE = "done"

    class Priority(models.TextChoices):
        LOW = "low"
        NORMAL = "normal"
        HIGH = "high"
        URGENT = "urgent"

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
    priority = models.TextField(choices=Priority.choices, db_default="normal")
    # Tasks people add for themselves wait for a lead; tasks a lead adds or assigns don't.
    approval = models.TextField(db_default="approved")
    decided_by_name = models.TextField(null=True)
    decided_at = models.DateTimeField(null=True)
    decision_note = models.TextField(null=True)
    # Optional cross-links: Labs project_id, or any console entity (support ticket, institution, etc.).
    project_id = models.TextField(null=True)
    ref_kind = models.TextField(null=True)
    ref_id = models.TextField(null=True)
    ref_label = models.TextField(null=True)
    created_by = models.ForeignKey(AuthUser, null=True, on_delete=models.DB_SET_NULL, related_name="+")
    created_at = models.DateTimeField(db_default=Now())
    updated_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "team_tasks"
        indexes = [
            models.Index(fields=["app", "-start_date"], name="team_tasks_app_start_idx"),
            models.Index(fields=["app", "project_id"], name="team_tasks_app_project_idx"),
        ]
        constraints = [
            models.CheckConstraint(condition=models.Q(app__regex=APP_SLUG_RE), name="team_tasks_app_valid"),
            models.CheckConstraint(
                condition=models.Q(status__in=["not_started", "in_progress", "done"]),
                name="team_tasks_status_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(priority__in=["low", "normal", "high", "urgent"]),
                name="team_tasks_priority_valid",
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
            models.CheckConstraint(
                condition=models.Q(decision_note__isnull=True)
                | LessThanOrEqual(Length("decision_note"), 400),
                name="team_tasks_decision_note_len",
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
                condition=models.Q(app__regex=APP_SLUG_RE), name="team_placements_app_valid"
            ),
            models.CheckConstraint(
                condition=~models.Q(member=models.F("lead")), name="team_placements_not_self"
            ),
        ]


class MessageChannel(models.Model):
    """
    Shared messaging channel across all current and future consoles (`labs`, `console`, etc.):
    - `support`: support messaging pipeline notifying all related parties in the console
    - `team`: intra-team communication channel
    - `cross_team`: cross-team collaboration channel across teams
    - `direct`: 1:1 direct message between any two teammates
    """

    class Pipeline(models.TextChoices):
        SUPPORT = "support"
        TEAM = "team"
        CROSS_TEAM = "cross_team"
        DIRECT = "direct"

    class Status(models.TextChoices):
        OPEN = "open"
        RESOLVED = "resolved"

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    app = models.TextField()
    pipeline = models.TextField(choices=Pipeline.choices)
    title = models.TextField()
    team_id = models.TextField(null=True)
    status = models.TextField(choices=Status.choices, db_default="open")
    created_by = models.ForeignKey(AuthUser, null=True, on_delete=models.DB_SET_NULL, related_name="+")
    created_by_name = models.TextField()
    created_at = models.DateTimeField(db_default=Now())
    last_message_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "message_channels"
        indexes = [
            models.Index(fields=["app", "pipeline", "-last_message_at"], name="msg_channels_app_pipe_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(app__regex=APP_SLUG_RE), name="message_channels_app_valid"
            ),
            models.CheckConstraint(
                condition=models.Q(pipeline__in=["support", "team", "cross_team", "direct"]),
                name="message_channels_pipeline_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(status__in=["open", "resolved"]),
                name="message_channels_status_valid",
            ),
            models.CheckConstraint(
                condition=LessThanOrEqual(Length("title"), 160), name="message_channels_title_len"
            ),
        ]


class MessageParticipant(models.Model):
    """Members enrolled in a channel; tracks read watermark per user."""

    channel = models.ForeignKey(MessageChannel, on_delete=models.DB_CASCADE, related_name="participants")
    user = models.ForeignKey(AuthUser, on_delete=models.DB_CASCADE, related_name="+")
    user_name = models.TextField()
    joined_at = models.DateTimeField(db_default=Now())
    last_read_at = models.DateTimeField(null=True)

    class Meta:
        db_table = "message_participants"
        constraints = [
            models.UniqueConstraint(fields=["channel", "user"], name="message_participants_unique"),
        ]


class ChannelMessage(models.Model):
    """One message inside a support, team, cross-team, or direct channel."""

    channel = models.ForeignKey(MessageChannel, on_delete=models.DB_CASCADE, related_name="messages")
    sender = models.ForeignKey(AuthUser, null=True, on_delete=models.DB_SET_NULL, related_name="+")
    sender_name = models.TextField()
    sender_team = models.TextField(null=True)
    body = models.TextField()
    sent_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "channel_messages"
        indexes = [
            models.Index(fields=["channel", "sent_at"], name="channel_messages_chan_sent_idx"),
            models.Index(fields=["-sent_at"], name="channel_messages_sent_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=LessThanOrEqual(Length("body"), 4000), name="channel_messages_body_len"
            ),
        ]


class BroadcastNotification(models.Model):
    """
    Manual announcements/alerts sent by the Owner (to everyone onboarded on the system or specific
    teammates) or by a Team Lead (to their team or specific members of their team).
    """

    class Scope(models.TextChoices):
        EVERYONE = "everyone"
        TEAM = "team"
        MEMBERS = "members"

    class Severity(models.TextChoices):
        INFO = "info"
        SUCCESS = "success"
        WARNING = "warning"
        ERROR = "error"

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    app = models.TextField()
    scope = models.TextField(choices=Scope.choices)
    severity = models.TextField(choices=Severity.choices, db_default="info")
    title = models.TextField()
    body = models.TextField()
    href = models.TextField(db_default="/overview")
    sender = models.ForeignKey(AuthUser, null=True, on_delete=models.DB_SET_NULL, related_name="+")
    sender_name = models.TextField()
    sender_role = models.TextField()
    audience_label = models.TextField()
    # Explicit user UUID strings for `team` and `members` scopes; empty for `everyone`.
    recipient_ids = models.JSONField(db_default=models.Value([], models.JSONField()))
    created_at = models.DateTimeField(db_default=Now())

    class Meta:
        db_table = "broadcast_notifications"
        indexes = [
            models.Index(fields=["-created_at"], name="broadcast_notifs_at_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(app__regex=APP_SLUG_RE), name="broadcast_notifs_app_valid"
            ),
            models.CheckConstraint(
                condition=models.Q(scope__in=["everyone", "team", "members"]),
                name="broadcast_notifs_scope_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(severity__in=["info", "success", "warning", "error"]),
                name="broadcast_notifs_sev_valid",
            ),
            models.CheckConstraint(
                condition=LessThanOrEqual(Length("title"), 160), name="broadcast_notifs_title_len"
            ),
            models.CheckConstraint(
                condition=LessThanOrEqual(Length("body"), 1000), name="broadcast_notifs_body_len"
            ),
        ]


class DeviceNotificationToken(models.Model):
    """
    A device-bound, read-only notification token persisted on a phone or desktop browser so the
    device keeps receiving local notifications across Legend Labs, SPSEMS Console, and future
    consoles even after sign-out. Only the SHA-256 hash of the token is stored.
    """

    id = models.UUIDField(primary_key=True, db_default=models.Func(function="gen_random_uuid"))
    user = models.ForeignKey(AuthUser, on_delete=models.DB_CASCADE, related_name="+")
    token_hash = models.TextField(unique=True)
    # Which console registered this device (labs, console, etc.); feed still aggregates every console
    # the user belongs to so messages from any channel reach the device.
    registered_app = models.TextField()
    device_label = models.TextField(db_default="")
    # Optional Web Push subscription fields (for closed-browser push delivery when VAPID is configured).
    push_endpoint = models.TextField(null=True)
    push_p256dh = models.TextField(null=True)
    push_auth = models.TextField(null=True)
    created_at = models.DateTimeField(db_default=Now())
    last_seen_at = models.DateTimeField(db_default=Now())
    expires_at = models.DateTimeField(null=True, db_index=True)

    class Meta:
        db_table = "device_notification_tokens"
        indexes = [
            models.Index(fields=["user"], name="device_notif_user_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(registered_app__regex=APP_SLUG_RE),
                name="device_notif_app_valid",
            ),
        ]
