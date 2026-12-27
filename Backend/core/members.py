"""Team membership, two-step status and audit entries, shared by both apps."""

from dataclasses import dataclass
from datetime import timedelta

from django.db.models import Exists, OuterRef, Q
from django.utils import timezone

from .models import AuthUser, MfaFactor


@dataclass(frozen=True)
class Member:
    user_id: str
    name: str
    role: str


def _member_model(app: str):
    if app == "console":
        from console.models import ConsoleMember

        return ConsoleMember
    from labs.models import LabsMember

    return LabsMember


def find_member(app: str, user_id: str) -> Member | None:
    """The person's membership in this app's team, or None."""
    row = _member_model(app).objects.filter(user_id=user_id).values("name", "role").first()
    return Member(str(user_id), row["name"], row["role"]) if row else None


def touch_member(app: str, user_id: str) -> None:
    """Marks the member active now. Throttled to once a minute to keep writes down."""
    now = timezone.now()
    _member_model(app).objects.filter(user_id=user_id).filter(
        Q(last_active_at__isnull=True) | Q(last_active_at__lt=now - timedelta(minutes=1))
    ).update(last_active_at=now)


def totp_factor_ids(user_id: str, status: str = "verified") -> list[str]:
    """Authenticator-app factors, read straight from Supabase's auth schema."""
    return [
        str(f)
        for f in MfaFactor.objects.filter(user_id=user_id, factor_type="totp", status=status).values_list(
            "id", flat=True
        )
    ]


def two_step_on(user_field: str = "user_id") -> Exists:
    """Annotation: does this row's user have a verified authenticator?"""
    return Exists(
        MfaFactor.objects.filter(user_id=OuterRef(user_field), factor_type="totp", status="verified")
    )


def display_name(user_id: str, email: str) -> str:
    """A name for someone who may not be a member yet: their invite name, else their email."""
    meta = AuthUser.objects.filter(id=user_id).values_list("raw_user_meta_data", flat=True).first() or {}
    name = str(meta.get("full_name") or "").strip()
    return (name or email)[:120]


def initials(name: str) -> str:
    return "".join(w[0].upper() for w in name.split()[:2]) or "?"


def audit(
    app: str, member: Member | None, action: str, *, subject: str | None = None, institution_id=None
) -> None:
    """Appends to the app's audit log. Entries can't be edited or deleted afterwards."""
    if member is None:
        return
    if app == "console":
        from console.models import ConsoleAuditEntry

        ConsoleAuditEntry.objects.create(
            actor_id=member.user_id,
            actor_name=member.name,
            action=action,
            subject=subject,
            institution_id=institution_id,
        )
    else:
        from labs.models import LabsAuditEntry

        LabsAuditEntry.objects.create(actor_id=member.user_id, actor_name=member.name, action=action)


def audit_sign_in(app: str, member: Member) -> None:
    audit(app, member, "Signed in to the console" if app == "console" else "Signed in")


def change_member(app: str, actor: Member, target_id: str, *, role: str | None, top_role: str) -> Member:
    """
    Changes a teammate's role, or removes them (role=None). Nobody changes their own access this
    way, and the team always keeps at least one `top_role` (team lead or owner). Removing someone
    ends their sessions in this app at once.
    """
    from django.db import transaction

    from .http import ApiError, not_found
    from .models import AppSession, DeviceNotificationToken, TeamPlacement

    model = _member_model(app)
    if str(target_id) == actor.user_id:
        raise ApiError(400, "invalid_input", "You can't change your own access. Ask another teammate.")
    with transaction.atomic():
        # Lock every top-role row in deterministic order to prevent concurrent last-owner demotion.
        top_ids = list(
            model.objects.select_for_update()
            .filter(role=top_role)
            .order_by("user_id")
            .values_list("user_id", flat=True)
        )
        target = model.objects.select_for_update().filter(user_id=target_id).first()
        if target is None:
            raise not_found("That teammate")
        before = Member(str(target.user_id), target.name, target.role)
        losing_top = target.role == top_role and role != top_role
        if losing_top and len(top_ids) <= 1:
            raise ApiError(409, "last_lead", "The team needs at least one. Give someone else the role first.")
        if role is None:
            target.delete()
            AppSession.objects.filter(user_id=target_id, app=app).delete()
            TeamPlacement.objects.filter(app=app, member_id=target_id).delete()
            TeamPlacement.objects.filter(app=app, lead_id=target_id).delete()
            other_app = "console" if app == "labs" else "labs"
            if find_member(other_app, str(target_id)) is None:
                DeviceNotificationToken.objects.filter(user_id=target_id).delete()
        else:
            target.role = role
            target.save(update_fields=["role"])
    return before
