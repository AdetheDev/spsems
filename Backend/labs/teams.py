"""
Teams on each project. Owners and admins add teams and choose who leads them; people can be on
several. New people pick their own teams the first time they open Labs, from the projects they're
on, and owners and admins change them after that.

Who may manage whose tasks follows from these teams: see core/teams.py.
"""

from typing import Annotated

from django.db import IntegrityError, transaction
from django.http import HttpRequest, HttpResponse
from django.utils import timezone
from pydantic import BaseModel, Field, StringConstraints

from core.http import ApiError, methods, not_found, ok, parse_uuid, read_json
from core.members import Member, audit

from .changes import PersonBody, _project
from .models import LabsMember, ProjectMember, Team, TeamMember
from .views import APP, require_member


def teams_of_project(project_id: str, me: str) -> list[dict]:
    people: dict[str, list[dict]] = {}
    rows = TeamMember.objects.filter(team__project_id=project_id).order_by("-is_lead", "member__name")
    for team_id, user_id, name, is_lead in rows.values_list(
        "team_id", "member_id", "member__name", "is_lead"
    ):
        people.setdefault(str(team_id), []).append(
            {"id": str(user_id), "name": name, "isLead": is_lead, "isYou": str(user_id) == me}
        )
    return [
        {"id": str(t.id), "name": t.name, "people": people.get(str(t.id), [])}
        for t in Team.objects.filter(project_id=project_id).order_by("name")
    ]


# ---- Owners and admins ---------------------------------------------------------------------------


class TeamBody(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]


def _team(team_id: str) -> Team:
    team = Team.objects.select_related("project").filter(id=parse_uuid(team_id)).first()
    if team is None:
        raise not_found("That team")
    return team


def _name_taken() -> ApiError:
    return ApiError(409, "already_exists", "This project already has a team with that name.")


@methods("POST")
def create(request: HttpRequest, project_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    body = read_json(request, TeamBody)
    project = _project(project_id)
    try:
        with transaction.atomic():
            team = Team.objects.create(project=project, name=body.name)
    except IntegrityError:
        raise _name_taken() from None
    audit(APP, me, f"Added the {team.name} team to {project.name}")
    return ok({"id": str(team.id)}, status=201)


@methods("POST")
def rename(request: HttpRequest, team_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    body = read_json(request, TeamBody)
    team = _team(team_id)
    before = team.name
    if before != body.name:
        team.name = body.name
        try:
            with transaction.atomic():
                team.save(update_fields=["name"])
        except IntegrityError:
            raise _name_taken() from None
        audit(APP, me, f"Changed the name of {team.project.name}'s {before} team to {body.name}")
    return ok({"ok": True})


@methods("POST")
def remove(request: HttpRequest, team_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    team = _team(team_id)
    Team.objects.filter(id=team.id).delete()
    audit(APP, me, f"Removed the {team.name} team from {team.project.name}")
    return ok({"ok": True})


@methods("POST")
def add_person(request: HttpRequest, team_id: str) -> HttpResponse:
    """
    Puts someone on a project team. Only an owner may add someone new to the project itself;
    admins may place existing project members onto teams.
    """
    me = require_member(request, "owner", "admin")
    body = read_json(request, PersonBody)
    team = _team(team_id)
    person = LabsMember.objects.filter(user_id=parse_uuid(body.userId)).first()
    if person is None:
        raise ApiError(400, "invalid_input", "That person isn't in Legend Labs.")
    with transaction.atomic():
        on_project = ProjectMember.objects.filter(project=team.project, member=person).exists()
        if not on_project:
            if me.role != LabsMember.Role.OWNER:
                raise ApiError(
                    403,
                    "forbidden",
                    "Only an owner can add new people to a project. Ask an owner to add them first.",
                )
            ProjectMember.objects.get_or_create(project=team.project, member=person)
        _, created = TeamMember.objects.get_or_create(team=team, member=person)
    if not created:
        raise ApiError(409, "already_member", f"{person.name} is already on this team.")
    audit(APP, me, f"Added {person.name} to {team.project.name}'s {team.name} team")
    return ok({"ok": True}, status=201)


def _membership(team: Team, user_id: str) -> TeamMember:
    row = TeamMember.objects.select_related("member").filter(team=team, member_id=parse_uuid(user_id)).first()
    if row is None:
        raise not_found("That person on this team")
    return row


class LeadBody(BaseModel):
    isLead: bool


@methods("POST")
def set_lead(request: HttpRequest, team_id: str, user_id: str) -> HttpResponse:
    """Makes someone on the team one of its leads, or an ordinary member again."""
    me = require_member(request, "owner", "admin")
    body = read_json(request, LeadBody)
    team = _team(team_id)
    row = _membership(team, user_id)
    if row.is_lead != body.isLead:
        row.is_lead = body.isLead
        row.save(update_fields=["is_lead"])
        what = "a lead" if body.isLead else "a member, not a lead,"
        audit(APP, me, f"Made {row.member.name} {what} of {team.project.name}'s {team.name} team")
    return ok({"ok": True})


@methods("POST")
def remove_person(request: HttpRequest, team_id: str, user_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    team = _team(team_id)
    row = _membership(team, user_id)
    row.delete()
    audit(APP, me, f"Removed {row.member.name} from {team.project.name}'s {team.name} team")
    return ok({"ok": True})


# ---- Picking your own teams, once -----------------------------------------------------------------


def _open_teams(user_id: str):
    """
    Teams this person can put themselves on: only on projects they've been given, because being on
    a project is what lets a developer deploy to its staging environment.
    """
    mine = ProjectMember.objects.filter(member_id=user_id).values("project_id")
    return Team.objects.filter(project_id__in=mine)


def should_choose(me: Member) -> bool:
    """Ask them to pick their teams? Not the owner, and not someone already placed on one."""
    if me.role == "owner" or not LabsMember.objects.filter(user_id=me.user_id, teams_chosen_at=None).exists():
        return False
    if TeamMember.objects.filter(member_id=me.user_id).exists():
        return False
    return _open_teams(me.user_id).exists()


@methods("GET")
def choices(request: HttpRequest) -> HttpResponse:
    me = require_member(request)
    teams = (
        _open_teams(me.user_id)
        .order_by("project__name", "name")
        .values_list("id", "name", "project_id", "project__name")
    )
    projects: dict[str, dict] = {}
    for team_id, name, project_id, project_name in teams:
        project = projects.setdefault(project_id, {"id": project_id, "name": project_name, "teams": []})
        project["teams"].append({"id": str(team_id), "name": name})
    return ok({"chooseTeams": should_choose(me), "projects": list(projects.values())})


class ChooseBody(BaseModel):
    teamIds: list[str] = Field(min_length=1, max_length=50)


@methods("POST")
def choose(request: HttpRequest) -> HttpResponse:
    me = require_member(request)
    body = read_json(request, ChooseBody)
    ids = {parse_uuid(t) for t in body.teamIds}
    with transaction.atomic():
        # Locks the row, so sending the form twice can't choose twice.
        LabsMember.objects.select_for_update().get(user_id=me.user_id)
        if not should_choose(me):
            raise ApiError(
                409, "already_chosen", "Your teams are already set. Ask an owner or admin to change them."
            )
        teams = list(_open_teams(me.user_id).filter(id__in=ids).select_related("project").order_by("name"))
        if len(teams) != len(ids):
            raise ApiError(400, "invalid_input", "One of those teams isn't open to you any more.")
        TeamMember.objects.bulk_create(TeamMember(team=t, member_id=me.user_id) for t in teams)
        LabsMember.objects.filter(user_id=me.user_id).update(teams_chosen_at=timezone.now())
    for t in teams:
        audit(APP, me, f"Joined {t.project.name}'s {t.name} team")
    return ok({"ok": True}, status=201)
