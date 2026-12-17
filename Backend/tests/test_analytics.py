"""Project analytics (on once development starts) and the profile activity lines."""

import json

import pytest
from django.test import Client

from labs.models import Environment, LabsMember, PageView, Project, Settings, SiteError

from .fakes import error_code, make_user, post, sign_in

pytestmark = pytest.mark.django_db

PHONE = "Mozilla/5.0 (iPhone) Mobile Safari"


@pytest.fixture
def team(auth):
    Settings.objects.update(allowed_email_domain="legendlabs.dev")
    make_user(auth, "owner@legendlabs.dev", labs="owner", two_step=True, name="Tobi Owner")
    make_user(auth, "dev@legendlabs.dev", labs="developer", name="Dami Dev")
    owner = sign_in("labs", "owner@legendlabs.dev")
    assert post(owner, "/labs/projects/new", {"id": "portal", "name": "Student portal"}).status_code == 201
    Project.objects.filter(id="portal").update(stage="design")
    Environment.objects.filter(id="portal-production").update(url="https://portal.example.com")
    return owner, sign_in("labs", "dev@legendlabs.dev")


def send(key: str, body: dict, browser: str = "Mozilla/5.0", ip: str = "203.0.113.7"):
    return Client().post(
        f"/labs/hooks/site/{key}",
        json.dumps(body),
        content_type="text/plain",
        HTTP_USER_AGENT=browser,
        REMOTE_ADDR=ip,
    )


def test_analytics_waits_for_development(team):
    owner, dev = team
    assert owner.get("/labs/projects/portal/analytics").json() == {"active": False, "stage": "design"}
    assert error_code(post(owner, "/labs/projects/portal/analytics/set-up")) == "not_started"

    Project.objects.filter(id="portal").update(stage="development")
    assert dev.get("/labs/projects/portal/analytics").json()["tracking"] is None
    assert error_code(post(dev, "/labs/projects/portal/analytics/set-up")) == "forbidden"
    res = post(owner, "/labs/projects/portal/analytics/set-up")
    assert res.status_code == 201 and res.json()["key"].startswith("ll_")
    assert "/api/hooks/site/" in res.json()["snippet"] and "/track.js" in res.json()["snippet"]
    # Setting up twice keeps the same key.
    assert post(owner, "/labs/projects/portal/analytics/set-up").json()["key"] == res.json()["key"]


def test_views_and_errors_are_counted_without_keeping_addresses(team):
    owner, dev = team
    Project.objects.filter(id="portal").update(stage="live")
    key = post(owner, "/labs/projects/portal/analytics/set-up").json()["key"]

    view = {
        "t": "view",
        "h": "portal.example.com",
        "p": "/courses?id=4",
        "r": "https://www.google.com/search",
    }
    res = send(key, view)
    assert res.status_code == 204 and res["Access-Control-Allow-Origin"] == "*"
    send(key, view)  # The same visitor again.
    send(key, {**view, "p": "/"}, browser=PHONE, ip="198.51.100.9")
    assert send(key, {"t": "error", "h": "elsewhere.dev", "m": "TypeError: x is undefined", "s": "app.js:4"})
    assert send(key, {"t": "error"}).status_code == 400
    assert send("ll_nope", view).status_code == 404

    [first, *_] = PageView.objects.order_by("id")
    assert first.path == "/courses" and first.referrer == "www.google.com"
    assert first.environment_id == "portal-production"
    assert "203.0.113.7" not in first.visitor
    assert SiteError.objects.get().environment_id is None

    data = dev.get("/labs/projects/portal/analytics?days=7").json()
    assert data["active"] is True and len(data["days"]) == 7
    assert data["traffic"]["totalViews"] == 3 and data["traffic"]["views"][-1] == 3
    assert data["traffic"]["visitors"][-1] == 2
    assert data["traffic"]["mobileShare"] == 33
    assert data["traffic"]["topPages"][0] == {"path": "/courses", "views": 2}
    assert data["traffic"]["topReferrers"] == [{"referrer": "www.google.com", "views": 3}]
    assert data["health"]["errors"][-1] == 1
    assert data["health"]["topErrors"][0]["message"] == "TypeError: x is undefined"
    assert data["feed"][0]["kind"] == "site_error"
    assert data["tracking"]["lastHitAt"]

    # Moved back before development: the snippet keeps sending, nothing is kept.
    Project.objects.filter(id="portal").update(stage="design")
    assert send(key, view).status_code == 204
    assert PageView.objects.count() == 3


def test_failed_deploys_show_with_their_logs(team):
    owner, dev = team
    Project.objects.filter(id="portal").update(stage="testing")
    post(owner, "/labs/environments/portal-staging/deploys", {"result": "succeeded"})
    post(owner, "/labs/environments/portal-staging/deploys", {"result": "failed"})
    data = dev.get("/labs/projects/portal/analytics").json()
    assert data["deploys"]["total"] == 2 and data["deploys"]["successRate"] == 50
    assert data["deploys"]["failed"][-1] == 1 and data["health"]["failedDeploys"][-1] == 1
    kinds = [f["kind"] for f in data["feed"]]
    assert "deploy_failed" in kinds


def test_profile_activity_is_split_by_kind(team):
    owner, _ = team
    post(owner, "/labs/environments/portal-staging/deploys", {"result": "succeeded"})
    dev_id = str(LabsMember.objects.get(name="Dami Dev").user_id)
    post(owner, f"/labs/members/{dev_id}/role", {"role": "admin"})
    by_kind = owner.get("/labs/profile").json()["activity"]["byKind"]
    assert len(by_kind["days"]) == 30
    totals = {s["key"]: sum(s["counts"]) for s in by_kind["series"]}
    assert [s["key"] for s in by_kind["series"]] == ["sign_ins", "deploys", "projects", "team", "profile"]
    assert totals["deploys"] == 1 and totals["projects"] >= 1 and totals["team"] == 1
