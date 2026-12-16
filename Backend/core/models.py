"""Shared tables, plus read-only views of the Supabase Auth tables the backend needs."""

from django.db import models
from django.db.models.functions import Now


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
