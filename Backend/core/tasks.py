"""
The team task sheet, in either app: task, description, who, start and finish dates, status.
Mounted at /labs/tasks and /console/tasks. Download gives a CSV file that opens in Excel.

Everyone sees every task, but only leads see who each one is assigned to. Anyone else is told
which tasks are their own and nothing about whose the rest are.
"""

import csv
import io
from datetime import date
from typing import Annotated, Literal

from django.db.models import Q
from django.http import HttpRequest, HttpResponse
from django.utils import timezone
from pydantic import BaseModel, ConfigDict, StringConstraints, model_validator
from pydantic.alias_generators import to_camel

from .http import ApiError, camel_all, methods, not_found, ok, parse_uuid, read_json
from .members import Member, _member_model, find_member
from .models import Task
from .profile import _me
from .teams import Teams, load

FIELDS = (
    "id",
    "assignee_id",
    "assignee_name",
    "title",
    "description",
    "start_date",
    "finish_date",
    "status",
    "approval",
    "decided_by_name",
    "decided_at",
    "created_by_id",
)


def _who(task_assignee) -> str | None:
    return str(task_assignee) if task_assignee else None


def _can_change(teams: Teams, me: Member, assignee: str | None, created_by: str | None) -> bool:
    """The person it's for, whoever added it, or a lead who manages that person."""
    return me.user_id in (assignee, created_by) or teams.can_manage(me.user_id, assignee)


def _can_decide(teams: Teams, me: Member, assignee: str | None) -> bool:
    return teams.is_lead(me.user_id) and teams.can_manage(me.user_id, assignee)


class TaskBody(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""
    start_date: date
    finish_date: date | None = None
    status: Literal["not_started", "in_progress", "done"] = "not_started"
    # Leads only: someone else on the team. Left out, the task is yours.
    assignee_id: str | None = None

    model_config = ConfigDict(alias_generator=to_camel)

    @model_validator(mode="after")
    def _dates(self):
        if self.finish_date and self.finish_date < self.start_date:
            raise ValueError("The finish date can't be before the start date.")
        return self


def _assignee(app: str, teams: Teams, me: Member, assignee_id: str | None) -> Member:
    if not assignee_id or assignee_id == me.user_id:
        return me
    person = find_member(app, str(parse_uuid(assignee_id)))
    if person is None:
        raise ApiError(400, "invalid_input", "That person isn't on the team.")
    if not teams.can_manage(me.user_id, person.user_id):
        if not teams.is_lead(me.user_id):
            raise ApiError(403, "forbidden", "You can only add tasks for yourself.")
        raise ApiError(403, "forbidden", "You can only give tasks to people on your team.")
    return person


def _rows(app: str, request: HttpRequest, teams: Teams, me: Member):
    rows = Task.objects.filter(app=app)
    who = request.GET.get("member")
    is_lead = teams.is_lead(me.user_id)
    if who and not is_lead and who != me.user_id:
        # Filtering by person would give away what the sheet hides.
        raise ApiError(403, "forbidden", "Only leads can see who tasks are assigned to.")
    if who == "team":
        rows = rows.filter(assignee_id__in=[me.user_id, *teams.team_of(me.user_id)])
    elif who:
        rows = rows.filter(assignee_id=parse_uuid(who))
    if request.GET.get("status") in ("not_started", "in_progress", "done"):
        rows = rows.filter(status=request.GET["status"])
    if request.GET.get("approval") in ("pending", "approved", "declined"):
        rows = rows.filter(approval=request.GET["approval"])
    q = request.GET.get("q", "").strip()[:100]
    if q:
        rows = rows.filter(Q(title__icontains=q) | Q(description__icontains=q))
    return rows.order_by("-start_date", *(["assignee_name"] if is_lead else []), "created_at")


def _team(app: str, teams: Teams, me: Member) -> list[dict]:
    people = _member_model(app).objects.order_by("name").values("user_id", "name")
    my_team = set(teams.team_of(me.user_id))
    return [
        {
            "id": (uid := str(p["user_id"])),
            "name": p["name"],
            "isLead": teams.is_lead(uid),
            "leadId": teams.lead_of(uid),
            # On a team I lead (or me).
            "onMyTeam": uid == me.user_id or uid in my_team,
            # Can I give this person tasks?
            "assignable": uid == me.user_id or teams.can_manage(me.user_id, uid),
        }
        for p in people
    ]


@methods("GET", "POST")
def tasks(request: HttpRequest, app: str) -> HttpResponse:
    me = _me(request, app)
    teams = load(app)
    is_lead = teams.is_lead(me.user_id)
    if request.method == "POST":
        body = read_json(request, TaskBody)
        person = _assignee(app, teams, me, body.assignee_id)
        task = Task.objects.create(
            app=app,
            assignee_id=person.user_id,
            assignee_name=person.name,
            title=body.title,
            description=body.description,
            start_date=body.start_date,
            finish_date=body.finish_date,
            status=body.status,
            created_by_id=me.user_id,
            # A lead's own tasks, and ones they give their people, need no approval.
            approval="approved" if is_lead else "pending",
        )
        return ok({"id": str(task.id), "approval": task.approval}, status=201)
    rows = []
    for t in camel_all(_rows(app, request, teams, me).values(*FIELDS)):
        assignee = _who(t["assigneeId"])
        t["canEdit"] = _can_change(teams, me, assignee, _who(t["createdById"]))
        t["canDecide"] = _can_decide(teams, me, assignee)
        t["isMine"] = assignee == me.user_id
        del t["createdById"]
        if not is_lead:
            del t["assigneeId"], t["assigneeName"]
        rows.append(t)
    waiting = Task.objects.filter(app=app, approval="pending").values_list("assignee_id", flat=True)
    return ok(
        {
            "tasks": rows,
            "team": _team(app, teams, me),
            "me": me.user_id,
            "isLead": is_lead,
            # Only the console places people under leads here; Labs has teams on each project.
            "placements": app == "console",
            "canArrange": teams.can_arrange(me.user_id),
            # Waiting for *my* approval.
            "waiting": sum(1 for a in waiting if _can_decide(teams, me, _who(a))),
        }
    )


def _task(app: str, teams: Teams, me: Member, task_id: str) -> Task:
    task = Task.objects.filter(app=app, id=parse_uuid(task_id)).first()
    if task is None:
        raise not_found("That task")
    if not _can_change(teams, me, _who(task.assignee_id), _who(task.created_by_id)):
        raise ApiError(
            403, "forbidden", "Only the person it's for, whoever added it, or their lead can change it."
        )
    return task


@methods("POST")
def update(request: HttpRequest, app: str, task_id: str) -> HttpResponse:
    me = _me(request, app)
    teams = load(app)
    task = _task(app, teams, me, task_id)
    body = read_json(request, TaskBody)
    current = _who(task.assignee_id)
    if body.assignee_id in (None, current):
        # Staying with the same person, who may have left, and whose name a member isn't told.
        person = Member(current, task.assignee_name, "")
    else:
        person = _assignee(app, teams, me, body.assignee_id)
    # Unless the change comes from a lead who manages this person, changing what the task is
    # (not just its progress) asks their lead again.
    what = (person.user_id, body.title, body.description, body.start_date, body.finish_date)
    before = (current, task.title, task.description, task.start_date, task.finish_date)
    approval = task.approval
    trusted = _can_decide(teams, me, person.user_id)
    if not trusted and (what != before or approval == "declined"):
        approval = "pending"
    Task.objects.filter(id=task.id).update(
        approval=approval,
        assignee_id=person.user_id,
        assignee_name=person.name,
        title=body.title,
        description=body.description,
        start_date=body.start_date,
        finish_date=body.finish_date,
        status=body.status,
        updated_at=timezone.now(),
    )
    return ok({"ok": True})


class DecisionBody(BaseModel):
    outcome: Literal["approved", "declined"]


@methods("POST")
def decide(request: HttpRequest, app: str, task_id: str) -> HttpResponse:
    """Approve or decline a task: the person's own lead (or, in Labs, the owner)."""
    me = _me(request, app)
    teams = load(app)
    body = read_json(request, DecisionBody)
    task = Task.objects.filter(app=app, id=parse_uuid(task_id)).first()
    if task is None:
        raise not_found("That task")
    if not _can_decide(teams, me, _who(task.assignee_id)):
        raise ApiError(403, "forbidden", "Only this person's lead can approve their tasks.")
    Task.objects.filter(id=task.id).update(
        approval=body.outcome, decided_by_name=me.name, decided_at=timezone.now()
    )
    return ok({"ok": True})


@methods("POST")
def remove(request: HttpRequest, app: str, task_id: str) -> HttpResponse:
    me = _me(request, app)
    _task(app, load(app), me, task_id).delete()
    return ok({"ok": True})


APPROVAL_LABEL = {"pending": "Waiting for approval", "approved": "Approved", "declined": "Declined"}
STATUS_LABEL = {"not_started": "Not started", "in_progress": "In progress", "done": "Done"}


def _cell(value) -> str:
    text = "" if value is None else str(value)
    # A cell starting with these runs as a formula in Excel.
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


@methods("GET")
def download(request: HttpRequest, app: str) -> HttpResponse:
    me = _me(request, app)
    teams = load(app)
    is_lead = teams.is_lead(me.user_id)
    out = io.StringIO()
    writer = csv.writer(out)
    columns = ["Task", "Description", "Start date", "Finish date", "Status", "Approval"]
    writer.writerow(["Assigned to", *columns] if is_lead else columns)
    for t in _rows(app, request, teams, me).values(*FIELDS):
        writer.writerow(
            [
                *([_cell(t["assignee_name"])] if is_lead else []),
                _cell(t["title"]),
                _cell(t["description"]),
                t["start_date"].isoformat(),
                t["finish_date"].isoformat() if t["finish_date"] else "",
                STATUS_LABEL[t["status"]],
                APPROVAL_LABEL[t["approval"]],
            ]
        )
    # The byte-order mark tells Excel the file is UTF-8.
    response = HttpResponse("﻿" + out.getvalue(), content_type="text/csv; charset=utf-8")
    stamp = timezone.now().date().isoformat()
    response["Content-Disposition"] = f'attachment; filename="{app}-tasks-{stamp}.csv"'
    return response
