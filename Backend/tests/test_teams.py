"""The console's teams: people are placed under a lead. Labs has teams per project: test_labs_teams.py."""

import pytest

from console.models import ConsoleMember

from .fakes import error_code, make_user, post, sign_in

pytestmark = pytest.mark.django_db


def task(**extra):
    return {"title": "Build the menu", "startDate": "2026-12-01", **extra}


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

    # Sam sees the tasks, but not whose they are.
    row = sign_in("console", "help@spsems.ng").get("/console/tasks").json()["tasks"][0]
    assert row["isMine"] is True and "assigneeName" not in row

    # With the owner off the console team, its team leads arrange the teams themselves.
    ConsoleMember.objects.filter(name="Tobi Owner").delete()
    assert post(kemi, f"/console/teams/{sam}/lead", {"leadId": cid("Kemi Lead")}).status_code == 200
    assert post(lola, "/console/tasks", task(assigneeId=cid("Kemi Lead"))).status_code == 201
