"""
Legend Labs ERP Phase 2 API views:
- Time Tracking & Weekly Timesheets (inline TaskSheet logging + lead/admin approval workflow)
- Resource Capacity & 8-Week Allocation Matrix (burnout & bench alerts + planned vs actual)
- Leave / PTO Requests (auto-deducted from weekly capacity on approval)
- Role-Aware Executive Overview Aggregator (/labs/erp/overview)
"""

from datetime import date, timedelta
from decimal import Decimal
from typing import Annotated, Any, Literal

from django.db import transaction
from django.db.models import Count, Sum
from django.http import HttpRequest, HttpResponse
from django.utils import timezone
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from pydantic.alias_generators import to_camel

from core import ratelimit
from core.http import ApiError, methods, not_found, ok, parse_slug, parse_uuid, read_json
from core.members import audit
from core.models import Task
from core.teams import load as load_teams
from labs.models import AccessRequest, Environment, LabsMember, Project
from labs.views import APP, my_project_ids, require_member

from .models import (
    Allocation,
    AssetLicense,
    Client,
    Contract,
    Deal,
    Invoice,
    LeaveRequest,
    Milestone,
    TimeEntry,
)

LeaveKindCode = Literal["annual", "sick", "unpaid", "public"]
ApprovalOutcome = Literal["approved", "declined"]

STANDARD_WEEK_HOURS = 40.0
HOURS_PER_LEAVE_DAY = 8.0


def _monday_of(d: date) -> date:
    return d - timedelta(days=d.weekday())


def _parse_date_param(raw: str | None, fallback: date) -> date:
    if not raw:
        return fallback
    try:
        return date.fromisoformat(raw.strip())
    except ValueError:
        raise ApiError(400, "invalid_input", "Use a YYYY-MM-DD date.") from None


def _weekdays_overlap(start_a: date, end_a: date, start_b: date, end_b: date) -> int:
    """Count Mon-Fri working days overlapping two inclusive date ranges."""
    lo = max(start_a, start_b)
    hi = min(end_a, end_b)
    if hi < lo:
        return 0
    days = 0
    cur = lo
    while cur <= hi:
        if cur.weekday() < 5:
            days += 1
        cur += timedelta(days=1)
    return days


def _is_manager(me) -> bool:
    return me.role in (LabsMember.Role.OWNER, LabsMember.Role.ADMIN)


def _can_approve_for(me, target_member_id: str, teams) -> bool:
    if _is_manager(me):
        return True
    return teams.is_lead(me.user_id) and teams.can_manage(me.user_id, target_member_id)


def _visible_projects(me) -> list[Project]:
    qs = Project.objects.select_related("client").order_by("name")
    if _is_manager(me):
        return list(qs)
    ids = my_project_ids(me)
    return list(qs.filter(id__in=ids))


# ---- Timesheets ---------------------------------------------------------------------------------


class TimeEntryBody(BaseModel):
    project_id: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=63)]
    work_date: date
    hours: Annotated[Decimal, Field(gt=Decimal("0"), le=Decimal("24"))]
    billable: bool = True
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] = ""
    task_id: str | None = None
    milestone_id: str | None = None

    model_config = ConfigDict(alias_generator=to_camel)


class DecisionBody(BaseModel):
    outcome: ApprovalOutcome
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=400)] | None = None

    model_config = ConfigDict(alias_generator=to_camel)


def _serialize_time_entry(e: TimeEntry, me, teams) -> dict[str, Any]:
    member_uid = str(e.member_id)
    can_decide = _can_approve_for(me, member_uid, teams) and (
        _is_manager(me) or member_uid != me.user_id
    )
    can_edit = _is_manager(me) or (member_uid == me.user_id and e.approval != TimeEntry.Approval.APPROVED)
    return {
        "id": str(e.id),
        "memberId": member_uid,
        "memberName": e.member.name,
        "projectId": e.project_id,
        "projectName": e.project.name,
        "taskId": str(e.task_id) if e.task_id else None,
        "taskTitle": e.task.title if e.task else None,
        "milestoneId": str(e.milestone_id) if e.milestone_id else None,
        "milestoneTitle": e.milestone.title if e.milestone else None,
        "workDate": e.work_date.isoformat(),
        "hours": float(e.hours),
        "billable": e.billable,
        "note": e.note,
        "approval": e.approval,
        "approvedByName": e.approved_by_name,
        "approvedAt": e.approved_at,
        "decisionNote": e.decision_note,
        "isMine": member_uid == me.user_id,
        "canEdit": can_edit,
        "canDecide": can_decide,
    }


@methods("GET", "POST")
def timesheets_view(request: HttpRequest) -> HttpResponse:
    me = require_member(request)
    teams = load_teams(APP)
    is_mgr = _is_manager(me)
    is_lead = is_mgr or teams.is_lead(me.user_id)

    if request.method == "POST":
        ratelimit.hit("erp:time:write", me.user_id, limit=120, window_seconds=15 * 60)
        body = read_json(request, TimeEntryBody)
        slug = parse_slug(body.project_id)
        proj = Project.objects.filter(id=slug).first()
        if proj is None:
            raise not_found("That project")
        if not is_mgr and slug not in my_project_ids(me):
            raise ApiError(403, "forbidden", "You can only log time on projects you're assigned to.")

        task_obj = None
        if body.task_id:
            task_obj = Task.objects.filter(app=APP, id=parse_uuid(body.task_id)).first()
            if task_obj is None:
                raise ApiError(400, "invalid_input", "That task doesn't exist.")

        milestone_obj = None
        ms_raw = body.milestone_id
        if not ms_raw and task_obj and task_obj.ref_kind == "milestone" and task_obj.ref_id:
            ms_raw = task_obj.ref_id
        if ms_raw:
            milestone_obj = Milestone.objects.filter(id=parse_uuid(ms_raw), project=proj).first()

        # Check daily cap (<= 24h logged per day per person).
        existing_day = (
            TimeEntry.objects.filter(member_id=me.user_id, work_date=body.work_date).aggregate(
                s=Sum("hours")
            )["s"]
            or Decimal("0")
        )
        if existing_day + body.hours > Decimal("24"):
            day_str = body.work_date.isoformat()
            raise ApiError(
                400,
                "invalid_input",
                f"You already logged {float(existing_day):.2f}h on {day_str} (max 24h/day).",
            )

        approval = TimeEntry.Approval.APPROVED if is_mgr else TimeEntry.Approval.PENDING
        entry = TimeEntry.objects.create(
            member_id=me.user_id,
            project=proj,
            task=task_obj,
            milestone=milestone_obj,
            work_date=body.work_date,
            hours=body.hours,
            billable=body.billable,
            note=body.note,
            approval=approval,
            approved_by_id=me.user_id if is_mgr else None,
            approved_by_name=me.name if is_mgr else None,
            approved_at=timezone.now() if is_mgr else None,
        )
        audit(
            APP,
            me,
            f"Logged {float(entry.hours):g}h on {proj.name} ({body.work_date.isoformat()})",
        )
        return ok({"id": str(entry.id), "approval": entry.approval}, status=201)

    # GET weekly timesheets
    week_start = _monday_of(_parse_date_param(request.GET.get("week"), timezone.localdate()))
    week_end = week_start + timedelta(days=6)
    scope = (request.GET.get("scope") or ("all" if is_mgr else "mine")).strip().lower()

    qs = (
        TimeEntry.objects.select_related("member", "project", "task", "milestone")
        .filter(work_date__gte=week_start, work_date__lte=week_end)
        .order_by("-work_date", "-created_at")
    )

    if is_mgr:
        if scope == "mine":
            qs = qs.filter(member_id=me.user_id)
    elif is_lead:
        managed_ids = [me.user_id, *teams.team_of(me.user_id)]
        qs = (
            qs.filter(member_id=me.user_id)
            if scope == "mine"
            else qs.filter(member_id__in=managed_ids)
        )
    else:
        qs = qs.filter(member_id=me.user_id)

    member_filter = (request.GET.get("member") or "").strip()
    if member_filter and is_lead:
        qs = qs.filter(member_id=parse_uuid(member_filter))

    proj_filter = (request.GET.get("project") or "").strip()
    if proj_filter:
        qs = qs.filter(project_id=parse_slug(proj_filter))

    approval_filter = (request.GET.get("approval") or "").strip()
    if approval_filter in ("pending", "approved", "declined"):
        qs = qs.filter(approval=approval_filter)

    entries = list(qs)
    days = [(week_start + timedelta(days=i)).isoformat() for i in range(7)]
    daily_totals = {d: 0.0 for d in days}
    total_hours = 0.0
    billable_hours = 0.0
    pending_in_view = 0
    for e in entries:
        h = float(e.hours)
        total_hours += h
        if e.billable:
            billable_hours += h
        if e.approval == TimeEntry.Approval.PENDING:
            pending_in_view += 1
        dkey = e.work_date.isoformat()
        if dkey in daily_totals:
            daily_totals[dkey] = round(daily_totals[dkey] + h, 2)

    # All-time pending approval queue count for leads/managers (not limited to this week).
    pending_queue_qs = TimeEntry.objects.select_related(
        "member", "project", "task", "milestone"
    ).filter(approval=TimeEntry.Approval.PENDING)
    if is_mgr:
        pending_queue = list(pending_queue_qs.order_by("-work_date", "-created_at")[:50])
    elif is_lead:
        managed = teams.team_of(me.user_id)
        pending_queue = list(
            pending_queue_qs.filter(member_id__in=managed).order_by("-work_date", "-created_at")[:50]
        )
    else:
        pending_queue = []

    projects = [{"id": p.id, "name": p.name} for p in _visible_projects(me)]
    members_out: list[dict[str, str]] = []
    if is_mgr:
        members_out = [
            {"id": str(uid), "name": name}
            for uid, name in LabsMember.objects.order_by("name").values_list("user_id", "name")
        ]
    elif is_lead:
        ids = [me.user_id, *teams.team_of(me.user_id)]
        members_out = [
            {"id": str(uid), "name": name}
            for uid, name in LabsMember.objects.filter(user_id__in=ids)
            .order_by("name")
            .values_list("user_id", "name")
        ]

    return ok(
        {
            "weekStart": week_start.isoformat(),
            "weekEnd": week_end.isoformat(),
            "days": days,
            "isLead": is_lead,
            "canManage": is_mgr,
            "meId": me.user_id,
            "entries": [_serialize_time_entry(e, me, teams) for e in entries],
            "pendingQueue": [_serialize_time_entry(e, me, teams) for e in pending_queue],
            "summary": {
                "totalHours": round(total_hours, 2),
                "billableHours": round(billable_hours, 2),
                "nonBillableHours": round(total_hours - billable_hours, 2),
                "billablePct": round((billable_hours / total_hours) * 100) if total_hours > 0 else 0,
                "pendingCount": pending_in_view,
                "pendingApprovals": len(pending_queue),
                "dailyTotals": daily_totals,
            },
            "projects": projects,
            "members": members_out,
        }
    )


@methods("POST")
def update_time_entry(request: HttpRequest, entry_id: str) -> HttpResponse:
    me = require_member(request)
    entry = TimeEntry.objects.select_related("project").filter(id=parse_uuid(entry_id)).first()
    if entry is None:
        raise not_found("That time entry")
    is_mgr = _is_manager(me)
    if not is_mgr and str(entry.member_id) != me.user_id:
        raise ApiError(403, "forbidden", "You can only edit your own time entries.")
    if not is_mgr and entry.approval == TimeEntry.Approval.APPROVED:
        raise ApiError(403, "forbidden", "Approved time entries can only be adjusted by an owner or admin.")

    body = read_json(request, TimeEntryBody)
    slug = parse_slug(body.project_id)
    proj = Project.objects.filter(id=slug).first()
    if proj is None:
        raise not_found("That project")

    existing_other = (
        TimeEntry.objects.filter(member_id=entry.member_id, work_date=body.work_date)
        .exclude(id=entry.id)
        .aggregate(s=Sum("hours"))["s"]
        or Decimal("0")
    )
    if existing_other + body.hours > Decimal("24"):
        raise ApiError(400, "invalid_input", "Total logged hours for a single day cannot exceed 24h.")

    next_approval = entry.approval
    if not is_mgr and entry.approval == TimeEntry.Approval.DECLINED:
        next_approval = TimeEntry.Approval.PENDING

    TimeEntry.objects.filter(id=entry.id).update(
        project=proj,
        work_date=body.work_date,
        hours=body.hours,
        billable=body.billable,
        note=body.note,
        approval=next_approval,
        decision_note=None if next_approval == TimeEntry.Approval.PENDING else entry.decision_note,
        updated_at=timezone.now(),
    )
    audit(APP, me, f"Updated time entry ({float(body.hours):g}h on {proj.name})")
    return ok({"ok": True, "approval": next_approval})


@methods("POST")
def decide_time_entry(request: HttpRequest, entry_id: str) -> HttpResponse:
    me = require_member(request)
    teams = load_teams(APP)
    entry = TimeEntry.objects.select_related("member", "project").filter(id=parse_uuid(entry_id)).first()
    if entry is None:
        raise not_found("That time entry")
    member_uid = str(entry.member_id)
    if not _can_approve_for(me, member_uid, teams):
        raise ApiError(403, "forbidden", "Only a team lead, admin, or owner can approve time entries.")
    if not _is_manager(me) and member_uid == me.user_id:
        raise ApiError(403, "forbidden", "You can't approve your own time entries.")

    body = read_json(request, DecisionBody)
    TimeEntry.objects.filter(id=entry.id).update(
        approval=body.outcome,
        approved_by_id=me.user_id,
        approved_by_name=me.name,
        approved_at=timezone.now(),
        decision_note=body.note,
        updated_at=timezone.now(),
    )
    verb = "Approved" if body.outcome == "approved" else "Declined"
    audit(APP, me, f"{verb} {float(entry.hours):g}h for {entry.member.name} on {entry.project.name}")
    return ok({"ok": True, "approval": body.outcome})


@methods("POST")
def remove_time_entry(request: HttpRequest, entry_id: str) -> HttpResponse:
    me = require_member(request)
    entry = TimeEntry.objects.select_related("project").filter(id=parse_uuid(entry_id)).first()
    if entry is None:
        raise not_found("That time entry")
    is_mgr = _is_manager(me)
    if not is_mgr and str(entry.member_id) != me.user_id:
        raise ApiError(403, "forbidden", "You can only delete your own time entries.")
    if not is_mgr and entry.approval == TimeEntry.Approval.APPROVED:
        raise ApiError(403, "forbidden", "Approved time entries can only be deleted by an owner or admin.")
    hrs, pname = float(entry.hours), entry.project.name
    entry.delete()
    audit(APP, me, f"Deleted time entry ({hrs:g}h on {pname})")
    return ok({"ok": True})


# ---- Capacity & 8-Week Allocation Grid ----------------------------------------------------------


class AllocationBody(BaseModel):
    member_id: str
    project_id: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=63)]
    week_start: date
    planned_hours: Annotated[Decimal, Field(ge=Decimal("0"), le=Decimal("80"))]
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] = ""

    model_config = ConfigDict(alias_generator=to_camel)


@methods("GET")
def capacity_view(request: HttpRequest) -> HttpResponse:
    me = require_member(request)
    teams = load_teams(APP)
    is_mgr = _is_manager(me)
    is_lead = is_mgr or teams.is_lead(me.user_id)

    start_week = _monday_of(_parse_date_param(request.GET.get("start"), timezone.localdate()))
    try:
        weeks_count = max(4, min(12, int(request.GET.get("weeks") or 8)))
    except ValueError:
        weeks_count = 8
    weeks = [start_week + timedelta(days=7 * i) for i in range(weeks_count)]
    horizon_end = weeks[-1] + timedelta(days=6)

    if is_mgr:
        members = list(LabsMember.objects.order_by("name"))
    elif is_lead:
        ids = [me.user_id, *teams.team_of(me.user_id)]
        members = list(LabsMember.objects.filter(user_id__in=ids).order_by("name"))
    else:
        members = list(LabsMember.objects.filter(user_id=me.user_id))

    member_ids = [m.user_id for m in members]

    allocs = list(
        Allocation.objects.select_related("project")
        .filter(member_id__in=member_ids, week_start__gte=start_week, week_start__lte=weeks[-1])
        .order_by("project__name")
    )
    actual_entries = list(
        TimeEntry.objects.filter(
            member_id__in=member_ids, work_date__gte=start_week, work_date__lte=horizon_end
        ).values_list("member_id", "work_date", "hours")
    )
    leaves = list(
        LeaveRequest.objects.select_related("member")
        .filter(member_id__in=member_ids)
        .order_by("-start_date", "-created_at")
    )

    alloc_map: dict[tuple[str, date], list[dict[str, Any]]] = {}
    for a in allocs:
        key = (str(a.member_id), a.week_start)
        alloc_map.setdefault(key, []).append(
            {
                "id": str(a.id),
                "projectId": a.project_id,
                "projectName": a.project.name,
                "plannedHours": float(a.planned_hours),
                "note": a.note,
            }
        )

    actual_map: dict[tuple[str, date], float] = {}
    for mid, wdate, hrs in actual_entries:
        wk = _monday_of(wdate)
        key = (str(mid), wk)
        actual_map[key] = round(actual_map.get(key, 0.0) + float(hrs), 2)

    approved_leaves_by_member: dict[str, list[LeaveRequest]] = {}
    for lv in leaves:
        if lv.status == LeaveRequest.Status.APPROVED:
            approved_leaves_by_member.setdefault(str(lv.member_id), []).append(lv)

    rows = []
    overloaded_slots = 0
    bench_slots = 0
    util_samples: list[float] = []

    for m in members:
        mid = str(m.user_id)
        m_leaves = approved_leaves_by_member.get(mid, [])
        week_cells = []
        for wk in weeks:
            wk_end = wk + timedelta(days=6)
            leave_days = 0
            for lv in m_leaves:
                leave_days += _weekdays_overlap(wk, wk_end, lv.start_date, lv.end_date)
            leave_days = min(5, leave_days)
            available = max(0.0, STANDARD_WEEK_HOURS - leave_days * HOURS_PER_LEAVE_DAY)
            items = alloc_map.get((mid, wk), [])
            planned = round(sum(i["plannedHours"] for i in items), 2)
            actual = actual_map.get((mid, wk), 0.0)
            if available == 0:
                state = "off"
                util = 0.0
            else:
                util = round((planned / available) * 100.0, 1)
                if planned > available or planned > STANDARD_WEEK_HOURS:
                    state = "overloaded"
                    overloaded_slots += 1
                elif planned < available * 0.5:
                    state = "bench"
                    bench_slots += 1
                else:
                    state = "balanced"
                if wk == weeks[0]:
                    util_samples.append(util)

            week_cells.append(
                {
                    "weekStart": wk.isoformat(),
                    "plannedHours": planned,
                    "actualHours": actual,
                    "leaveDays": leave_days,
                    "availableHours": available,
                    "utilizationPct": util,
                    "state": state,
                    "items": items,
                }
            )
        rows.append(
            {
                "memberId": mid,
                "name": m.name,
                "role": m.role,
                "isYou": mid == me.user_id,
                "weeks": week_cells,
            }
        )

    leave_out = [
        {
            "id": str(lv.id),
            "memberId": str(lv.member_id),
            "memberName": lv.member.name,
            "kind": lv.kind,
            "startDate": lv.start_date.isoformat(),
            "endDate": lv.end_date.isoformat(),
            "weekdays": _weekdays_overlap(lv.start_date, lv.end_date, lv.start_date, lv.end_date),
            "reason": lv.reason,
            "status": lv.status,
            "decidedByName": lv.decided_by_name,
            "decisionNote": lv.decision_note,
            "isMine": str(lv.member_id) == me.user_id,
            "canDecide": _can_approve_for(me, str(lv.member_id), teams)
            and (is_mgr or str(lv.member_id) != me.user_id),
            "canCancel": is_mgr
            or (str(lv.member_id) == me.user_id and lv.status == LeaveRequest.Status.WAITING),
        }
        for lv in leaves[:60]
    ]

    projects = [{"id": p.id, "name": p.name} for p in _visible_projects(me)]
    waiting_leave = sum(1 for lv in leaves if lv.status == LeaveRequest.Status.WAITING)

    return ok(
        {
            "startWeek": start_week.isoformat(),
            "weeks": [w.isoformat() for w in weeks],
            "canManage": is_mgr,
            "isLead": is_lead,
            "meId": me.user_id,
            "rows": rows,
            "projects": projects,
            "leaveRequests": leave_out,
            "summary": {
                "teamCount": len(members),
                "avgUtilizationPct": round(sum(util_samples) / len(util_samples)) if util_samples else 0,
                "overloadedSlots": overloaded_slots,
                "benchSlots": bench_slots,
                "waitingLeave": waiting_leave,
            },
        }
    )


@methods("POST")
def upsert_allocation(request: HttpRequest) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    ratelimit.hit("erp:alloc:write", me.user_id, limit=120, window_seconds=15 * 60)
    body = read_json(request, AllocationBody)
    member = LabsMember.objects.filter(user_id=parse_uuid(body.member_id)).first()
    if member is None:
        raise ApiError(400, "invalid_input", "That teammate doesn't exist.")
    slug = parse_slug(body.project_id)
    proj = Project.objects.filter(id=slug).first()
    if proj is None:
        raise not_found("That project")
    wk = _monday_of(body.week_start)

    with transaction.atomic():
        if body.planned_hours == 0:
            deleted, _ = Allocation.objects.filter(
                member=member, project=proj, week_start=wk
            ).delete()
            if deleted:
                audit(APP, me, f"Cleared {member.name}'s allocation on {proj.name} ({wk.isoformat()})")
            return ok({"ok": True, "removed": True})

        alloc, _ = Allocation.objects.update_or_create(
            member=member,
            project=proj,
            week_start=wk,
            defaults={
                "planned_hours": body.planned_hours,
                "note": body.note,
                "updated_by_id": me.user_id,
                "updated_at": timezone.now(),
            },
        )
    audit(
        APP,
        me,
        f"Allocated {member.name} {float(body.planned_hours):g}h on {proj.name} (week of {wk.isoformat()})",
    )
    return ok({"id": str(alloc.id), "weekStart": wk.isoformat()}, status=200)


# ---- Leave / PTO --------------------------------------------------------------------------------


class LeaveRequestBody(BaseModel):
    kind: LeaveKindCode = "annual"
    start_date: date
    end_date: date
    reason: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] = ""

    model_config = ConfigDict(alias_generator=to_camel)

    @model_validator(mode="after")
    def _dates(self):
        if self.end_date < self.start_date:
            raise ValueError("End date can't be before start date.")
        if (self.end_date - self.start_date).days > 60:
            raise ValueError("Single leave requests cannot exceed 60 days.")
        return self


@methods("POST")
def create_leave_request(request: HttpRequest) -> HttpResponse:
    me = require_member(request)
    ratelimit.hit("erp:leave:write", me.user_id, limit=20, window_seconds=15 * 60)
    body = read_json(request, LeaveRequestBody)
    is_owner = me.role == LabsMember.Role.OWNER
    status = LeaveRequest.Status.APPROVED if is_owner else LeaveRequest.Status.WAITING
    lv = LeaveRequest.objects.create(
        member_id=me.user_id,
        kind=body.kind,
        start_date=body.start_date,
        end_date=body.end_date,
        reason=body.reason,
        status=status,
        decided_by_id=me.user_id if is_owner else None,
        decided_by_name=me.name if is_owner else None,
        decided_at=timezone.now() if is_owner else None,
    )
    audit(
        APP,
        me,
        f"Requested {body.kind} leave ({body.start_date.isoformat()} to {body.end_date.isoformat()})",
    )
    return ok({"id": str(lv.id), "status": lv.status}, status=201)


@methods("POST")
def decide_leave_request(request: HttpRequest, leave_id: str) -> HttpResponse:
    me = require_member(request)
    teams = load_teams(APP)
    lv = LeaveRequest.objects.select_related("member").filter(id=parse_uuid(leave_id)).first()
    if lv is None:
        raise not_found("That leave request")
    member_uid = str(lv.member_id)
    if not _can_approve_for(me, member_uid, teams):
        raise ApiError(403, "forbidden", "Only a team lead, admin, or owner can decide leave requests.")
    if not _is_manager(me) and member_uid == me.user_id:
        raise ApiError(403, "forbidden", "You can't approve your own leave request.")

    body = read_json(request, DecisionBody)
    LeaveRequest.objects.filter(id=lv.id).update(
        status=body.outcome,
        decided_by_id=me.user_id,
        decided_by_name=me.name,
        decided_at=timezone.now(),
        decision_note=body.note,
        updated_at=timezone.now(),
    )
    verb = "Approved" if body.outcome == "approved" else "Declined"
    span = f"{lv.start_date.isoformat()} to {lv.end_date.isoformat()}"
    audit(APP, me, f"{verb} {lv.kind} leave for {lv.member.name} ({span})")
    return ok({"ok": True, "status": body.outcome})


@methods("POST")
def remove_leave_request(request: HttpRequest, leave_id: str) -> HttpResponse:
    me = require_member(request)
    lv = LeaveRequest.objects.select_related("member").filter(id=parse_uuid(leave_id)).first()
    if lv is None:
        raise not_found("That leave request")
    is_mgr = _is_manager(me)
    if not is_mgr and str(lv.member_id) != me.user_id:
        raise ApiError(403, "forbidden", "You can only cancel your own leave requests.")
    if not is_mgr and lv.status != LeaveRequest.Status.WAITING:
        raise ApiError(403, "forbidden", "Decided leave requests can only be cancelled by an owner or admin.")
    who = lv.member.name
    lv.delete()
    audit(APP, me, f"Cancelled leave request for {who}")
    return ok({"ok": True})


# ---- Role-Aware ERP Executive Overview ----------------------------------------------------------


@methods("GET")
def erp_overview(request: HttpRequest) -> HttpResponse:
    """
    Aggregated command-deck snapshot for Legend Labs /overview.
    - Every member receives their own weekly time/capacity summary, open tasks, and accessible projects.
    - Owner & Admin additionally receive Commercial KPIs, Team Capacity health, and unified Approvals.
    - Developers receive null for commercial/team-wide sections (strict RBAC).
    """
    me = require_member(request)
    teams = load_teams(APP)
    is_mgr = _is_manager(me)
    is_lead = is_mgr or teams.is_lead(me.user_id)
    today = timezone.localdate()
    week_start = _monday_of(today)
    week_end = week_start + timedelta(days=6)

    # Personal weekly time & capacity
    my_entries = list(
        TimeEntry.objects.filter(member_id=me.user_id, work_date__gte=week_start, work_date__lte=week_end)
    )
    my_logged = round(sum(float(e.hours) for e in my_entries), 2)
    my_billable = round(sum(float(e.hours) for e in my_entries if e.billable), 2)
    my_pending = sum(1 for e in my_entries if e.approval == TimeEntry.Approval.PENDING)
    my_planned = float(
        Allocation.objects.filter(member_id=me.user_id, week_start=week_start).aggregate(
            s=Sum("planned_hours")
        )["s"]
        or 0
    )
    my_next_leave = (
        LeaveRequest.objects.filter(
            member_id=me.user_id,
            status__in=[LeaveRequest.Status.WAITING, LeaveRequest.Status.APPROVED],
            end_date__gte=today,
        )
        .order_by("start_date")
        .first()
    )

    # Personal open tasks
    my_tasks_qs = Task.objects.filter(app=APP, assignee_id=me.user_id).exclude(status="done")
    my_tasks = list(my_tasks_qs.order_by("finish_date", "-start_date")[:8])
    my_open_count = my_tasks_qs.count()
    my_overdue_count = my_tasks_qs.filter(finish_date__lt=today).count()
    my_due_today_count = my_tasks_qs.filter(finish_date=today).count()

    # Accessible projects with live health & open tasks
    vis_projects = _visible_projects(me)
    vis_ids = [p.id for p in vis_projects]
    env_stats: dict[str, list[bool]] = {}
    for pid, healthy in Environment.objects.filter(project_id__in=vis_ids).values_list(
        "project_id", "healthy"
    ):
        env_stats.setdefault(pid, []).append(bool(healthy))

    task_counts: dict[str, int] = {
        row["project_id"]: int(row["c"])
        for row in Task.objects.filter(app=APP, project_id__in=vis_ids)
        .exclude(status="done")
        .values("project_id")
        .annotate(c=Count("id"))
    }
    next_ms_by_proj: dict[str, dict[str, Any]] = {}
    for m in (
        Milestone.objects.filter(project_id__in=vis_ids)
        .exclude(status__in=["approved", "invoiced"])
        .order_by("due_date", "position")
    ):
        if m.project_id not in next_ms_by_proj:
            next_ms_by_proj[m.project_id] = {
                "title": m.title,
                "dueDate": m.due_date.isoformat() if m.due_date else None,
                "status": m.status,
            }

    projects_out = [
        {
            "id": p.id,
            "name": p.name,
            "stage": p.stage,
            "clientId": str(p.client_id) if (is_mgr and p.client_id) else None,
            "clientName": p.client.name if (is_mgr and p.client) else None,
            "targetLaunchDate": p.target_launch_date.isoformat() if p.target_launch_date else None,
            "healthyEnvs": sum(1 for ok_flag in env_stats.get(p.id, []) if ok_flag),
            "totalEnvs": len(env_stats.get(p.id, [])),
            "openTasks": task_counts.get(p.id, 0),
            "nextMilestone": next_ms_by_proj.get(p.id),
        }
        for p in vis_projects[:10]
    ]

    # Approvals queue (for leads & managers)
    pending_timesheets = 0
    pending_leave = 0
    pending_access = 0
    pending_tasks = 0
    if is_mgr:
        pending_timesheets = TimeEntry.objects.filter(approval=TimeEntry.Approval.PENDING).count()
        pending_leave = LeaveRequest.objects.filter(status=LeaveRequest.Status.WAITING).count()
        pending_access = AccessRequest.objects.filter(status=AccessRequest.Status.WAITING).count()
        pending_tasks = Task.objects.filter(app=APP, approval="pending").count()
    elif is_lead:
        managed = teams.team_of(me.user_id)
        pending_timesheets = TimeEntry.objects.filter(
            approval=TimeEntry.Approval.PENDING, member_id__in=managed
        ).count()
        pending_leave = LeaveRequest.objects.filter(
            status=LeaveRequest.Status.WAITING, member_id__in=managed
        ).count()
        pending_tasks = Task.objects.filter(app=APP, approval="pending", assignee_id__in=managed).count()

    commercial_out = None
    capacity_out = None

    if is_mgr:
        total_clients = Client.objects.count()
        active_clients = Client.objects.filter(
            status__in=[Client.Status.ACTIVE, Client.Status.RETAINER]
        ).count()
        open_deals = list(Deal.objects.exclude(stage__in=[Deal.Stage.WON, Deal.Stage.LOST]))
        open_by_cur: dict[str, int] = {}
        weighted_by_cur: dict[str, int] = {}
        for d in open_deals:
            val = int(d.estimated_value_minor)
            open_by_cur[d.currency] = open_by_cur.get(d.currency, 0) + val
            weighted_by_cur[d.currency] = weighted_by_cur.get(d.currency, 0) + round(
                val * (d.probability / 100.0)
            )
        active_contracts = Contract.objects.filter(status=Contract.Status.ACTIVE).count()
        upcoming_ms = [
            {
                "id": str(m.id),
                "projectId": m.project_id,
                "projectName": m.project.name,
                "title": m.title,
                "dueDate": m.due_date.isoformat() if m.due_date else None,
                "amountMinor": int(m.amount_minor),
                "currency": m.currency,
                "status": m.status,
            }
            for m in Milestone.objects.select_related("project")
            .exclude(status__in=["approved", "invoiced"])
            .order_by("due_date", "position")[:6]
        ]
        commercial_out = {
            "totalClients": total_clients,
            "activeClients": active_clients,
            "openDealsCount": len(open_deals),
            "openPipelineByCurrency": open_by_cur,
            "weightedPipelineByCurrency": weighted_by_cur,
            "activeContracts": active_contracts,
            "upcomingMilestones": upcoming_ms,
        }

        # Current-week team capacity pulse
        all_members = list(LabsMember.objects.order_by("name"))
        week_allocs: dict[str, float] = {}
        for mid, hrs in Allocation.objects.filter(week_start=week_start).values_list(
            "member_id", "planned_hours"
        ):
            k = str(mid)
            week_allocs[k] = round(week_allocs.get(k, 0.0) + float(hrs), 2)

        week_leaves = list(
            LeaveRequest.objects.select_related("member").filter(
                status=LeaveRequest.Status.APPROVED,
                start_date__lte=week_end,
                end_date__gte=week_start,
            )
        )
        leave_days_by_member: dict[str, int] = {}
        on_leave_names: list[str] = []
        for lv in week_leaves:
            k = str(lv.member_id)
            days_off = _weekdays_overlap(week_start, week_end, lv.start_date, lv.end_date)
            leave_days_by_member[k] = min(5, leave_days_by_member.get(k, 0) + days_off)
            if lv.member.name not in on_leave_names:
                on_leave_names.append(lv.member.name)

        overloaded = 0
        bench = 0
        utils: list[float] = []
        for m in all_members:
            k = str(m.user_id)
            avail = max(0.0, STANDARD_WEEK_HOURS - leave_days_by_member.get(k, 0) * HOURS_PER_LEAVE_DAY)
            planned = week_allocs.get(k, 0.0)
            if avail > 0:
                utils.append((planned / avail) * 100.0)
                if planned > avail or planned > STANDARD_WEEK_HOURS:
                    overloaded += 1
                elif planned < avail * 0.5:
                    bench += 1

        team_logged_week = float(
            TimeEntry.objects.filter(work_date__gte=week_start, work_date__lte=week_end).aggregate(
                s=Sum("hours")
            )["s"]
            or 0
        )
        team_billable_week = float(
            TimeEntry.objects.filter(
                work_date__gte=week_start, work_date__lte=week_end, billable=True
            ).aggregate(s=Sum("hours"))["s"]
            or 0
        )

        capacity_out = {
            "teamCount": len(all_members),
            "avgUtilizationPct": round(sum(utils) / len(utils)) if utils else 0,
            "overloadedCount": overloaded,
            "benchCount": bench,
            "onLeaveThisWeek": on_leave_names,
            "teamLoggedWeek": round(team_logged_week, 2),
            "teamBillableWeek": round(team_billable_week, 2),
        }

    finance_out = None
    if me.role in (LabsMember.Role.OWNER, LabsMember.Role.FINANCE):
        inv_rows = list(Invoice.objects.exclude(status=Invoice.Status.VOID))
        overdue_inv = 0
        outstanding_cur: dict[str, int] = {}
        collected_cur: dict[str, int] = {}
        for inv in inv_rows:
            collected_cur[inv.currency] = collected_cur.get(inv.currency, 0) + int(inv.paid_minor)
            if inv.status in (Invoice.Status.SENT, Invoice.Status.PART_PAID) and inv.due_date < today:
                overdue_inv += 1
            if inv.status != Invoice.Status.DRAFT:
                bal = max(0, int(inv.total_minor) - int(inv.paid_minor))
                if bal > 0:
                    outstanding_cur[inv.currency] = outstanding_cur.get(inv.currency, 0) + bal
        finance_out = {
            "overdueInvoices": overdue_inv,
            "outstandingByCurrency": outstanding_cur,
            "collectedByCurrency": collected_cur,
        }

    expiring_assets = 0
    if me.role in (LabsMember.Role.OWNER, LabsMember.Role.ADMIN, LabsMember.Role.FINANCE):
        expiring_assets = AssetLicense.objects.filter(
            status=AssetLicense.Status.ACTIVE,
            renewal_date__isnull=False,
            renewal_date__lte=today + timedelta(days=30),
        ).count()

    return ok(
        {
            "canManage": is_mgr,
            "canFinance": me.role in (LabsMember.Role.OWNER, LabsMember.Role.FINANCE),
            "isLead": is_lead,
            "expiringAssets": expiring_assets,
            "weekStart": week_start.isoformat(),
            "myWeek": {
                "loggedHours": my_logged,
                "billableHours": my_billable,
                "pendingCount": my_pending,
                "plannedHours": round(my_planned, 2),
                "upcomingLeave": (
                    {
                        "kind": my_next_leave.kind,
                        "startDate": my_next_leave.start_date.isoformat(),
                        "endDate": my_next_leave.end_date.isoformat(),
                        "status": my_next_leave.status,
                    }
                    if my_next_leave
                    else None
                ),
            },
            "myTasks": {
                "openCount": my_open_count,
                "overdueCount": my_overdue_count,
                "dueTodayCount": my_due_today_count,
                "items": [
                    {
                        "id": str(t.id),
                        "title": t.title,
                        "priority": t.priority,
                        "status": t.status,
                        "finishDate": t.finish_date.isoformat() if t.finish_date else None,
                        "projectId": t.project_id,
                    }
                    for t in my_tasks
                ],
            },
            "projects": projects_out,
            "approvals": {
                "pendingTimesheets": pending_timesheets,
                "pendingLeave": pending_leave,
                "pendingAccessRequests": pending_access,
                "pendingTasks": pending_tasks,
                "total": pending_timesheets + pending_leave + pending_access + pending_tasks,
            },
            "commercial": commercial_out,
            "capacity": capacity_out,
            "finance": finance_out,
        }
    )
