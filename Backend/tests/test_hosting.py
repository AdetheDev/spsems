"""Hosting platforms (Vercel, GitHub Actions) reporting deploys to Labs by themselves."""

import hashlib
import hmac
import json

import httpx
import pytest
from django.test import Client

from labs import hosting
from labs.models import Deploy, Environment, HostingConnection, LabsAuditEntry, Settings

from .fakes import error_code, make_user, post, sign_in

pytestmark = pytest.mark.django_db

VERCEL_SECRET = "vercel-signing-secret-123"


@pytest.fixture
def labs(auth):
    Settings.objects.update(allowed_email_domain="legendlabs.dev")
    make_user(auth, "owner@legendlabs.dev", labs="owner", two_step=True, name="Tobi Owner")
    make_user(auth, "admin@legendlabs.dev", labs="admin", name="Ade Admin")
    make_user(auth, "dev@legendlabs.dev", labs="developer", name="Dami Dev")
    owner = sign_in("labs", "owner@legendlabs.dev")
    assert post(owner, "/labs/projects/new", {"id": "portal", "name": "Student portal"}).status_code == 201
    return owner, sign_in("labs", "admin@legendlabs.dev"), sign_in("labs", "dev@legendlabs.dev")


def platform() -> Client:
    """A hosting platform: no cookies and no Origin header."""
    return Client()


def vercel_event(kind: str, *, target: str | None = "production", deployment_id: str = "dpl_abc123") -> bytes:
    return json.dumps(
        {
            "id": "evt_1",
            "type": kind,
            "createdAt": 1700000000000,
            "payload": {
                "team": {"id": "team_xyz"},
                "deployment": {"id": deployment_id, "url": "portal-abc.vercel.app", "name": "portal"},
                "links": {"deployment": "https://vercel.com/legend/portal/dpl_abc123"},
                "target": target,
                "project": {"id": "prj_1"},
            },
        }
    ).encode()


def send_vercel(url: str, body: bytes, secret: str = VERCEL_SECRET):
    signature = hmac.new(secret.encode(), body, hashlib.sha1).hexdigest()
    return platform().post(url, body, content_type="application/json", HTTP_X_VERCEL_SIGNATURE=signature)


def send_github(url: str, body: dict, secret: str):
    return platform().post(
        url, json.dumps(body), content_type="application/json", HTTP_AUTHORIZATION=f"Bearer {secret}"
    )


def hook_path(webhook_url: str) -> str:
    """The backend path behind the public link (the Labs site forwards /api/* to /labs/*)."""
    return "/labs/" + webhook_url.split("/api/", 1)[1]


def test_only_owners_and_admins_with_two_step_can_connect(labs):
    owner, admin, dev = labs
    url = "/labs/projects/portal/hosting"
    assert error_code(post(dev, url, {"provider": "vercel"})) == "forbidden"
    res = post(admin, url, {"provider": "vercel"})
    assert error_code(res) == "forbidden" and "two-step" in res.json()["error"]["message"]
    res = post(owner, url, {"provider": "vercel"})
    assert res.status_code == 201
    assert res.json()["secret"] is None  # Vercel makes its own.
    assert res.json()["webhookUrl"].startswith("http://localhost:3000/api/hooks/deploys/")
    assert error_code(post(owner, url, {"provider": "vercel"})) == "already_connected"
    assert error_code(post(owner, "/labs/projects/nope/hosting", {"provider": "vercel"})) == "not_found"
    assert error_code(post(owner, url, {"provider": "netlify"})) == "invalid_input"


def test_github_actions_reports_and_its_secret(labs):
    owner, _, dev = labs
    res = post(owner, "/labs/projects/portal/hosting", {"provider": "github"})
    secret, path = res.json()["secret"], hook_path(res.json()["webhookUrl"])
    assert len(secret) >= 40
    # Stored encrypted, never as written.
    stored = bytes(HostingConnection.objects.get().secret)
    assert secret.encode() not in stored

    failed = {
        "environment": "staging",
        "result": "failed",
        "runId": "991",
        "url": "https://github.com/legend/portal/actions/runs/991",
        "log": "\x1b[32minstalling\x1b[0m\n"
        + "\n".join(f"line {i}" for i in range(200))
        + "\nError: build broke",
    }
    assert error_code(send_github(path, failed, "wrong")) == "bad_signature"
    assert Deploy.objects.count() == 0

    assert send_github(path, failed, secret).status_code == 201
    deploy = Deploy.objects.get()
    assert (deploy.source, deploy.by_name, deploy.result, deploy.by_id) == (
        "github",
        "GitHub Actions",
        "failed",
        None,
    )
    assert deploy.environment_id == "portal-staging"
    assert deploy.log.endswith("Error: build broke") and "installing" not in deploy.log
    assert len(deploy.log.splitlines()) == hosting.LOG_LINES
    assert Environment.objects.get(id="portal-staging").healthy is False
    assert LabsAuditEntry.objects.filter(
        actor_name="GitHub Actions", action="Reported a failed deploy to Student portal Staging"
    ).exists()

    # The same run sent again isn't recorded twice.
    assert send_github(path, failed, secret).json()["duplicate"] is True
    assert Deploy.objects.count() == 1

    fixed = {"environment": "staging", "result": "succeeded", "runId": "992", "log": "ignored"}
    assert send_github(path, fixed, secret).status_code == 201
    assert Environment.objects.get(id="portal-staging").healthy is True
    assert Deploy.objects.get(external_id__endswith=":992").log is None

    assert error_code(send_github(path, {"environment": "qa", "result": "failed"}, secret)) == "invalid_input"
    bad_link = {"environment": "staging", "result": "failed", "url": "http://x.dev"}
    assert error_code(send_github(path, bad_link, secret)) == "invalid_input"

    # A new secret replaces the old one at once.
    conn_id = HostingConnection.objects.get().id
    assert error_code(post(dev, f"/labs/hosting/{conn_id}/new-secret")) == "forbidden"
    new = post(owner, f"/labs/hosting/{conn_id}/new-secret").json()["secret"]
    assert error_code(send_github(path, fixed | {"runId": "993"}, secret)) == "bad_signature"
    assert send_github(path, fixed | {"runId": "993"}, new).status_code == 201


def test_vercel_reports_with_the_build_log(labs, monkeypatch):
    owner, _, _ = labs
    res = post(owner, "/labs/projects/portal/hosting", {"provider": "vercel"})
    conn_id, path = res.json()["id"], hook_path(res.json()["webhookUrl"])

    # Until the secret is pasted in, reports are turned away.
    assert error_code(send_vercel(path, vercel_event("deployment.error"))) == "not_ready"
    keys = f"/labs/hosting/{conn_id}/keys"
    assert error_code(post(owner, keys, {"secret": "short"})) == "invalid_input"
    assert post(owner, keys, {"secret": VERCEL_SECRET}).status_code == 200

    assert (
        error_code(send_vercel(path, vercel_event("deployment.error"), "not-the-secret")) == "bad_signature"
    )
    tampered = vercel_event("deployment.error")
    signature = hmac.new(VERCEL_SECRET.encode(), tampered, hashlib.sha1).hexdigest()
    res = platform().post(
        path,
        tampered.replace(b"production", b"staging"),
        content_type="application/json",
        HTTP_X_VERCEL_SIGNATURE=signature,
    )
    assert error_code(res) == "bad_signature"

    # Without an access key: recorded, with a note on how to get the log.
    assert send_vercel(path, vercel_event("deployment.error", deployment_id="dpl_one")).status_code == 201
    first = Deploy.objects.get(external_id="dpl_one")
    assert first.environment_id == "portal-production" and first.result == "failed"
    assert first.link == "https://vercel.com/legend/portal/dpl_abc123"
    assert "access key" in first.log
    assert Environment.objects.get(id="portal-production").healthy is False

    # With one: Labs fetches the end of the build log, in time order.
    assert post(owner, keys, {"accessKey": "vercel-token-abc"}).status_code == 200
    calls = []

    def fake_get(url, params, headers, timeout):
        calls.append((url, params, headers))
        events = [
            {"type": "stderr", "created": 3, "payload": {"text": "Error: Type error in page.tsx"}},
            {"type": "stdout", "created": 2, "payload": {"text": "\x1b[1mBuilding\x1b[0m"}},
            {"type": "command", "created": 1, "text": "npm run build"},
        ]
        return httpx.Response(200, json=events)

    monkeypatch.setattr(hosting.httpx, "get", fake_get)
    assert send_vercel(path, vercel_event("deployment.error", deployment_id="dpl_two")).status_code == 201
    assert (
        Deploy.objects.get(external_id="dpl_two").log
        == "npm run build\nBuilding\nError: Type error in page.tsx"
    )
    url, params, headers = calls[0]
    assert url == "https://api.vercel.com/v3/deployments/dpl_two/events"
    assert params["teamId"] == "team_xyz" and headers["Authorization"] == "Bearer vercel-token-abc"

    # A refused key is explained instead of failing the report.
    monkeypatch.setattr(hosting.httpx, "get", lambda *a, **k: httpx.Response(403, json={}))
    assert send_vercel(path, vercel_event("deployment.error", deployment_id="dpl_three")).status_code == 201
    assert "refused the access key" in Deploy.objects.get(external_id="dpl_three").log

    # Previews count as staging; a success makes the environment healthy; repeats are ignored.
    preview = vercel_event("deployment.succeeded", target=None, deployment_id="dpl_four")
    assert send_vercel(path, preview).status_code == 201
    assert Deploy.objects.get(external_id="dpl_four").environment_id == "portal-staging"
    assert send_vercel(path, preview).json()["duplicate"] is True
    assert (
        send_vercel(path, vercel_event("deployment.succeeded", deployment_id="dpl_five")).status_code == 201
    )
    assert Environment.objects.get(id="portal-production").healthy is True
    assert Deploy.objects.get(external_id="dpl_five").log is None

    # Events that aren't results are acknowledged and skipped.
    res = send_vercel(path, vercel_event("deployment.created", deployment_id="dpl_six"))
    assert res.status_code == 200 and "ignored" in res.json()
    assert not Deploy.objects.filter(external_id="dpl_six").exists()
    assert HostingConnection.objects.get().last_report_at is not None

    # Keys are stored encrypted.
    row = HostingConnection.objects.get()
    assert b"vercel-token-abc" not in bytes(row.access_key)
    assert VERCEL_SECRET.encode() not in bytes(row.secret)


def test_the_project_page_shows_connections_and_recent_deploys(labs):
    owner, _, dev = labs
    res = post(owner, "/labs/projects/portal/hosting", {"provider": "github"})
    secret, path = res.json()["secret"], hook_path(res.json()["webhookUrl"])
    send_github(path, {"environment": "production", "result": "failed", "log": "boom"}, secret)

    for_owner = owner.get("/labs/projects/portal").json()
    assert for_owner["hosting"][0]["provider"] == "github"
    assert for_owner["hosting"][0]["webhookUrl"].endswith(res.json()["id"])
    assert for_owner["hosting"][0]["ready"] is True

    for_dev = dev.get("/labs/projects/portal").json()
    assert "webhookUrl" not in for_dev["hosting"][0] and "id" not in for_dev["hosting"][0]
    [deploy] = for_dev["recentDeploys"]
    assert (deploy["source"], deploy["log"], deploy["byName"]) == ("github", "boom", "GitHub Actions")
    assert dev.get("/labs/deploys").json()["deploys"][0]["source"] == "github"

    conn_id = res.json()["id"]
    assert error_code(post(dev, f"/labs/hosting/{conn_id}/remove")) == "forbidden"
    assert post(owner, f"/labs/hosting/{conn_id}/remove").status_code == 200
    assert (
        error_code(send_github(path, {"environment": "staging", "result": "failed"}, secret)) == "not_found"
    )
    assert Deploy.objects.count() == 1  # Past deploys stay.


def test_only_the_webhook_skips_the_origin_check(labs):
    no_origin = platform()
    res = no_origin.post("/labs/projects/new", "{}", content_type="application/json")
    assert error_code(res) == "bad_origin"
    res = no_origin.post(
        "/labs/hooks/deploys/00000000-0000-0000-0000-000000000000", "{}", content_type="application/json"
    )
    assert error_code(res) == "not_found"
