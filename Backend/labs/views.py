"""
The Legend Labs console API, mounted at /labs/. Every view needs a fully signed-in person; most
need a member of the Legend Labs team, some a particular role.
"""

import re
from datetime import timedelta
from typing import Annotated, Literal

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Case, Count, F, IntegerField, Max, OuterRef, Subquery, Value, When
from django.http import HttpRequest, HttpResponse
from django.utils import timezone
from pydantic import AfterValidator, BaseModel, Field, StringConstraints

from core import access_mail
from core.http import (
    ApiError,
    camel,
    camel_all,
    forbidden,
    methods,
    not_found,
    ok,
    parse_slug,
    parse_uuid,
    read_json,
)
from core.members import Member, audit, display_name, find_member, initials, touch_member, two_step_on
from core.models import AuthUser
from core.profile import summary as profile_summary
from core.session import Session, require_session
from core.supabase import get_gateway

from .changelog import CONSOLE
from .models import (
    AccessRequest,
    Deploy,
    Environment,
    LabsAuditEntry,
    LabsMember,
    Project,
    ProjectMember,
    Settings,
)

APP = "labs"
ROLE_LABEL = {"owner": "Owner", "admin": "Admin", "finance": "Finance", "developer": "Developer"}
PRODUCTION_ROLES = {"owner", "admin"}


def require_member_session(request: HttpRequest, *roles: str) -> tuple[Member, Session]:
    session = require_session(request, APP)
    member = find_member(APP, session.user_id)
    if member is None:
        raise ApiError(403, "no_access", "Your account isn't on the Legend Labs team.")
    if roles and member.role not in roles:
        raise forbidden()
    touch_member(APP, member.user_id)
    return member, session


def require_member(request: HttpRequest, *roles: str) -> Member:
    return require_member_session(request, *roles)[0]


def deploy_roles(kind: str) -> list[str]:
    return ["owner", "admin"] if kind == "production" else ["owner", "admin", "developer"]


def my_project_ids(member: Member) -> set[str]:
    return set(ProjectMember.objects.filter(member_id=member.user_id).values_list("project_id", flat=True))


def deploy_blocker(
    member: Member, session: Session, env: Environment, require_two_step: bool, my_projects: set[str]
) -> str | None:
    """Why this person can't record a deploy to `env`, or None if they can."""
    if member.role not in deploy_roles(env.kind):
        return "Only owners and admins can deploy to production."
    if env.project_id not in my_projects and member.role not in PRODUCTION_ROLES:
        return "You're not on this project."
    if env.kind == "production" and require_two_step and not session.two_step_done:
        return "Turn on two-step sign-in and sign in with it to deploy to production."
    return None


@methods("GET")
def me(request: HttpRequest) -> HttpResponse:
    from .teams import should_choose  # That module imports this one.

    m = require_member(request)
    return ok(
        {
            "id": m.user_id,
            "name": m.name,
            "initials": initials(m.name),
            "role": m.role,
            "consoleAccess": find_member("console", m.user_id) is not None,
            "alerts": LabsMember.objects.filter(user_id=m.user_id).values_list("alerts", flat=True).first(),
            "chooseTeams": should_choose(m),
            **profile_summary(m.user_id),
        }
    )


# ---- Team ---------------------------------------------------------------------------------------

ROLE_ORDER = Case(
    When(role="owner", then=Value(0)),
    When(role="admin", then=Value(1)),
    default=Value(2),
    output_field=IntegerField(),
)


@methods("GET")
def members(request: HttpRequest) -> HttpResponse:
    me_ = require_member(request)
    rows = (
        LabsMember.objects.annotate(two_step_on=two_step_on(), role_order=ROLE_ORDER)
        .order_by("role_order", "created_at")
        .values("name", "role", "last_active_at", "two_step_on", id=F("user_id"))
    )
    return ok({"members": [{**camel(r), "isYou": str(r["id"]) == me_.user_id} for r in rows]})


Slug = Annotated[str, StringConstraints(pattern=r"^[a-z0-9][a-z0-9-]{0,62}$")]


class InviteBody(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    email: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, to_lower=True, max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$"
        ),
    ]
    role: Literal["owner", "admin", "finance", "developer"]
    projectIds: list[Slug] = Field(min_length=1, max_length=50)


@methods("POST")
def invite(request: HttpRequest) -> HttpResponse:
    me_ = require_member(request, "owner", "admin")
    body = read_json(request, InviteBody)
    if body.role == "owner" and me_.role != "owner":
        raise forbidden("Only an owner can invite another owner.")

    domain = Settings.load().allowed_email_domain
    if not body.email.endswith(f"@{domain}"):
        raise ApiError(400, "domain_not_allowed", f"Only @{domain} email addresses can be invited.")
    project_ids = sorted(set(body.projectIds))
    if Project.objects.filter(id__in=project_ids).count() != len(project_ids):
        raise ApiError(400, "invalid_input", "One of those projects doesn't exist.")

    user_id = get_gateway().invite(body.email, body.name, f"{settings.APP_URLS[APP]}/reset-password")
    email_sent = user_id is not None
    if user_id is None:
        # They already have an account (perhaps from the SPSEMS console): add them without an email.
        user_id = AuthUser.objects.filter(email__iexact=body.email).values_list("id", flat=True).first()
        if user_id is None:
            raise RuntimeError("invite refused but no matching account")

    try:
        with transaction.atomic():
            LabsMember.objects.create(user_id=user_id, name=body.name, role=body.role)
            ProjectMember.objects.bulk_create(
                ProjectMember(project_id=p, member_id=user_id) for p in project_ids
            )
    except IntegrityError:
        if not email_sent:
            raise ApiError(409, "already_member", "That person is already on the team.") from None
        # Invited before but never set a password (the link expired, say): Supabase has just
        # emailed a new link. Their name, role and projects stay as they were.
        audit(APP, me_, f"Sent {body.email} a new invite link")
        return ok({"ok": True, "emailSent": True})

    audit(APP, me_, f"Invited {body.name} as {ROLE_LABEL[body.role]}")
    return ok({"ok": True, "emailSent": email_sent}, status=201)


# ---- Access requests ----------------------------------------------------------------------------


class AccessRequestBody(BaseModel):
    role: Literal["developer", "finance", "admin"]


@methods("GET", "POST")
def access_requests(request: HttpRequest) -> HttpResponse:
    if request.method == "POST":
        return _ask_for_access(request)
    require_member(request, "owner", "admin")
    waiting = (
        AccessRequest.objects.filter(status="waiting")
        .order_by("created_at")
        .values("id", "name", "email", "requested_role", "created_at")
    )
    decided = (
        AccessRequest.objects.exclude(status="waiting")
        .filter(decided_at__gt=timezone.now() - timedelta(days=30))
        .order_by("-decided_at")
        .values("id", "name", "email", "requested_role", "status", "decided_at")
    )
    return ok({"waiting": camel_all(waiting), "decided": camel_all(decided)})


def _ask_for_access(request: HttpRequest) -> HttpResponse:
    """Anyone signed in who isn't on the team yet (the "no access" screen)."""
    session = require_session(request, APP)
    body = read_json(request, AccessRequestBody)
    if find_member(APP, session.user_id):
        raise ApiError(409, "already_member", "You're already on the team.")
    recent = AccessRequest.objects.filter(
        user_id=session.user_id, created_at__gt=timezone.now() - timedelta(days=1)
    ).count()
    if recent >= 3:
        raise ApiError(429, "rate_limited", "You've asked several times today. Try again tomorrow.")
    name = display_name(session.user_id, session.email)
    try:
        with transaction.atomic():
            AccessRequest.objects.create(
                user_id=session.user_id, name=name, email=session.email, requested_role=body.role
            )
    except IntegrityError:
        raise ApiError(
            409, "already_requested", "You've already asked. An owner or admin will look at it soon."
        ) from None
    audit(APP, Member(session.user_id, name, ""), f"Asked for {ROLE_LABEL[body.role]} access")
    access_mail.request_received(APP, name=name, email=session.email, role_label=ROLE_LABEL[body.role])
    return ok({"ok": True}, status=201)


@methods("GET")
def my_access_request(request: HttpRequest) -> HttpResponse:
    """The waiting screen asks this to see whether it has been decided yet."""
    session = require_session(request, APP)
    latest = AccessRequest.objects.filter(user_id=session.user_id).order_by("-created_at").first()
    return ok(
        {
            "status": latest.status if latest else None,
            "isMember": find_member(APP, session.user_id) is not None,
        }
    )


class DecisionBody(BaseModel):
    outcome: Literal["approved", "declined"]


@methods("POST")
def decide_access_request(request: HttpRequest, request_id: str) -> HttpResponse:
    me_ = require_member(request, "owner", "admin")
    body = read_json(request, DecisionBody)
    rid = parse_uuid(request_id)
    with transaction.atomic():
        req = AccessRequest.objects.select_for_update().filter(id=rid).first()
        if req is None:
            raise not_found("That request")
        if req.status != AccessRequest.Status.WAITING:
            raise ApiError(409, "already_decided", "Someone already decided this request.")
        req.status = body.outcome
        req.decided_at = timezone.now()
        req.decided_by_id = me_.user_id
        req.save(update_fields=["status", "decided_at", "decided_by"])
        if body.outcome == "approved":
            LabsMember.objects.get_or_create(
                user_id=req.user_id, defaults={"name": req.name, "role": req.requested_role}
            )
            ProjectMember.objects.bulk_create(
                (
                    ProjectMember(project_id=p, member_id=req.user_id)
                    for p in Project.objects.values_list("id", flat=True)
                ),
                ignore_conflicts=True,
            )
    verb = "Approved" if body.outcome == "approved" else "Declined"
    audit(APP, me_, f"{verb} {req.name}'s request for {ROLE_LABEL[req.requested_role]} access")
    access_mail.request_decided(
        APP,
        email=req.email,
        name=req.name,
        approved=body.outcome == "approved",
        role_label=ROLE_LABEL[req.requested_role],
    )
    return ok({"ok": True})


# ---- Projects, environments and deploys ---------------------------------------------------------


def _last_deploy(field: str) -> Subquery:
    return Subquery(Deploy.objects.filter(environment_id=OuterRef("id")).order_by("-at").values(field)[:1])


@methods("GET")
def projects(request: HttpRequest) -> HttpResponse:
    require_member(request)
    rows = Project.objects.annotate(
        people_count=Subquery(
            ProjectMember.objects.filter(project_id=OuterRef("id"))
            .values("project_id")
            .annotate(c=Count("*"))
            .values("c")[:1]
        ),
        last_deploy_at=Max("environments__deploys__at"),
    ).order_by("name")
    envs: dict[str, list] = {}
    for e in Environment.objects.order_by("kind", "name").values("id", "name", "project_id"):
        envs.setdefault(e["project_id"], []).append({"id": e["id"], "name": e["name"]})
    return ok(
        {
            "projects": [
                {
                    "id": p.id,
                    "name": p.name,
                    "description": p.description,
                    "stage": p.stage,
                    "stack": p.stack,
                    "environments": envs.get(p.id, []),
                    "peopleCount": p.people_count or 0,
                    "lastDeployAt": p.last_deploy_at,
                }
                for p in rows
            ]
        }
    )


def _is_spsems_console(url: str | None) -> bool:
    console = settings.APP_URLS["console"]
    return bool(url) and (url.rstrip("/") == console or url.startswith(f"{console}/"))


@methods("GET")
def project_detail(request: HttpRequest, project_id: str) -> HttpResponse:
    # These modules import this one.
    from .alerts import recent as recent_alerts
    from .hosting import connections_for
    from .teams import teams_of_project
    from .uptime import stats as uptime_stats

    me_ = require_member(request)
    project = Project.objects.filter(id=parse_slug(project_id)).first()
    if project is None:
        raise not_found("That project")
    environments = (
        Environment.objects.filter(project=project)
        .annotate(last_deploy_at=_last_deploy("at"))
        .order_by("kind", "name")
        .values(
            "id", "name", "kind", "healthy", "last_deploy_at", "url", "site_up", "checked_at", "down_since"
        )
    )
    uptime = uptime_stats([e["id"] for e in environments])
    member_ids = ProjectMember.objects.filter(project=project).values("member_id")
    people = (
        LabsMember.objects.filter(user_id__in=member_ids)
        .annotate(two_step_on=two_step_on(), role_order=ROLE_ORDER)
        .order_by("role_order", "name")
        .values("name", "role", "two_step_on", id=F("user_id"))
    )
    last = (
        Deploy.objects.filter(environment__project=project)
        .order_by("-at")
        .values("at", "by_name", environment_name=F("environment__name"))
        .first()
    )
    recent = (
        Deploy.objects.filter(environment__project=project)
        .order_by("-at", "-id")
        .values(
            "id", "at", "result", "by_name", "source", "link", "log", environment_name=F("environment__name")
        )[:10]
    )

    return ok(
        {
            "project": {
                "id": project.id,
                "name": project.name,
                "description": project.description,
                "summary": project.summary,
                "stage": project.stage,
                "repoUrl": project.repo_url,
                "consoleUrl": project.console_url,
                # The SPSEMS console shares this sign-in, so Labs can open it without a password.
                "consoleSignIn": _is_spsems_console(project.console_url),
                "stack": project.stack,
                "parts": project.parts,
            },
            "environments": [{**camel(e), "uptime": uptime[e["id"]]} for e in environments],
            "alerts": recent_alerts(project.id),
            "people": [
                {
                    **camel(p),
                    "canReachProduction": p["role"] in PRODUCTION_ROLES,
                    "isYou": str(p["id"]) == me_.user_id,
                }
                for p in people
            ],
            "teams": teams_of_project(project.id, me_.user_id),
            "consoleChanges": [
                {"date": day, "text": text}
                for day, text in CONSOLE
                if project.id == "spsems-console" or _is_spsems_console(project.console_url)
            ],
            "lastDeploy": camel(last) if last else None,
            "recentDeploys": camel_all(recent),
            "hosting": connections_for(project.id, manager=me_.role in PRODUCTION_ROLES),
        }
    )


@methods("GET")
def environments(request: HttpRequest) -> HttpResponse:
    me_, session = require_member_session(request)
    require_two_step = Settings.load().require_two_step_for_production
    rows = Environment.objects.annotate(
        project_name=F("project__name"),
        last_deploy_at=_last_deploy("at"),
        last_deploy_by=_last_deploy("by_name"),
    ).order_by("project__name", "kind", "name")
    mine = my_project_ids(me_)
    out = []
    for env in rows:
        blocker = deploy_blocker(me_, session, env, require_two_step, mine)
        out.append(
            {
                "id": env.id,
                "name": env.name,
                "kind": env.kind,
                "healthy": env.healthy,
                "url": env.url,
                "siteUp": env.site_up,
                "checkedAt": env.checked_at,
                "projectId": env.project_id,
                "projectName": env.project_name,
                "lastDeployAt": env.last_deploy_at,
                "lastDeployBy": env.last_deploy_by,
                "canDeploy": deploy_roles(env.kind),
                "requiresTwoStep": env.kind == "production" and require_two_step,
                "youCanDeploy": blocker is None,
                "deployBlocker": blocker,
            }
        )
    return ok({"environments": out})


@methods("GET")
def alerts_view(request: HttpRequest) -> HttpResponse:
    from .alerts import recent

    require_member(request)
    return ok({"alerts": recent(limit=20)})


class AlertSettingBody(BaseModel):
    alerts: Literal["none", "production", "all"]


@methods("POST")
def alert_setting(request: HttpRequest) -> HttpResponse:
    """Which alerts you're emailed about."""
    me_ = require_member(request)
    body = read_json(request, AlertSettingBody)
    LabsMember.objects.filter(user_id=me_.user_id).update(alerts=body.alerts)
    return ok({"ok": True})


@methods("GET")
def deploys(request: HttpRequest) -> HttpResponse:
    require_member(request)
    rows = Deploy.objects.order_by("-at", "-id").values(
        "id",
        "at",
        "result",
        "by_name",
        "source",
        "link",
        "log",
        "environment_id",
        environment_name=F("environment__name"),
        project_id=F("environment__project_id"),
        project_name=F("environment__project__name"),
    )[:20]
    return ok({"deploys": camel_all(rows)})


# ---- Settings and audit log ---------------------------------------------------------------------


def _domain(value: str) -> str:
    clean = value.strip().lower().removeprefix("@")
    if not re.fullmatch(r"[a-z0-9-]+(\.[a-z0-9-]+)+", clean) or len(clean) > 253:
        raise ValueError("Enter a domain like example.com.")
    return clean


class SettingsBody(BaseModel):
    requireTwoStepForProduction: bool
    signOutAfterIdle: bool
    weeklyAccessSummary: bool
    workspaceName: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
    allowedEmailDomain: Annotated[str, StringConstraints(max_length=254), AfterValidator(_domain)]


def _settings_json(s: Settings) -> dict:
    return {
        "requireTwoStepForProduction": s.require_two_step_for_production,
        "signOutAfterIdle": s.sign_out_after_idle,
        "weeklyAccessSummary": s.weekly_access_summary,
        "workspaceName": s.workspace_name,
        "allowedEmailDomain": s.allowed_email_domain,
    }


@methods("GET", "PUT")
def settings_view(request: HttpRequest) -> HttpResponse:
    me_ = require_member(request, "owner", "admin")
    if request.method == "GET":
        return ok({"settings": _settings_json(Settings.load())})
    body = read_json(request, SettingsBody)
    s = Settings.load()
    s.require_two_step_for_production = body.requireTwoStepForProduction
    s.sign_out_after_idle = body.signOutAfterIdle
    s.weekly_access_summary = body.weeklyAccessSummary
    s.workspace_name = body.workspaceName
    s.allowed_email_domain = body.allowedEmailDomain
    s.updated_at = timezone.now()
    s.save()
    audit(APP, me_, "Changed console settings")
    return ok({"settings": _settings_json(s)})


@methods("GET")
def audit_log(request: HttpRequest) -> HttpResponse:
    require_member(request, "owner", "admin")
    rows = LabsAuditEntry.objects.order_by("-at", "-id").values(
        "id", "at", who=F("actor_name"), what=F("action")
    )[:1000]
    return ok({"entries": [{**r, "id": str(r["id"])} for r in rows]})
