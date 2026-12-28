"""ERP Phase 2 test suite: Timesheets, Capacity & 8-Week Allocation Matrix, Leave/PTO,
Executive Overview RBAC, and Phase 2 Supabase RLS lockdown.
"""

from datetime import date
from decimal import Decimal
from pathlib import Path

import pytest
from pydantic import ValidationError

from erp.models import Allocation, LeaveRequest, TimeEntry
from erp.phase2_views import (
    AllocationBody,
    LeaveRequestBody,
    TimeEntryBody,
    _monday_of,
    _weekdays_overlap,
)
from labs.models import Project, ProjectMember

from .fakes import error_code, make_user, post, sign_in

# ---------------------------------------------------------------------------
# Pure unit tests (run offline without Postgres)
# ---------------------------------------------------------------------------


def test_phase2_date_helpers_and_pydantic_validation():
    # Wednesday 2026-05-06 -> Monday 2026-05-04
    assert _monday_of(date(2026, 5, 6)) == date(2026, 5, 4)
    # Mon-Sun overlap with Thu-Tue -> Thu, Fri (2 weekdays in week 1)
    assert _weekdays_overlap(date(2026, 5, 4), date(2026, 5, 10), date(2026, 5, 7), date(2026, 5, 12)) == 2
    # Weekend-only leave has 0 working days
    assert _weekdays_overlap(date(2026, 5, 4), date(2026, 5, 10), date(2026, 5, 9), date(2026, 5, 10)) == 0

    t = TimeEntryBody(projectId="spsems", workDate="2026-05-06", hours="3.5", billable=True, note="API work")
    assert t.hours == Decimal("3.5")

    with pytest.raises(ValidationError):
        TimeEntryBody(projectId="spsems", workDate="2026-05-06", hours="0")

    with pytest.raises(ValidationError):
        TimeEntryBody(projectId="spsems", workDate="2026-05-06", hours="25")

    a = AllocationBody(
        memberId="11111111-1111-1111-1111-111111111111",
        projectId="spsems",
        weekStart="2026-05-04",
        plannedHours="32",
    )
    assert a.planned_hours == Decimal("32")

    with pytest.raises(ValidationError):
        AllocationBody(
            memberId="11111111-1111-1111-1111-111111111111",
            projectId="spsems",
            weekStart="2026-05-04",
            plannedHours="85",
        )

    lv = LeaveRequestBody(kind="annual", startDate="2026-05-11", endDate="2026-05-15", reason="Family trip")
    assert lv.kind == "annual"

    with pytest.raises(ValidationError):
        LeaveRequestBody(kind="annual", startDate="2026-05-15", endDate="2026-05-11")

    with pytest.raises(ValidationError):
        LeaveRequestBody(kind="annual", startDate="2026-01-01", endDate="2026-04-01")


def test_phase2_lockdown_migration_covers_all_phase2_tables():
    from erp.migrations import __path__ as mig_path

    lockdown_sql = (Path(mig_path[0]) / "0004_phase2_lockdown.py").read_text(encoding="utf-8")
    for model in (TimeEntry, Allocation, LeaveRequest):
        table = model._meta.db_table
        assert table in lockdown_sql, f"{table} missing from erp/migrations/0004_phase2_lockdown.py"


# ---------------------------------------------------------------------------
# Full Django DB + API RBAC & lifecycle tests
# ---------------------------------------------------------------------------


@pytest.mark.django_db
def test_phase2_timesheets_capacity_leave_and_overview_rbac(auth):
    make_user(auth, "owner@legendlabs.dev", labs="owner", two_step=True, name="Owner User")
    dev_user = make_user(auth, "dev@legendlabs.dev", labs="developer", two_step=True, name="Dev User")

    owner = sign_in("labs", "owner@legendlabs.dev")
    dev = sign_in("labs", "dev@legendlabs.dev")

    proj = Project.objects.create(id="alpha", name="Alpha Platform")
    ProjectMember.objects.create(project=proj, member_id=dev_user.id)

    # Developer logs 6h on Alpha -> pending approval.
    res = post(
        dev,
        "/labs/erp/timesheets",
        {"projectId": "alpha", "workDate": "2026-05-05", "hours": 6, "billable": True, "note": "Core work"},
    )
    assert res.status_code == 201
    entry_id = res.json()["id"]
    assert res.json()["approval"] == "pending"

    # Developer cannot approve own entry.
    assert (
        error_code(post(dev, f"/labs/erp/timesheets/{entry_id}/decide", {"outcome": "approved"}))
        == "forbidden"
    )

    # Owner approves it -> now developer cannot delete it.
    assert post(owner, f"/labs/erp/timesheets/{entry_id}/decide", {"outcome": "approved"}).status_code == 200
    assert error_code(post(dev, f"/labs/erp/timesheets/{entry_id}/remove")) == "forbidden"

    # Owner allocates 32h to dev for week of 2026-05-04.
    alloc = post(
        owner,
        "/labs/erp/allocations",
        {
            "memberId": str(dev_user.id),
            "projectId": "alpha",
            "weekStart": "2026-05-06",
            "plannedHours": 32,
        },
    )
    assert alloc.status_code == 200
    assert alloc.json()["weekStart"] == "2026-05-04"

    # Developer cannot write allocations.
    assert (
        error_code(
            post(
                dev,
                "/labs/erp/allocations",
                {
                    "memberId": str(dev_user.id),
                    "projectId": "alpha",
                    "weekStart": "2026-05-04",
                    "plannedHours": 10,
                },
            )
        )
        == "forbidden"
    )

    # Developer requests 2 days of annual leave in that same week -> Owner approves ->
    # available capacity drops from 40h to 24h, flipping 32h planned into "overloaded"!
    lv = post(
        dev,
        "/labs/erp/leave",
        {"kind": "annual", "startDate": "2026-05-07", "endDate": "2026-05-08", "reason": "Rest"},
    )
    assert lv.status_code == 201
    leave_id = lv.json()["id"]
    assert post(owner, f"/labs/erp/leave/{leave_id}/decide", {"outcome": "approved"}).status_code == 200

    cap = owner.get("/labs/erp/capacity?start=2026-05-04").json()
    dev_row = next(r for r in cap["rows"] if r["memberId"] == str(dev_user.id))
    wk0 = dev_row["weeks"][0]
    assert wk0["leaveDays"] == 2
    assert wk0["availableHours"] == 24.0
    assert wk0["plannedHours"] == 32.0
    assert wk0["actualHours"] == 6.0
    assert wk0["state"] == "overloaded"

    # Executive Overview RBAC: Owner sees commercial & capacity; Developer gets null for both.
    ov_owner = owner.get("/labs/erp/overview").json()
    assert ov_owner["canManage"] is True
    assert ov_owner["commercial"] is not None
    assert ov_owner["capacity"] is not None

    ov_dev = dev.get("/labs/erp/overview").json()
    assert ov_dev["canManage"] is False
    assert ov_dev["commercial"] is None
    assert ov_dev["capacity"] is None
