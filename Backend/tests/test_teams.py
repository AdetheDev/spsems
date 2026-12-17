"""Teams: each lead assigns and approves tasks for the people placed under them."""

import pytest

from console.models import ConsoleMember
from core.models import Task
from labs.models import LabsMember, Settings

from .fakes import error_code, make_user, post, sign_in

pytestmark = pytest.mark.django_db


@pytest.fixture
def team(auth):
    Settings.objects.update(allowed_email_domain="legendlabs.dev")
    people = [
        ("owner", "owner", "Tobi Owner", True),
        ("ade", "admin", "Ade Lead", True),
        ("bisi", "admin", "Bisi Lead", True),
        ("dami", "developer", "Dami Dev", False),
        ("ola", "developer", "Ola Dev", False),
    ]
    for key, role, name, two_step in people:
        make_user(auth, f"{key}@legendlabs.dev", labs=role, two_step=two_step, name=name)
    return {key: sign_in("labs", f"{key}@legendlabs.dev") for key, *_ in people}


def uid(name: str) -> str:
    return str(LabsMember.objects.get(name=name).user_id)


def task(**extra):
    return {"title": "Build the menu", "startDate": "2026-12-01", **extra}


def test_the_owner_arranges_the_teams(team):
    dami = uid("Dami Dev")
    assert (
        error_code(post(team["ade"], f"/labs/teams/{dami}/lead", {"leadId": uid("Ade Lead")})) == "forbidden"
    )
    assert post(team["owner"], f"/labs/teams/{dami}/lead", {"leadId": uid("Ade Lead")}).status_code == 200
    # Leads aren't placed under leads, and only leads lead.
    bad = post(team["owner"], f"/labs/teams/{uid('Bisi Lead')}/lead", {"leadId": uid("Ade Lead")})
    assert error_code(bad) == "invalid_input"
    assert (
        error_code(post(team["owner"], f"/labs/teams/{dami}/lead", {"leadId": uid("Ola Dev")}))
        == "invalid_input"
    )

    people = {p["name"]: p for p in team["ade"].get("/labs/tasks").json()["team"]}
    assert people["Dami Dev"]["leadId"] == uid("Ade Lead")
    assert people["Dami Dev"]["assignable"] and people["Ola Dev"]["assignable"]
    assert not people["Bisi Lead"]["assignable"]

    assert post(team["owner"], f"/labs/teams/{dami}/lead", {"leadId": None}).status_code == 200
    assert team["ade"].get("/labs/tasks").json()["team"][1]["leadId"] is None


def test_leads_assign_and_approve_only_for_their_own_people(team):
    dami, ola = uid("Dami Dev"), uid("Ola Dev")
    post(team["owner"], f"/labs/teams/{dami}/lead", {"leadId": uid("Ade Lead")})

    assert post(team["ade"], "/labs/tasks", task(assigneeId=dami)).json()["approval"] == "approved"
    assert error_code(post(team["bisi"], "/labs/tasks", task(assigneeId=dami))) == "forbidden"
    # Ola has no lead yet, so any lead can give them work.
    assert post(team["bisi"], "/labs/tasks", task(assigneeId=ola)).status_code == 201
    # The owner gives leads their work; leads don't give each other work.
    assert (
        post(team["owner"], "/labs/tasks", task(assigneeId=uid("Bisi Lead"))).json()["approval"] == "approved"
    )
    assert error_code(post(team["ade"], "/labs/tasks", task(assigneeId=uid("Bisi Lead")))) == "forbidden"

    mine = post(team["dami"], "/labs/tasks", task(title="Fix the footer")).json()
    assert mine["approval"] == "pending"
    assert team["ade"].get("/labs/tasks").json()["waiting"] == 1
    assert team["bisi"].get("/labs/tasks").json()["waiting"] == 0
    row = next(t for t in team["bisi"].get("/labs/tasks").json()["tasks"] if t["id"] == mine["id"])
    assert not row["canDecide"] and not row["canEdit"]
    assert (
        error_code(post(team["bisi"], f"/labs/tasks/{mine['id']}/decision", {"outcome": "approved"}))
        == "forbidden"
    )
    assert error_code(post(team["bisi"], f"/labs/tasks/{mine['id']}", task(title="Changed"))) == "forbidden"
    assert post(team["ade"], f"/labs/tasks/{mine['id']}/decision", {"outcome": "approved"}).status_code == 200
    # The owner can decide anyone's.
    assert (
        post(team["owner"], f"/labs/tasks/{mine['id']}/decision", {"outcome": "declined"}).status_code == 200
    )

    # "My team" shows a lead's own people and themselves.
    names = {t["assigneeName"] for t in team["ade"].get("/labs/tasks?member=team").json()["tasks"]}
    assert names == {"Dami Dev"}

    # If Ade steps down, Dami has no lead again and any lead can approve.
    LabsMember.objects.filter(user_id=uid("Ade Lead")).update(role="developer")
    assert Task.objects.get(id=mine["id"]).approval == "declined"
    assert (
        post(team["bisi"], f"/labs/tasks/{mine['id']}/decision", {"outcome": "approved"}).status_code == 200
    )


def test_the_labs_owner_also_runs_the_console_teams(auth):
    make_user(auth, "owner@spsems.ng", labs="owner", console="team_lead", two_step=True, name="Tobi Owner")
    make_user(auth, "lead@spsems.ng", console="team_lead", two_step=True, name="Lola Lead")
    make_user(auth, "lead2@spsems.ng", console="team_lead", two_step=True, name="Kemi Lead")
    make_user(auth, "help@spsems.ng", console="support", two_step=True, name="Sam Support")
    owner, lola, kemi = (sign_in("console", f"{e}@spsems.ng") for e in ("owner", "lead", "lead2"))
    cid = lambda name: str(ConsoleMember.objects.get(name=name).user_id)  # noqa: E731
    sam = cid("Sam Support")

    assert error_code(post(lola, f"/console/teams/{sam}/lead", {"leadId": cid("Lola Lead")})) == "forbidden"
    assert post(owner, f"/console/teams/{sam}/lead", {"leadId": cid("Lola Lead")}).status_code == 200
    assert lola.get("/console/tasks").json()["canArrange"] is False
    assert owner.get("/console/tasks").json()["canArrange"] is True
    assert post(lola, "/console/tasks", task(assigneeId=sam)).status_code == 201
    assert error_code(post(kemi, "/console/tasks", task(assigneeId=sam))) == "forbidden"
    assert error_code(post(lola, "/console/tasks", task(assigneeId=cid("Kemi Lead")))) == "forbidden"

    # With the owner off the console team, its team leads arrange the teams themselves.
    ConsoleMember.objects.filter(name="Tobi Owner").delete()
    assert post(kemi, f"/console/teams/{sam}/lead", {"leadId": cid("Kemi Lead")}).status_code == 200
    assert post(lola, "/console/tasks", task(assigneeId=cid("Kemi Lead"))).status_code == 201
