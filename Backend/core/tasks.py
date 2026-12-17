"""
The team task sheet, in either app: task, description, who, start and finish dates, status.
Mounted at /labs/tasks and /console/tasks. Download gives a CSV file that opens in Excel.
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

# Who can add and change anyone's tasks; everyone else only their own.
LEADS = {"labs": ("owner", "admin"), "console": ("team_lead",)}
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


def _is_lead(app: str, me: Member) -> bool:
    return me.role in LEADS[app]


def _can_change(app: str, me: Member, task: Task) -> bool:
    return _is_lead(app, me) or me.user_id in (str(task.assignee_id), str(task.created_by_id))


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


def _assignee(app: str, me: Member, assignee_id: str | None) -> Member:
    if not assignee_id or assignee_id == me.user_id:
        return me
    if not _is_lead(app, me):
        raise ApiError(403, "forbidden", "You can only add tasks for yourself.")
    person = find_member(app, str(parse_uuid(assignee_id)))
    if person is None:
        raise ApiError(400, "invalid_input", "That person isn't on the team.")
    return person


def _rows(app: str, request: HttpRequest):
    rows = Task.objects.filter(app=app)
    who = request.GET.get("member")
    if who:
        rows = rows.filter(assignee_id=parse_uuid(who))
    if request.GET.get("status") in ("not_started", "in_progress", "done"):
        rows = rows.filter(status=request.GET["status"])
    if request.GET.get("approval") in ("pending", "approved", "declined"):
        rows = rows.filter(approval=request.GET["approval"])
    q = request.GET.get("q", "").strip()[:100]
    if q:
        rows = rows.filter(Q(title__icontains=q) | Q(description__icontains=q))
    return rows.order_by("-start_date", "assignee_name", "created_at")


@methods("GET", "POST")
def tasks(request: HttpRequest, app: str) -> HttpResponse:
    me = _me(request, app)
    if request.method == "POST":
        body = read_json(request, TaskBody)
        person = _assignee(app, me, body.assignee_id)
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
            # A lead's own or assigned tasks need no approval; everyone else's wait for a lead.
            approval="approved" if _is_lead(app, me) else "pending",
        )
        return ok({"id": str(task.id), "approval": task.approval}, status=201)
    team = _member_model(app).objects.order_by("name").values("user_id", "name")
    return ok(
        {
            "tasks": camel_all(_rows(app, request).values(*FIELDS)),
            "team": [{"id": str(m["user_id"]), "name": m["name"]} for m in team],
            "me": me.user_id,
            "isLead": _is_lead(app, me),
            "waiting": Task.objects.filter(app=app, approval="pending").count(),
        }
    )


def _task(app: str, me: Member, task_id: str) -> Task:
    task = Task.objects.filter(app=app, id=parse_uuid(task_id)).first()
    if task is None:
        raise not_found("That task")
    if not _can_change(app, me, task):
        raise ApiError(
            403, "forbidden", "Only the person it's for, whoever added it, or a lead can change it."
        )
    return task


@methods("POST")
def update(request: HttpRequest, app: str, task_id: str) -> HttpResponse:
    me = _me(request, app)
    task = _task(app, me, task_id)
    body = read_json(request, TaskBody)
    person = _assignee(app, me, body.assignee_id or str(task.assignee_id or me.user_id))
    # Someone who isn't a lead changing what the task is (not just its progress) asks again.
    what = (person.user_id, body.title, body.description, body.start_date, body.finish_date)
    before = (str(task.assignee_id), task.title, task.description, task.start_date, task.finish_date)
    approval = task.approval
    if not _is_lead(app, me) and (what != before or approval == "declined"):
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
    """Leads only: approve or decline a task someone added."""
    me = _me(request, app)
    if not _is_lead(app, me):
        raise ApiError(403, "forbidden", "Only a lead can approve tasks.")
    body = read_json(request, DecisionBody)
    task = Task.objects.filter(app=app, id=parse_uuid(task_id)).first()
    if task is None:
        raise not_found("That task")
    Task.objects.filter(id=task.id).update(
        approval=body.outcome, decided_by_name=me.name, decided_at=timezone.now()
    )
    return ok({"ok": True})


@methods("POST")
def remove(request: HttpRequest, app: str, task_id: str) -> HttpResponse:
    me = _me(request, app)
    _task(app, me, task_id).delete()
    return ok({"ok": True})


APPROVAL_LABEL = {"pending": "Waiting for approval", "approved": "Approved", "declined": "Declined"}
STATUS_LABEL = {"not_started": "Not started", "in_progress": "In progress", "done": "Done"}


def _cell(value) -> str:
    text = "" if value is None else str(value)
    # A cell starting with these runs as a formula in Excel.
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


@methods("GET")
def download(request: HttpRequest, app: str) -> HttpResponse:
    _me(request, app)
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["Team member", "Task", "Description", "Start date", "Finish date", "Status", "Approval"])
    for t in _rows(app, request).values(*FIELDS):
        writer.writerow(
            [
                _cell(t["assignee_name"]),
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
