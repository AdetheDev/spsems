"""
The team task sheet across every console (Legend Labs, SPSEMS Console, and future consoles):
task, priority, description, who, start/finish dates, status, approval (+ review note), optional
linked project/support/institution reference, bulk approval, audit logging, and Excel CSV export.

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
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from pydantic.alias_generators import to_camel

from .http import ApiError, camel_all, methods, not_found, ok, parse_uuid, read_json
from .members import Member, _member_model, audit, find_member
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
    "priority",
    "approval",
    "decided_by_name",
    "decided_at",
    "decision_note",
    "project_id",
    "ref_kind",
    "ref_id",
    "ref_label",
    "created_by_id",
)

VALID_PRIORITIES = ("low", "normal", "high", "urgent")
VALID_REF_KINDS = ("support", "institution", "project", "milestone")


def _who(task_assignee) -> str | None:
    return str(task_assignee) if task_assignee else None


def _can_change(teams: Teams, me: Member, assignee: str | None, created_by: str | None) -> bool:
    """The person it's for, whoever added it, or a lead who manages that person."""
    return me.user_id in (assignee, created_by) or teams.can_manage(me.user_id, assignee)


def _can_decide(teams: Teams, me: Member, assignee: str | None) -> bool:
    return teams.is_lead(me.user_id) and teams.can_manage(me.user_id, assignee)


def _labs_projects() -> list[dict[str, str]]:
    from labs.models import Project

    return list(Project.objects.order_by("name").values("id", "name"))


def _clean_project_id(app: str, project_id: str | None) -> str | None:
    if app != "labs" or not project_id:
        return None
    from labs.models import Project

    slug = project_id.strip().lower()
    if not slug:
        return None
    if not Project.objects.filter(id=slug).exists():
        raise ApiError(400, "invalid_input", "That project doesn't exist.")
    return slug


class TaskBody(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""
    start_date: date
    finish_date: date | None = None
    status: Literal["not_started", "in_progress", "done"] = "not_started"
    priority: Literal["low", "normal", "high", "urgent"] = "normal"
    # Leads only: someone else on the team. Left out, the task is yours.
    assignee_id: str | None = None
    # Labs optional project link.
    project_id: Annotated[str, StringConstraints(strip_whitespace=True, max_length=64)] | None = None
    # Optional cross-entity reference (e.g. support ticket, institution, or project milestone).
    ref_kind: Literal["support", "institution", "project", "milestone"] | None = None
    ref_id: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] | None = None
    ref_label: Annotated[str, StringConstraints(strip_whitespace=True, max_length=160)] | None = None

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
    if request.GET.get("priority") in VALID_PRIORITIES:
        rows = rows.filter(priority=request.GET["priority"])
    if request.GET.get("approval") in ("pending", "approved", "declined"):
        rows = rows.filter(approval=request.GET["approval"])
    project = (request.GET.get("project") or "").strip().lower()
    if project:
        rows = rows.filter(project_id=project)
    q = request.GET.get("q", "").strip()[:100]
    if q:
        rows = rows.filter(Q(title__icontains=q) | Q(description__icontains=q) | Q(ref_label__icontains=q))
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
        project_id = _clean_project_id(app, body.project_id)
        ref_kind = body.ref_kind if body.ref_kind in VALID_REF_KINDS and body.ref_id else None
        ref_id = body.ref_id if ref_kind else None
        ref_label = (body.ref_label or None) if ref_kind else None
        task = Task.objects.create(
            app=app,
            assignee_id=person.user_id,
            assignee_name=person.name,
            title=body.title,
            description=body.description,
            start_date=body.start_date,
            finish_date=body.finish_date,
            status=body.status,
            priority=body.priority,
            project_id=project_id,
            ref_kind=ref_kind,
            ref_id=ref_id,
            ref_label=ref_label,
            created_by_id=me.user_id,
            # A lead's own tasks, and ones they give their people, need no approval.
            approval="approved" if is_lead else "pending",
        )
        if person.user_id == me.user_id:
            audit(app, me, f'Added task "{task.title}"', subject=task.title)
        else:
            audit(app, me, f'Assigned task "{task.title}" to {person.name}', subject=task.title)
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
            "projects": _labs_projects() if app == "labs" else [],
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
    project_id = (
        _clean_project_id(app, body.project_id) if "project_id" in body.model_fields_set else task.project_id
    )
    # Unless the change comes from a lead who manages this person, changing what the task is
    # (not just its progress) asks their lead again.
    what = (
        person.user_id,
        body.title,
        body.description,
        body.start_date,
        body.finish_date,
        body.priority,
        project_id,
    )
    before = (
        current,
        task.title,
        task.description,
        task.start_date,
        task.finish_date,
        task.priority,
        task.project_id,
    )
    approval = task.approval
    decision_note = task.decision_note
    trusted = _can_decide(teams, me, person.user_id)
    if not trusted and (what != before or approval == "declined"):
        approval = "pending"
        decision_note = None
    update_fields: dict = {
        "approval": approval,
        "decision_note": decision_note,
        "assignee_id": person.user_id,
        "assignee_name": person.name,
        "title": body.title,
        "description": body.description,
        "start_date": body.start_date,
        "finish_date": body.finish_date,
        "status": body.status,
        "priority": body.priority,
        "project_id": project_id,
        "updated_at": timezone.now(),
    }
    if "ref_kind" in body.model_fields_set:
        update_fields["ref_kind"] = body.ref_kind
    if "ref_id" in body.model_fields_set:
        update_fields["ref_id"] = body.ref_id
    if "ref_label" in body.model_fields_set:
        update_fields["ref_label"] = body.ref_label
    if person.user_id != current:
        # Record who reassigned it so the new assignee gets an immediate assignment notification.
        update_fields["created_by_id"] = me.user_id
    Task.objects.filter(id=task.id).update(**update_fields)
    if person.user_id != current:
        audit(app, me, f'Reassigned task "{body.title}" to {person.name}', subject=body.title)
    return ok({"ok": True, "approval": approval})


class DecisionBody(BaseModel):
    outcome: Literal["approved", "declined"]
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=400)] | None = None


@methods("POST")
def decide(request: HttpRequest, app: str, task_id: str) -> HttpResponse:
    """Approve or decline a task (with an optional review note)."""
    me = _me(request, app)
    teams = load(app)
    body = read_json(request, DecisionBody)
    task = Task.objects.filter(app=app, id=parse_uuid(task_id)).first()
    if task is None:
        raise not_found("That task")
    if not _can_decide(teams, me, _who(task.assignee_id)):
        raise ApiError(403, "forbidden", "Only this person's lead can approve their tasks.")
    note = body.note or None
    Task.objects.filter(id=task.id).update(
        approval=body.outcome,
        decided_by_name=me.name,
        decided_at=timezone.now(),
        decision_note=note,
        updated_at=timezone.now(),
    )
    verb = "Approved" if body.outcome == "approved" else "Declined"
    audit(app, me, f'{verb} task "{task.title}"', subject=task.title)
    return ok({"ok": True})


class BulkApproveBody(BaseModel):
    task_ids: list[str] | None = Field(default=None, max_length=200)
    model_config = ConfigDict(alias_generator=to_camel)


@methods("POST")
def approve_all(request: HttpRequest, app: str) -> HttpResponse:
    """Leads: bulk-approve all pending tasks they manage (or a selected subset)."""
    me = _me(request, app)
    teams = load(app)
    if not teams.is_lead(me.user_id):
        raise ApiError(403, "forbidden", "Only leads can approve tasks.")
    body = read_json(request, BulkApproveBody) if request.body else BulkApproveBody()
    qs = Task.objects.filter(app=app, approval="pending")
    if body.task_ids:
        qs = qs.filter(id__in=[parse_uuid(tid) for tid in body.task_ids])
    eligible_ids = [t.id for t in qs if _can_decide(teams, me, _who(t.assignee_id))]
    if not eligible_ids:
        return ok({"approved": 0})
    now = timezone.now()
    count = Task.objects.filter(id__in=eligible_ids).update(
        approval="approved",
        decided_by_name=me.name,
        decided_at=now,
        decision_note=None,
        updated_at=now,
    )
    audit(app, me, f"Bulk-approved {count} task{'s' if count != 1 else ''}")
    return ok({"approved": count})


@methods("POST")
def remove(request: HttpRequest, app: str, task_id: str) -> HttpResponse:
    me = _me(request, app)
    task = _task(app, load(app), me, task_id)
    title = task.title
    task.delete()
    audit(app, me, f'Deleted task "{title}"', subject=title)
    return ok({"ok": True})


APPROVAL_LABEL = {"pending": "Waiting for approval", "approved": "Approved", "declined": "Declined"}
STATUS_LABEL = {"not_started": "Not started", "in_progress": "In progress", "done": "Done"}
PRIORITY_LABEL = {"low": "Low", "normal": "Normal", "high": "High", "urgent": "Urgent"}


def _cell(value) -> str:
    text = "" if value is None else str(value)
    # A cell starting with these runs as a formula in Excel.
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


@methods("GET")
def download(request: HttpRequest, app: str) -> HttpResponse:
    me = _me(request, app)
    teams = load(app)
    is_lead = teams.is_lead(me.user_id)
    project_names = {p["id"]: p["name"] for p in _labs_projects()} if app == "labs" else {}
    out = io.StringIO()
    writer = csv.writer(out)
    columns = [
        "Task",
        "Priority",
        "Project" if app == "labs" else "Linked to",
        "Description",
        "Start date",
        "Finish date",
        "Status",
        "Approval",
        "Review note",
    ]
    writer.writerow(["Assigned to", *columns] if is_lead else columns)
    for t in _rows(app, request, teams, me).values(*FIELDS):
        link_col = (
            project_names.get(t["project_id"], t["project_id"] or "")
            if app == "labs"
            else (t["ref_label"] or "")
        )
        writer.writerow(
            [
                *([_cell(t["assignee_name"])] if is_lead else []),
                _cell(t["title"]),
                PRIORITY_LABEL.get(t["priority"], "Normal"),
                _cell(link_col),
                _cell(t["description"]),
                t["start_date"].isoformat(),
                t["finish_date"].isoformat() if t["finish_date"] else "",
                STATUS_LABEL[t["status"]],
                APPROVAL_LABEL[t["approval"]],
                _cell(t["decision_note"] or ""),
            ]
        )
    # The byte-order mark tells Excel the file is UTF-8.
    response = HttpResponse("﻿" + out.getvalue(), content_type="text/csv; charset=utf-8")
    stamp = timezone.now().date().isoformat()
    response["Content-Disposition"] = f'attachment; filename="{app}-tasks-{stamp}.csv"'
    return response
