"""New projects, people on projects, recording deploys, and owners changing teammates."""

import pytest

from labs.models import Deploy, Environment, LabsMember, ProjectMember, Settings

from .fakes import error_code, make_user, post, sign_in

pytestmark = pytest.mark.django_db


@pytest.fixture
def labs(auth):
    Settings.objects.update(allowed_email_domain="legendlabs.dev")
    make_user(auth, "owner@legendlabs.dev", labs="owner", two_step=True, name="Tobi Owner")
    make_user(auth, "admin@legendlabs.dev", labs="admin", name="Ade Admin")
    make_user(auth, "dev@legendlabs.dev", labs="developer", name="Dami Dev")
    owner = sign_in("labs", "owner@legendlabs.dev")
    project = {
        "id": "Portal",
        "name": "Student portal",
        "description": "Where students sign in",
        "stack": ["Next.js"],
    }
    assert post(owner, "/labs/projects/new", project).status_code == 201
    return owner, sign_in("labs", "admin@legendlabs.dev"), sign_in("labs", "dev@legendlabs.dev")


def member_id(name: str) -> str:
    return str(LabsMember.objects.get(name=name).user_id)


def test_new_projects_get_both_environments_and_their_creator(labs):
    owner, _, dev = labs
    assert set(Environment.objects.values_list("id", flat=True)) == {"portal-staging", "portal-production"}
    assert error_code(post(dev, "/labs/projects/new", {"id": "x", "name": "X"})) == "forbidden"
    assert (
        error_code(post(owner, "/labs/projects/new", {"id": "portal", "name": "Again"})) == "already_exists"
    )
    bad_repo = {"id": "y", "name": "Y", "repoUrl": "http://example.com"}
    assert error_code(post(owner, "/labs/projects/new", bad_repo)) == "invalid_input"
    people = owner.get("/labs/projects/portal").json()["people"]
    assert [p["name"] for p in people] == ["Tobi Owner"]


def test_adding_and_removing_people_on_a_project(labs):
    owner, admin, dev = labs
    body = {"userId": member_id("Dami Dev")}
    assert error_code(post(dev, "/labs/projects/portal/people", body)) == "forbidden"
    assert error_code(post(admin, "/labs/projects/portal/people", body)) == "forbidden"
    # Admins also cannot bypass owner-only project membership via team assignment.
    team_id = post(admin, "/labs/projects/portal/teams", {"name": "Frontend"}).json()["id"]
    assert error_code(post(admin, f"/labs/teams/{team_id}/people", body)) == "forbidden"
    assert post(owner, "/labs/projects/portal/people", body).status_code == 201
    assert error_code(post(owner, "/labs/projects/portal/people", body)) == "already_member"
    assert post(admin, f"/labs/teams/{team_id}/people", body).status_code == 201
    assert post(owner, f"/labs/projects/portal/people/{member_id('Dami Dev')}/remove").status_code == 200
    assert not ProjectMember.objects.filter(member_id=member_id("Dami Dev")).exists()


def test_deploy_rules(labs):
    owner, admin, dev = labs
    staging, production = (
        "/labs/environments/portal-staging/deploys",
        "/labs/environments/portal-production/deploys",
    )
    ok_body = {"result": "succeeded"}

    # A developer who isn't on the project can't; once added, staging only.
    assert error_code(post(dev, staging, ok_body)) == "forbidden"
    post(owner, "/labs/projects/portal/people", {"userId": member_id("Dami Dev")})
    assert post(dev, staging, ok_body).status_code == 201
    assert error_code(post(dev, production, ok_body)) == "forbidden"

    # Production needs two-step sign-in done (the admin hasn't turned it on).
    res = post(admin, production, ok_body)
    assert error_code(res) == "forbidden" and "two-step" in res.json()["error"]["message"]
    assert post(owner, production, {"result": "failed"}).status_code == 201
    assert Environment.objects.get(id="portal-production").healthy is False
    assert Deploy.objects.count() == 2

    envs = {e["id"]: e for e in dev.get("/labs/environments").json()["environments"]}
    assert envs["portal-production"]["canDeploy"] == ["owner", "admin"]
    assert envs["portal-staging"]["youCanDeploy"] is True
    assert envs["portal-production"]["youCanDeploy"] is False and envs["portal-production"]["deployBlocker"]


def test_only_owners_change_or_remove_teammates(labs):
    owner, admin, dev = labs
    assert error_code(post(admin, f"/labs/members/{member_id('Dami Dev')}/remove")) == "forbidden"
    assert post(owner, f"/labs/members/{member_id('Dami Dev')}/role", {"role": "admin"}).status_code == 200
    assert dev.get("/labs/me").json()["role"] == "admin"
    assert post(owner, f"/labs/members/{member_id('Dami Dev')}/remove").status_code == 200
    assert error_code(dev.get("/labs/me")) == "signed_out"
    assert error_code(post(owner, f"/labs/members/{member_id('Tobi Owner')}/remove")) == "invalid_input"
