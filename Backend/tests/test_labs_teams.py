"""Teams on each Labs project: who sets them up, picking your own, and what leading one allows."""

import pytest

from core.models import Task
from labs.models import LabsMember, Project, ProjectMember, Settings, Team, TeamMember

from .fakes import error_code, make_user, post, sign_in

pytestmark = pytest.mark.django_db


@pytest.fixture
def team(auth):
    Settings.objects.update(allowed_email_domain="legendlabs.dev")
    people = [
        ("owner", "owner", "Tobi Owner", True),
        ("ade", "admin", "Ade Admin", True),
        ("bisi", "developer", "Bisi Lead", False),
        ("dami", "developer", "Dami Dev", False),
        ("ola", "developer", "Ola Dev", False),
    ]
    for key, role, name, two_step in people:
        make_user(auth, f"{key}@legendlabs.dev", labs=role, two_step=two_step, name=name)
    Project.objects.create(id="shop", name="Shop")
    Project.objects.create(id="blog", name="Blog")
    return {key: sign_in("labs", f"{key}@legendlabs.dev") for key, *_ in people}


def uid(name: str) -> str:
    return str(LabsMember.objects.get(name=name).user_id)


def new_team(client, project: str, name: str) -> str:
    res = post(client, f"/labs/projects/{project}/teams", {"name": name})
    assert res.status_code == 201, res.content
    return res.json()["id"]


def put_on(client, team_id: str, name: str, lead=False):
    assert post(client, f"/labs/teams/{team_id}/people", {"userId": uid(name)}).status_code == 201
    if lead:
        res = post(client, f"/labs/teams/{team_id}/people/{uid(name)}/lead", {"isLead": True})
        assert res.status_code == 200


def task(**extra):
    return {"title": "Build the menu", "startDate": "2026-12-01", **extra}


def test_owners_and_admins_set_up_teams_per_project(team):
    design = new_team(team["owner"], "shop", "Design")
    new_team(team["ade"], "blog", "Design")  # the same name on another project is fine
    again = post(team["ade"], "/labs/projects/shop/teams", {"name": "design"})
    assert error_code(again) == "already_exists"

    # Anyone can be a lead, whatever their role, and people can be on several teams.
    backend = new_team(team["ade"], "shop", "Backend")
    put_on(team["ade"], design, "Bisi Lead", lead=True)
    put_on(team["owner"], backend, "Bisi Lead")
    assert ProjectMember.objects.filter(project_id="shop", member_id=uid("Bisi Lead")).count() == 1
    teams = {t["name"]: t["people"] for t in team["dami"].get("/labs/projects/shop").json()["teams"]}
    assert [(p["name"], p["isLead"]) for p in teams["Design"]] == [("Bisi Lead", True)]
    assert [(p["name"], p["isLead"]) for p in teams["Backend"]] == [("Bisi Lead", False)]

    assert post(team["ade"], f"/labs/teams/{backend}", {"name": "API"}).status_code == 200
    assert error_code(post(team["ade"], f"/labs/teams/{backend}", {"name": "Design"})) == "already_exists"

    # Leaving the project means leaving its teams.
    removed = post(team["owner"], f"/labs/projects/shop/people/{uid('Bisi Lead')}/remove")
    assert removed.status_code == 200 and TeamMember.objects.count() == 0
    assert post(team["owner"], f"/labs/teams/{backend}/remove").status_code == 200
    assert Team.objects.filter(project_id="shop").count() == 1


def test_developers_cannot_change_teams_even_the_ones_they_lead(team):
    design = new_team(team["owner"], "shop", "Design")
    put_on(team["owner"], design, "Bisi Lead", lead=True)
    put_on(team["owner"], design, "Dami Dev")
    dami, bisi = uid("Dami Dev"), team["bisi"]
    for url, body in [
        ("/labs/projects/shop/teams", {"name": "Mine"}),
        (f"/labs/teams/{design}", {"name": "Mine"}),
        (f"/labs/teams/{design}/remove", {}),
        (f"/labs/teams/{design}/people", {"userId": uid("Ola Dev")}),
        (f"/labs/teams/{design}/people/{dami}/lead", {"isLead": True}),
        (f"/labs/teams/{design}/people/{dami}/remove", {}),
    ]:
        assert error_code(post(bisi, url, body)) == "forbidden", url


def test_new_people_pick_their_own_teams_once(team):
    dami = team["dami"]
    ProjectMember.objects.create(project_id="shop", member_id=uid("Dami Dev"))
    # Nothing to pick from yet, so nothing is asked.
    assert dami.get("/labs/me").json()["chooseTeams"] is False

    design, backend = new_team(team["owner"], "shop", "Design"), new_team(team["owner"], "shop", "Backend")
    blog = new_team(team["owner"], "blog", "Writing")
    assert dami.get("/labs/me").json()["chooseTeams"] is True
    assert team["owner"].get("/labs/me").json()["chooseTeams"] is False
    # Ola isn't on any project, so there's nothing for them to choose.
    assert team["ola"].get("/labs/me").json()["chooseTeams"] is False

    projects = dami.get("/labs/teams/choices").json()["projects"]
    assert [(p["id"], [t["name"] for t in p["teams"]]) for p in projects] == [("shop", ["Backend", "Design"])]
    # Picking a team on a project they weren't given would let them onto that project.
    assert error_code(post(dami, "/labs/teams/mine", {"teamIds": [design, blog]})) == "invalid_input"
    assert error_code(post(dami, "/labs/teams/mine", {"teamIds": []})) == "invalid_input"
    assert TeamMember.objects.count() == 0

    assert post(dami, "/labs/teams/mine", {"teamIds": [design, backend]}).status_code == 201
    assert set(TeamMember.objects.values_list("team__name", "is_lead")) == {
        ("Design", False),
        ("Backend", False),
    }
    assert dami.get("/labs/me").json()["chooseTeams"] is False
    # Once: they can't hop between teams (and so leads) afterwards, even when taken off them all.
    TeamMember.objects.all().delete()
    assert error_code(post(dami, "/labs/teams/mine", {"teamIds": [design]})) == "already_chosen"


def test_team_leads_manage_only_the_people_on_their_teams(team):
    design, backend = new_team(team["owner"], "shop", "Design"), new_team(team["owner"], "shop", "Backend")
    put_on(team["owner"], design, "Bisi Lead", lead=True)
    put_on(team["owner"], design, "Dami Dev")
    put_on(team["owner"], backend, "Bisi Lead")
    put_on(team["owner"], backend, "Ola Dev")
    dami, ola = uid("Dami Dev"), uid("Ola Dev")

    given = post(team["bisi"], "/labs/tasks", task(assigneeId=dami))
    assert given.status_code == 201 and given.json()["approval"] == "approved"
    # On a team with them, but not leading it.
    assert error_code(post(team["bisi"], "/labs/tasks", task(assigneeId=ola))) == "forbidden"
    # Dami has a lead, so admins leave them to it; Ola hasn't. The owner manages everyone.
    assert error_code(post(team["ade"], "/labs/tasks", task(assigneeId=dami))) == "forbidden"
    assert post(team["ade"], "/labs/tasks", task(assigneeId=ola)).status_code == 201
    assert post(team["owner"], "/labs/tasks", task(assigneeId=dami)).status_code == 201

    mine = post(team["dami"], "/labs/tasks", task(title="Fix the footer")).json()
    assert mine["approval"] == "pending"
    sheet = team["bisi"].get("/labs/tasks").json()
    assert sheet["isLead"] and sheet["waiting"] == 1
    assert {p["name"] for p in sheet["team"] if p["onMyTeam"]} == {"Bisi Lead", "Dami Dev"}
    approve = f"/labs/tasks/{mine['id']}/decision"
    assert error_code(post(team["ola"], approve, {"outcome": "approved"})) == "forbidden"

    # A second lead, on another team, can approve too.
    put_on(team["owner"], backend, "Dami Dev")
    post(team["owner"], f"/labs/teams/{backend}/people/{ola}/lead", {"isLead": True})
    assert post(team["ola"], approve, {"outcome": "approved"}).status_code == 200

    # No longer a lead: no longer able to.
    post(team["owner"], f"/labs/teams/{design}/people/{uid('Bisi Lead')}/lead", {"isLead": False})
    assert team["bisi"].get("/labs/tasks").json()["isLead"] is False
    assert error_code(post(team["bisi"], approve, {"outcome": "declined"})) == "forbidden"


def test_only_leads_see_who_a_task_is_assigned_to(team):
    design = new_team(team["owner"], "shop", "Design")
    put_on(team["owner"], design, "Bisi Lead", lead=True)
    put_on(team["owner"], design, "Dami Dev")
    dami, ola = uid("Dami Dev"), uid("Ola Dev")
    post(team["owner"], "/labs/tasks", task(title="Dami's", assigneeId=dami))
    post(team["owner"], "/labs/tasks", task(title="Other", assigneeId=ola))

    for lead in ("owner", "ade", "bisi"):
        rows = team[lead].get("/labs/tasks").json()["tasks"]
        assert {t["title"]: t["assigneeName"] for t in rows} == {"Dami's": "Dami Dev", "Other": "Ola Dev"}
        assert "Ola Dev" in team[lead].get("/labs/tasks/download").content.decode()

    rows = team["dami"].get("/labs/tasks").json()["tasks"]
    assert {t["title"]: t["isMine"] for t in rows} == {"Dami's": True, "Other": False}
    for row in rows:
        assert not {"assigneeId", "assigneeName", "createdById"} & row.keys()
    sheet = team["dami"].get("/labs/tasks/download").content.decode()
    assert "Assigned to" not in sheet and "Ola Dev" not in sheet
    # Nor by filtering.
    for who in (ola, "team"):
        for url in ("/labs/tasks", "/labs/tasks/download"):
            assert error_code(team["dami"].get(f"{url}?member={who}")) == "forbidden"
    assert len(team["dami"].get(f"/labs/tasks?member={dami}").json()["tasks"]) == 1


def test_whoever_added_a_task_can_still_edit_it_after_it_is_reassigned(team):
    mine = post(team["dami"], "/labs/tasks", task()).json()["id"]
    given = task(assigneeId=uid("Ola Dev"))
    assert post(team["owner"], f"/labs/tasks/{mine}", given).status_code == 200
    assert post(team["dami"], f"/labs/tasks/{mine}", task(title="Clearer title")).status_code == 200
    row = Task.objects.get(id=mine)
    assert (row.title, row.assignee_name, row.approval) == ("Clearer title", "Ola Dev", "pending")
