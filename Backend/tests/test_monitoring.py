"""Uptime checks, alerts (kept and emailed) and the weekly access summary."""

import json
import socket
from datetime import UTC, datetime, timedelta

import pytest
from django.core import mail
from django.test import Client

from labs import jobs, uptime
from labs.models import Alert, Environment, LabsMember, Settings, UptimeCheck

from .fakes import error_code, make_user, post, sign_in

pytestmark = pytest.mark.django_db

PUBLIC = [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.215.14", 443))]
PRIVATE = [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("10.0.0.5", 443))]


@pytest.fixture
def labs(auth, monkeypatch, settings):
    settings.CRON_SECRET = "cron-secret-for-tests"
    monkeypatch.setattr(
        uptime, "resolve", lambda host, *a, **k: PRIVATE if host == "intranet.dev" else PUBLIC
    )
    Settings.objects.update(allowed_email_domain="legendlabs.dev")
    make_user(auth, "owner@legendlabs.dev", labs="owner", two_step=True, name="Tobi Owner")
    make_user(auth, "admin@legendlabs.dev", labs="admin", name="Ade Admin")
    make_user(auth, "dev@legendlabs.dev", labs="developer", name="Dami Dev")
    make_user(auth, "other@legendlabs.dev", labs="developer", name="Ola Other")
    owner = sign_in("labs", "owner@legendlabs.dev")
    assert post(owner, "/labs/projects/new", {"id": "portal", "name": "Student portal"}).status_code == 201
    dev_id = str(LabsMember.objects.get(name="Dami Dev").user_id)
    assert post(owner, "/labs/projects/portal/people", {"userId": dev_id}).status_code == 201
    return owner, sign_in("labs", "admin@legendlabs.dev"), sign_in("labs", "dev@legendlabs.dev")


class Site:
    """Stands in for the internet: answers each check with the next result."""

    def __init__(self, monkeypatch):
        self.answers: list[tuple] = []
        monkeypatch.setattr(uptime, "probe", lambda url: self.answers.pop(0))

    def will(self, *answers):
        self.answers.extend(answers)


UP = (True, 200, 120, None)
DOWN = (False, 502, 80, "answered with an error (status 502)")


def run_at(minutes: int):
    return jobs.run(datetime(2026, 12, 15, 12, 0, tzinfo=UTC) + timedelta(minutes=minutes))  # a Tuesday


def test_only_owners_and_admins_set_a_public_https_address(labs, monkeypatch):
    owner, _, dev = labs
    Site(monkeypatch).will(UP)
    url = "/labs/environments/portal-production/address"
    assert error_code(post(dev, url, {"url": "https://portal.example.com"})) == "forbidden"
    for bad in (
        "http://portal.example.com",
        "portal.example.com",
        "https://intranet.dev",
        "https://u:p@x.dev",
    ):
        assert error_code(post(owner, url, {"url": bad})) == "invalid_input", bad
    assert post(owner, url, {"url": "https://portal.example.com/"}).status_code == 200
    env = Environment.objects.get(id="portal-production")
    # Checked at once, trailing slash dropped.
    assert (env.url, env.site_up) == ("https://portal.example.com", True)
    assert UptimeCheck.objects.count() == 1
    assert post(owner, url, {"url": ""}).status_code == 200
    assert Environment.objects.get(id="portal-production").url is None


def test_a_site_is_down_after_two_failed_checks_and_alerts_once(labs, monkeypatch):
    _, _, dev = labs
    site = Site(monkeypatch)
    Environment.objects.filter(id="portal-production").update(url="https://portal.example.com")
    LabsMember.objects.filter(name="Ade Admin").update(alerts="none")

    site.will(UP)
    run_at(0)
    site.will(DOWN)
    run_at(5)
    env = Environment.objects.get(id="portal-production")
    assert env.site_up is True and env.fail_streak == 1 and not Alert.objects.exists()

    # Checked again within 4 minutes: skipped.
    assert run_at(7)["checked"] == 0

    site.will(DOWN)
    run_at(10)
    env = Environment.objects.get(id="portal-production")
    assert env.site_up is False
    [down] = Alert.objects.all()
    assert down.kind == "site_down" and down.title == "Student portal Production is down"
    assert "status 502" in down.detail
    [email] = mail.outbox
    # The owner (all projects) and the developer on the project; not the admin who turned alerts
    # off, nor the developer who isn't on the project.
    assert sorted(email.bcc) == ["dev@legendlabs.dev", "owner@legendlabs.dev"]
    assert email.subject == "[Legend Labs] Student portal Production is down"
    assert down.emailed == 2

    site.will(DOWN)
    run_at(15)
    assert Alert.objects.count() == 1  # Still down: no second alert.

    site.will(UP)
    run_at(20)
    back = Alert.objects.order_by("-id").first()
    assert back.kind == "site_up" and "down for 10 minutes" in back.detail
    assert Environment.objects.get(id="portal-production").site_up is True
    assert len(mail.outbox) == 2

    page = dev.get("/labs/projects/portal").json()
    production = next(e for e in page["environments"] if e["id"] == "portal-production")
    assert production["siteUp"] is True and production["url"] == "https://portal.example.com"
    assert len(production["uptime"]["recent"]) == 5
    assert [a["kind"] for a in page["alerts"]] == ["site_up", "site_down"]
    assert dev.get("/labs/alerts").json()["alerts"][0]["projectName"] == "Student portal"


def test_staging_alerts_go_only_to_people_who_want_everything(labs, monkeypatch):
    owner, _, dev = labs
    LabsMember.objects.filter(name="Tobi Owner").update(alerts="all")
    assert post(dev, "/labs/me/alerts", {"alerts": "loud"}).status_code == 400
    assert post(dev, "/labs/me/alerts", {"alerts": "none"}).status_code == 200
    assert dev.get("/labs/me").json()["alerts"] == "none"

    res = post(owner, "/labs/environments/portal-staging/deploys", {"result": "failed"})
    assert res.status_code == 201
    [alert] = Alert.objects.all()
    assert alert.kind == "deploy_failed" and "Tobi Owner reported a failed deploy" in alert.detail
    assert mail.outbox[0].bcc == ["owner@legendlabs.dev"]


def test_failed_hosting_reports_alert_with_the_log(labs):
    owner, _, _ = labs
    res = post(owner, "/labs/projects/portal/hosting", {"provider": "github"}).json()
    path = "/labs/" + res["webhookUrl"].split("/api/", 1)[1]
    body = {
        "environment": "production",
        "result": "failed",
        "url": "https://github.com/x/y/runs/1",
        "log": "ok\nError: boom",
    }
    sent = Client().post(
        path, json.dumps(body), content_type="application/json", HTTP_AUTHORIZATION=f"Bearer {res['secret']}"
    )
    assert sent.status_code == 201
    [email] = mail.outbox
    assert "GitHub Actions reported a failed deploy" in email.body
    assert "Error: boom" in email.body and "https://github.com/x/y/runs/1" in email.body
    assert "/projects/portal" in email.body


def test_the_job_endpoint_needs_its_secret(labs, settings):
    scheduler = Client()
    assert error_code(scheduler.post("/labs/jobs/run")) == "forbidden"
    res = scheduler.post("/labs/jobs/run", HTTP_AUTHORIZATION="Bearer cron-secret-for-tests")
    assert res.status_code == 200 and res.json()["checked"] == 0
    assert (
        scheduler.get("/labs/jobs/run", HTTP_AUTHORIZATION="Bearer cron-secret-for-tests").status_code == 200
    )
    settings.CRON_SECRET = None
    assert error_code(scheduler.post("/labs/jobs/run", HTTP_AUTHORIZATION="Bearer ")) == "not_set_up"


def test_weekly_summary_goes_to_owners_and_admins_once_a_week(labs):
    monday_morning = datetime(2026, 12, 14, 7, 59, tzinfo=UTC)
    assert jobs.run(monday_morning)["summarySent"] is False  # Turned off.
    Settings.objects.update(weekly_access_summary=True)
    # Turned on: due straight away for last week's Monday, then not again until next Monday 08:00.
    assert jobs.run(monday_morning)["summarySent"] is True
    assert jobs.run(monday_morning + timedelta(minutes=5))["summarySent"] is True
    assert jobs.run(monday_morning + timedelta(minutes=10))["summarySent"] is False
    assert jobs.run(monday_morning + timedelta(days=3))["summarySent"] is False
    assert jobs.run(monday_morning + timedelta(days=7, minutes=1))["summarySent"] is True

    email = mail.outbox[0]
    assert sorted(email.bcc) == ["admin@legendlabs.dev", "owner@legendlabs.dev"]
    assert "Can deploy to production: Ade Admin, Tobi Owner" in email.body
    assert "Two-step sign-in is off for:" in email.body and "Dami Dev" in email.body
    assert "Invited" not in email.body or "Access changes" in email.body


def test_summary_due_from():
    assert jobs.summary_due_from(datetime(2026, 12, 14, 8, 0, tzinfo=UTC)) == datetime(
        2026, 12, 14, 8, tzinfo=UTC
    )
    assert jobs.summary_due_from(datetime(2026, 12, 14, 7, 0, tzinfo=UTC)) == datetime(
        2026, 12, 7, 8, tzinfo=UTC
    )
    assert jobs.summary_due_from(datetime(2026, 12, 20, 23, 0, tzinfo=UTC)) == datetime(
        2026, 12, 14, 8, tzinfo=UTC
    )
