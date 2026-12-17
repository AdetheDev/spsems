"""Profiles: name, username, bio and photo, and the personal dashboard in each app."""

import base64

import pytest

from console.models import ConsoleMember, SupportMessage
from core.models import Profile
from labs.models import Deploy, Environment, LabsMember, Project, ProjectMember

from .fakes import error_code, make_user, post, sign_in

pytestmark = pytest.mark.django_db

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
WEBP = b"RIFF\x24\x00\x00\x00WEBPVP8 " + b"\x00" * 64


def data_url(raw: bytes, kind="image/png") -> str:
    return f"data:{kind};base64,{base64.b64encode(raw).decode()}"


@pytest.fixture
def both(auth):
    """Ada is on both teams; Ben only on Labs."""
    ada = make_user(
        auth, "ada@legendlabs.dev", labs="developer", console="support", two_step=True, name="Ada"
    )
    make_user(auth, "ben@legendlabs.dev", labs="developer", name="Ben")
    return ada, sign_in("labs", "ada@legendlabs.dev"), sign_in("console", "ada@legendlabs.dev")


def test_editing_your_profile_changes_it_in_both_apps(both):
    ada, labs, console = both
    body = {"name": "Ada Obi", "username": "Ada_O", "bio": "Builds things."}
    assert post(labs, "/labs/profile", body).status_code == 200
    assert LabsMember.objects.get(user=ada).name == ConsoleMember.objects.get(user=ada).name == "Ada Obi"
    me = console.get("/console/me").json()
    assert (me["name"], me["username"], me["avatarUrl"]) == ("Ada Obi", "ada_o", None)
    assert console.get("/console/profile").json()["profile"]["bio"] == "Builds things."

    ben = sign_in("labs", "ben@legendlabs.dev")
    assert error_code(post(ben, "/labs/profile", {"name": "Ben", "username": "ada_o"})) == "username_taken"
    assert error_code(post(ben, "/labs/profile", {"name": "Ben", "username": "no spaces"})) == "invalid_input"
    assert error_code(post(ben, "/labs/profile", {"name": "", "username": ""})) == "invalid_input"
    assert post(labs, "/labs/profile", {"name": "Ada Obi", "username": ""}).status_code == 200
    assert Profile.objects.get(user=ada).username is None


def test_photos(both):
    ada, labs, console = both
    res = post(labs, "/labs/profile/avatar", {"image": data_url(PNG)})
    assert res.status_code == 200
    url = res.json()["avatarUrl"]
    assert url == f"/api/profile/avatar/{ada.id}?v=1"
    image = console.get(f"/console/profile/avatar/{ada.id}")
    assert (image.status_code, image["Content-Type"], image.content) == (200, "image/png", PNG)
    assert image["Content-Security-Policy"].startswith("default-src 'none'")

    assert (
        post(labs, "/labs/profile/avatar", {"image": data_url(WEBP, "image/webp")})
        .json()["avatarUrl"]
        .endswith("v=2")
    )
    for bad in (
        data_url(b"<svg onload=alert(1)>", "image/svg+xml"),
        "not a data url",
        data_url(b"RIFF....AVI "),
    ):
        assert error_code(post(labs, "/labs/profile/avatar", {"image": bad})) == "invalid_image"
    big = data_url(b"\x89PNG" + b"\x00" * 41_000)
    assert error_code(post(labs, "/labs/profile/avatar", {"image": big})) in (
        "image_too_large",
        "invalid_input",
    )

    # Ben shares Labs with Ada, so Labs shows him her photo.
    ben = sign_in("labs", "ben@legendlabs.dev")
    assert ben.get(f"/labs/profile/avatar/{ada.id}").status_code == 200
    assert post(labs, "/labs/profile/avatar", {"image": ""}).json()["avatarUrl"] is None
    assert labs.get(f"/labs/profile/avatar/{ada.id}").status_code == 404


def test_the_labs_dashboard_counts_your_own_work(both):
    ada, labs, _ = both
    project = Project.objects.create(id="kit", name="Kit", stage="development")
    env = Environment.objects.create(id="kit-staging", project=project, name="Staging", kind="staging")
    ProjectMember.objects.create(project=project, member_id=ada.id)
    Deploy.objects.create(environment=env, by=ada, by_name="Ada", result="succeeded")
    Deploy.objects.create(environment=env, by=ada, by_name="Ada", result="failed")
    data = labs.get("/labs/profile").json()
    assert data["deploys"] == {"total": 2, "succeeded": 1, "failed": 1, "last30": 2}
    assert [(p["id"], p["yourDeploys"]) for p in data["projects"]] == [("kit", 2)]
    activity = data["activity"]
    assert activity["signInsLast30"] >= 1 and len(activity["daily"]) == 30
    assert sum(d["count"] for d in activity["daily"]) >= 1
    assert data["profile"]["role"] == "developer"


def test_the_console_dashboard_counts_support_work(both):
    ada, _, console = both
    from console.models import Institution, SupportRequest

    inst = Institution.objects.create(name="University of Ibadan", short_name="UI")
    req = SupportRequest.objects.create(
        institution=inst, subject="Help", assigned_to_id=ada.id, status="solved"
    )
    SupportMessage.objects.create(request=req, author_id=ada.id, author_name="Ada", body="Fixed")
    assert console.get("/console/profile").json()["support"] == {
        "replies": 1,
        "repliesLast30": 1,
        "solved": 1,
        "open": 0,
    }


def test_only_team_members_have_a_profile_here(auth):
    make_user(auth, "out@legendlabs.dev", labs="developer", name="Out")
    outsider = sign_in("labs", "out@legendlabs.dev")
    assert outsider.get("/labs/profile").status_code == 200
    from .fakes import client

    assert client("console").get("/console/profile").status_code == 401
