"""The team task sheet in both apps."""

import pytest

from core.models import Task
from labs.models import LabsMember, Settings

from .fakes import error_code, make_user, post, sign_in

pytestmark = pytest.mark.django_db


@pytest.fixture
def labs(auth):
    Settings.objects.update(allowed_email_domain="legendlabs.dev")
    make_user(auth, "owner@legendlabs.dev", labs="owner", two_step=True, name="Tobi Owner")
    make_user(auth, "dev@legendlabs.dev", labs="developer", name="Dami Dev")
    make_user(auth, "dev2@legendlabs.dev", labs="developer", name="Ola Other")
    return (
        sign_in("labs", "owner@legendlabs.dev"),
        sign_in("labs", "dev@legendlabs.dev"),
        sign_in("labs", "dev2@legendlabs.dev"),
    )


def uid(name: str) -> str:
    return str(LabsMember.objects.get(name=name).user_id)


def test_people_add_their_own_tasks_and_leads_add_anyones(labs):
    owner, dev, other = labs
    mine = {"title": "Build sign-in page", "description": "Email and password", "startDate": "2026-12-01"}
    assert post(dev, "/labs/tasks", mine).status_code == 201
    assert error_code(post(dev, "/labs/tasks", {**mine, "assigneeId": uid("Ola Other")})) == "forbidden"
    assert (
        error_code(post(dev, "/labs/tasks", {**mine, "startDate": "2026-12-05", "finishDate": "2026-12-01"}))
        == "invalid_input"
    )
    res = post(owner, "/labs/tasks", {**mine, "title": "Write tests", "assigneeId": uid("Ola Other")})
    assert res.status_code == 201

    assert dev.get("/labs/tasks").json()["isLead"] is False
    sheet = owner.get("/labs/tasks").json()
    assert {t["title"]: t["assigneeName"] for t in sheet["tasks"]} == {
        "Build sign-in page": "Dami Dev",
        "Write tests": "Ola Other",
    }
    assert sheet["isLead"] is True and len(sheet["team"]) == 3
    assert len(owner.get(f"/labs/tasks?member={uid('Ola Other')}").json()["tasks"]) == 1

    # Only the person, whoever added it, or a lead can change it.
    theirs = Task.objects.get(title="Write tests").id
    done = {**mine, "title": "Write tests", "status": "done", "finishDate": "2026-12-03"}
    assert error_code(post(dev, f"/labs/tasks/{theirs}", done)) == "forbidden"
    assert post(other, f"/labs/tasks/{theirs}", done).status_code == 200
    assert Task.objects.get(id=theirs).status == "done"
    assert error_code(post(dev, f"/labs/tasks/{theirs}/remove")) == "forbidden"
    assert post(owner, f"/labs/tasks/{theirs}/remove").status_code == 200
    # The console's sheet is separate.
    assert Task.objects.filter(app="console").count() == 0


def test_download_opens_in_excel_without_running_formulas(labs):
    owner, dev, _ = labs
    post(dev, "/labs/tasks", {"title": "=HYPERLINK(1)", "startDate": "2026-12-01", "status": "in_progress"})
    res = owner.get("/labs/tasks/download")
    assert res["Content-Type"].startswith("text/csv") and "labs-tasks-" in res["Content-Disposition"]
    text = res.content.decode("utf-8")
    expected_header = (
        "\ufeffAssigned to,Task,Priority,Project,Description,"
        "Start date,Finish date,Status,Approval,Review note"
    )
    assert text.startswith(expected_header)
    assert "Dami Dev,'=HYPERLINK(1),Normal,,,2026-12-01,,In progress,Waiting for approval," in text


def test_console_team_leads_manage_the_console_sheet(auth):
    make_user(auth, "lead@spsems.ng", console="team_lead", two_step=True, name="Lola Lead")
    make_user(auth, "help@spsems.ng", console="support", two_step=True, name="Sam Support")
    lead = sign_in("console", "lead@spsems.ng")
    helper = sign_in("console", "help@spsems.ng")
    help_id = helper.get("/console/tasks").json()["me"]
    body = {"title": "Answer tickets", "startDate": "2026-12-10", "assigneeId": help_id}
    assert post(lead, "/console/tasks", body).status_code == 201
    assert helper.get("/console/tasks").json()["tasks"][0]["isMine"] is True


def test_tasks_people_add_wait_for_a_lead(labs):
    owner, dev, _ = labs
    res = post(dev, "/labs/tasks", {"title": "Fix the menu", "startDate": "2026-12-01"})
    assert res.json()["approval"] == "pending"
    assert (
        post(
            owner, "/labs/tasks", {"title": "Plan", "startDate": "2026-12-01", "assigneeId": uid("Dami Dev")}
        ).json()["approval"]
        == "approved"
    )
    assert owner.get("/labs/tasks").json()["waiting"] == 1
    assert len(owner.get("/labs/tasks?approval=pending").json()["tasks"]) == 1

    mine = Task.objects.get(title="Fix the menu").id
    assert error_code(post(dev, f"/labs/tasks/{mine}/decision", {"outcome": "approved"})) == "forbidden"
    assert post(owner, f"/labs/tasks/{mine}/decision", {"outcome": "approved"}).status_code == 200
    task = Task.objects.get(id=mine)
    assert task.approval == "approved" and task.decided_by_name == "Tobi Owner"

    # Moving it along keeps the approval; changing what it is asks again.
    body = {"title": "Fix the menu", "startDate": "2026-12-01", "status": "in_progress"}
    post(dev, f"/labs/tasks/{mine}", body)
    assert Task.objects.get(id=mine).approval == "approved"
    post(dev, f"/labs/tasks/{mine}", {**body, "title": "Fix the menu and footer"})
    assert Task.objects.get(id=mine).approval == "pending"

    post(owner, f"/labs/tasks/{mine}/decision", {"outcome": "declined"})
    assert "Declined" in dev.get("/labs/tasks/download").content.decode()
    # Changing a declined task sends it back for approval.
    post(dev, f"/labs/tasks/{mine}", {**body, "description": "Smaller scope"})
    assert Task.objects.get(id=mine).approval == "pending"
