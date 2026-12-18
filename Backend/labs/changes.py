"""Creating projects, choosing who works on them, recording deploys, and changing teammates."""

from typing import Annotated, Literal

from django.db import IntegrityError, transaction
from django.http import HttpRequest, HttpResponse
from pydantic import AfterValidator, BaseModel, Field, StringConstraints

from core.http import ApiError, methods, not_found, ok, parse_slug, parse_uuid, read_json
from core.members import audit, change_member

from . import alerts
from .models import Deploy, Environment, LabsMember, Project, ProjectMember, Settings, TeamMember
from .views import APP, ROLE_LABEL, deploy_blocker, my_project_ids, require_member, require_member_session

Text = Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)]
Short = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]


def _https_only(value: str) -> str:
    if value and not value.startswith("https://"):
        raise ValueError("Use an https:// link.")
    return value


Link = Annotated[str, StringConstraints(strip_whitespace=True, max_length=300), AfterValidator(_https_only)]


# Capitals are allowed in, then lowercased: pydantic checks the pattern first.
ProjectId = Annotated[
    str,
    StringConstraints(strip_whitespace=True, to_lower=True, pattern=r"^[A-Za-z0-9][A-Za-z0-9-]{0,40}$"),
]


class Part(BaseModel):
    name: Short
    tech: Short


class ProjectBody(BaseModel):
    id: ProjectId
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
    description: Text = ""
    summary: Text = ""
    repoUrl: Link = ""
    consoleUrl: Link = ""
    stack: list[Short] = Field(default_factory=list, max_length=12)
    parts: list[Part] = Field(default_factory=list, max_length=12)
    stage: Project.Stage | None = None


@methods("POST")
def create_project(request: HttpRequest) -> HttpResponse:
    """New project with a staging and a production environment. Whoever creates it is on it."""
    me = require_member(request, "owner", "admin")
    body = read_json(request, ProjectBody)
    try:
        with transaction.atomic():
            project = Project.objects.create(
                id=body.id,
                name=body.name,
                description=body.description,
                summary=body.summary or body.description,
                repo_url=body.repoUrl or None,
                console_url=body.consoleUrl or None,
                stack=body.stack,
                parts=[p.model_dump() for p in body.parts],
                stage=body.stage,
            )
            Environment.objects.bulk_create(
                [
                    Environment(id=f"{body.id}-staging", project=project, name="Staging", kind="staging"),
                    Environment(
                        id=f"{body.id}-production", project=project, name="Production", kind="production"
                    ),
                ]
            )
            ProjectMember.objects.create(project=project, member_id=me.user_id)
    except IntegrityError:
        raise ApiError(409, "already_exists", "A project already uses that ID. Choose another.") from None
    audit(APP, me, f"Created project {project.name}")
    return ok({"project": {"id": project.id, "name": project.name}}, status=201)


def _project(project_id: str) -> Project:
    project = Project.objects.filter(id=parse_slug(project_id)).first()
    if project is None:
        raise not_found("That project")
    return project


class StageBody(BaseModel):
    stage: Project.Stage


@methods("POST")
def change_stage(request: HttpRequest, project_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    body = read_json(request, StageBody)
    project = _project(project_id)
    if project.stage != body.stage:
        project.stage = body.stage
        project.save(update_fields=["stage"])
        audit(APP, me, f"Moved {project.name} to the {body.stage.value.replace('_', ' ')} stage")
    return ok({"ok": True})


class ConsoleLinkBody(BaseModel):
    consoleUrl: Link


@methods("POST")
def change_console_link(request: HttpRequest, project_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    body = read_json(request, ConsoleLinkBody)
    project = _project(project_id)
    url = body.consoleUrl or None
    if project.console_url != url:
        project.console_url = url
        project.save(update_fields=["console_url"])
        what = "Changed" if url else "Removed"
        audit(APP, me, f"{what} the console link for {project.name}")
    return ok({"ok": True})


class PersonBody(BaseModel):
    userId: str


@methods("POST")
def add_person(request: HttpRequest, project_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    body = read_json(request, PersonBody)
    project = _project(project_id)
    person = LabsMember.objects.filter(user_id=parse_uuid(body.userId)).first()
    if person is None:
        raise ApiError(400, "invalid_input", "Pick someone on the team.")
    _, created = ProjectMember.objects.get_or_create(project=project, member=person)
    if not created:
        raise ApiError(409, "already_member", f"{person.name} is already on {project.name}.")
    audit(APP, me, f"Added {person.name} to {project.name}")
    return ok({"ok": True}, status=201)


@methods("POST")
def remove_person(request: HttpRequest, project_id: str, user_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    project = _project(project_id)
    row = (
        ProjectMember.objects.select_related("member")
        .filter(project=project, member_id=parse_uuid(user_id))
        .first()
    )
    if row is None:
        raise not_found("That person on this project")
    name = row.member.name
    with transaction.atomic():
        # Off the project means off its teams too.
        TeamMember.objects.filter(team__project=project, member_id=row.member_id).delete()
        row.delete()
    audit(APP, me, f"Removed {name} from {project.name}")
    return ok({"ok": True})


class DeployBody(BaseModel):
    result: Literal["succeeded", "failed"]


@methods("POST")
def record_deploy(request: HttpRequest, environment_id: str) -> HttpResponse:
    """Records a deploy and its result. A failed deploy marks the environment as needing attention."""
    me, session = require_member_session(request)
    body = read_json(request, DeployBody)
    env = Environment.objects.select_related("project").filter(id=parse_slug(environment_id)).first()
    if env is None:
        raise not_found("That environment")
    blocker = deploy_blocker(
        me, session, env, Settings.load().require_two_step_for_production, my_project_ids(me)
    )
    if blocker:
        raise ApiError(403, "forbidden", blocker)
    with transaction.atomic():
        Deploy.objects.create(environment=env, by_id=me.user_id, by_name=me.name, result=body.result)
        Environment.objects.filter(id=env.id).update(healthy=body.result == "succeeded")
    outcome = "successful" if body.result == "succeeded" else "failed"
    audit(APP, me, f"Recorded a {outcome} deploy to {env.project.name} {env.name}")
    if body.result == "failed":
        alerts.deploy_failed(env, reported_by=me.name, link=None, log=None)
    return ok({"ok": True}, status=201)


# ---- Changing teammates (owners only) -----------------------------------------------------------


class RoleBody(BaseModel):
    role: Literal["owner", "admin", "developer"]


@methods("POST")
def change_role(request: HttpRequest, member_id: str) -> HttpResponse:
    me = require_member(request, "owner")
    body = read_json(request, RoleBody)
    before = change_member(APP, me, str(parse_uuid(member_id)), role=body.role, top_role="owner")
    if before.role != body.role:
        audit(APP, me, f"Made {before.name} {ROLE_LABEL[body.role]}")
    return ok({"ok": True})


@methods("POST")
def remove_member(request: HttpRequest, member_id: str) -> HttpResponse:
    me = require_member(request, "owner")
    before = change_member(APP, me, str(parse_uuid(member_id)), role=None, top_role="owner")
    audit(APP, me, f"Removed {before.name} from the team")
    return ok({"ok": True})
