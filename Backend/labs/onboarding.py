"""
Self-service team onboarding for remaining Legend Labs teammates:
1. GET /labs/auth/register/options — lists projects & their teams (no private data).
2. POST /labs/auth/register — creates the teammate's account (name, email, team(s), password),
   starts a partial session with mandatory two-step sign-in (`needs_mfa=True`), and immediately
   returns the TOTP QR code + setup key so the user confirms with a 6-digit authenticator code
   via POST /labs/auth/two-step/enroll/verify.
"""

from typing import Annotated

from django.db import transaction
from django.http import HttpRequest, HttpResponse
from django.utils import timezone
from pydantic import AfterValidator, BaseModel, Field, StringConstraints

from core import notifications, ratelimit
from core.auth_views import HOUR, MIN, Email, _password
from core.http import ApiError, methods, ok, parse_slug, parse_uuid, read_json
from core.members import Member, audit
from core.models import AppSession
from core.session import write_session_cookies
from core.supabase import get_gateway

from .models import LabsMember, Project, ProjectMember, Settings, Team, TeamMember
from .views import APP


@methods("GET")
def register_options(request: HttpRequest) -> HttpResponse:
    """Public project & team choices for the Create Account onboarding screen."""
    ratelimit.hit("labs:register-options:ip", ratelimit.client_ip(request), limit=60, window_seconds=15 * MIN)
    by_project: dict[str, list[dict[str, str]]] = {}
    for team in Team.objects.order_by("name"):
        by_project.setdefault(team.project_id, []).append({"id": str(team.id), "name": team.name})
    projects = [
        {"id": p.id, "name": p.name, "teams": by_project.get(p.id, [])}
        for p in Project.objects.order_by("name")
    ]
    return ok({"workspaceName": Settings.load().workspace_name, "projects": projects})


class RegisterBody(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
    email: Email
    password: Annotated[str, AfterValidator(_password)]
    teamIds: list[str] = Field(default_factory=list, max_length=30)
    projectIds: list[str] = Field(default_factory=list, max_length=30)


@methods("POST")
def register(request: HttpRequest) -> HttpResponse:
    """
    Creates a new Legend Labs teammate account, places them on their selected team(s), starts an
    unverified MFA session, and returns a TOTP QR code + secret to confirm with a 6-digit code.
    """
    body = read_json(request, RegisterBody)
    ratelimit.hit("labs:register:ip", ratelimit.client_ip(request), limit=10, window_seconds=15 * MIN)
    ratelimit.hit("labs:register:email", body.email, limit=5, window_seconds=HOUR)

    team_uuids = [parse_uuid(tid) for tid in body.teamIds]
    project_slugs = [parse_slug(pid) for pid in body.projectIds]

    selected_teams = list(Team.objects.select_related("project").filter(id__in=team_uuids))
    if len(selected_teams) != len(set(team_uuids)):
        raise ApiError(400, "invalid_input", "One of the selected teams wasn't found.")

    selected_projects = list(Project.objects.filter(id__in=project_slugs))
    if len(selected_projects) != len(set(project_slugs)):
        raise ApiError(400, "invalid_input", "One of the selected projects wasn't found.")

    has_catalog = Project.objects.exists()
    if has_catalog and not selected_teams and not selected_projects:
        raise ApiError(400, "invalid_input", "Select at least one team to join.")

    gateway = get_gateway()
    status, user_id = gateway.create_user(body.email, body.password, body.name)
    if status == "email_exists":
        raise ApiError(
            409,
            "already_exists",
            "An account with this email already exists. Sign in or reset your password instead.",
        )
    if status == "weak_password" or not user_id:
        raise ApiError(
            400,
            "password_weak",
            "That password is too easy to guess. Choose a stronger password with at least 12 characters.",
        )

    project_ids = {t.project_id for t in selected_teams} | {p.id for p in selected_projects}
    now = timezone.now()
    with transaction.atomic():
        member = LabsMember.objects.create(
            user_id=user_id,
            name=body.name,
            role=LabsMember.Role.DEVELOPER,
            teams_chosen_at=now,
        )
        ProjectMember.objects.bulk_create(
            [ProjectMember(project_id=pid, member=member) for pid in project_ids],
            ignore_conflicts=True,
        )
        TeamMember.objects.bulk_create(
            [TeamMember(team=team, member=member) for team in selected_teams],
            ignore_conflicts=True,
        )

    tokens = gateway.sign_in(body.email, body.password)
    if tokens is None:
        raise ApiError(503, "unavailable", "Account created, but sign-in couldn't start. Try signing in.")
    claims = gateway.verify_access_token(tokens.access_token).claims
    if claims is None:
        raise RuntimeError("Supabase issued an unverified token after registration")

    # Mandatory authenticator app confirmation before reaching the workspace.
    AppSession.objects.update_or_create(
        session_id=claims.session_id,
        defaults={
            "user_id": claims.user_id,
            "app": APP,
            "needs_mfa": True,
            "mfa_verified": False,
            "last_seen_at": now,
        },
    )

    enrollment = gateway.enroll_totp(tokens)
    device_token = notifications.issue_device_token(user_id, APP)
    joined_names = [f"{t.project.name} · {t.name}" for t in selected_teams] or [
        p.name for p in selected_projects
    ]
    joined_text = ", ".join(joined_names) if joined_names else "Legend Labs"
    audit(
        APP,
        Member(user_id, body.name, LabsMember.Role.DEVELOPER),
        f"Created account and joined {joined_text}",
    )

    response = ok(
        {
            "factorId": enrollment["factorId"],
            "qrCode": enrollment["qrCode"],
            "secret": enrollment["secret"],
            "deviceToken": device_token,
            "name": body.name,
            "email": body.email,
            "joined": joined_names,
        },
        status=201,
    )
    write_session_cookies(response, APP, tokens)
    return response
