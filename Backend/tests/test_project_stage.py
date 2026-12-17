"""A project's stage and console link, and what an invite says when the email can't go out."""

import httpx
import pytest

from core import supabase
from core.http import ApiError
from labs.models import LabsAuditEntry, Project, Settings

from .fakes import error_code, make_user, post, sign_in


@pytest.fixture
def owner(auth):
    make_user(auth, "owner@legendlabs.dev", labs="owner", name="Tobi Owner")
    make_user(auth, "dev@legendlabs.dev", labs="developer", name="Dami Dev")
    return sign_in("labs", "owner@legendlabs.dev")


@pytest.mark.django_db
def test_new_projects_keep_their_stage(owner):
    body = {"id": "kit", "name": "Kit", "stage": "design_system"}
    assert post(owner, "/labs/projects/new", body).status_code == 201
    assert [p["stage"] for p in owner.get("/labs/projects").json()["projects"]] == ["design_system"]
    assert owner.get("/labs/projects/kit").json()["project"]["stage"] == "design_system"
    bad = {"id": "other", "name": "Other", "stage": "nearly"}
    assert error_code(post(owner, "/labs/projects/new", bad)) == "invalid_input"


@pytest.mark.django_db
def test_owners_and_admins_move_a_project_on(owner):
    Project.objects.create(id="old", name="Old one")
    assert owner.get("/labs/projects/old").json()["project"]["stage"] is None
    dev = sign_in("labs", "dev@legendlabs.dev")
    assert error_code(post(dev, "/labs/projects/old/stage", {"stage": "live"})) == "forbidden"
    assert error_code(post(owner, "/labs/projects/old/stage", {"stage": "nope"})) == "invalid_input"
    for _ in range(2):  # the second changes nothing, so it isn't logged
        assert post(owner, "/labs/projects/old/stage", {"stage": "design_system"}).status_code == 200
    assert Project.objects.get(id="old").stage == "design_system"
    assert LabsAuditEntry.objects.filter(action="Moved Old one to the design system stage").count() == 1


@pytest.mark.django_db
def test_projects_link_to_their_own_console(owner, settings):
    settings.APP_URLS = {**settings.APP_URLS, "console": "https://console.example"}
    body = {"id": "kit", "name": "Kit", "stage": "design", "consoleUrl": "https://admin.kit.example"}
    assert post(owner, "/labs/projects/new", body).status_code == 201
    project = owner.get("/labs/projects/kit").json()["project"]
    assert (project["consoleUrl"], project["consoleSignIn"]) == ("https://admin.kit.example", False)

    dev = sign_in("labs", "dev@legendlabs.dev")
    link = "/labs/projects/kit/console"
    assert error_code(post(dev, link, {"consoleUrl": "https://x.example"})) == "forbidden"
    assert error_code(post(owner, link, {"consoleUrl": "http://x.example"})) == "invalid_input"
    assert post(owner, link, {"consoleUrl": "https://console.example/overview"}).status_code == 200
    assert owner.get("/labs/projects/kit").json()["project"]["consoleSignIn"] is True
    assert post(owner, link, {"consoleUrl": ""}).status_code == 200
    assert Project.objects.get(id="kit").console_url is None
    assert LabsAuditEntry.objects.filter(action="Removed the console link for Kit").count() == 1


@pytest.mark.django_db
@pytest.mark.parametrize(("app", "role"), [("labs", "owner"), ("console", "team_lead")])
def test_inviting_again_sends_a_new_link(auth, monkeypatch, app, role):
    """Supabase emails people who never accepted again, and returns the same account."""
    make_user(auth, "lead@legendlabs.dev", two_step=True, name="Lee Lead", **{app: role})
    late = make_user(auth, "late@legendlabs.dev", name="Late", **{app: role})
    Settings.objects.update(allowed_email_domain="legendlabs.dev")
    lead = sign_in(app, "lead@legendlabs.dev")
    Project.objects.create(id="kit", name="Kit")
    body = {"name": "Late", "email": "late@legendlabs.dev", "role": role, "projectIds": ["kit"]}
    monkeypatch.setattr(auth, "invite", lambda *a: str(late.id))
    res = post(lead, f"/{app}/invites", body)
    assert (res.status_code, res.json()) == (200, {"ok": True, "emailSent": True})
    monkeypatch.setattr(auth, "invite", lambda *a: None)  # already accepted: nothing is sent
    assert error_code(post(lead, f"/{app}/invites", body)) == "already_member"


@pytest.mark.parametrize(
    ("status", "code", "expected"),
    [
        (429, "over_email_send_rate_limit", "email_limit"),
        (400, "email_address_not_authorized", "email_not_allowed"),
        (400, "email_address_invalid", "invalid_input"),
        (403, "something_else", "invite_failed"),
    ],
)
def test_invites_say_why_they_were_not_sent(monkeypatch, status, code, expected):
    gateway = supabase.SupabaseAuth()
    monkeypatch.setattr(gateway, "_call", lambda *a, **k: (status, {"error_code": code}))
    with pytest.raises(ApiError) as refused:
        gateway.invite("a@example.com", "A", "https://x.example/reset-password")
    assert refused.value.code == expected


@pytest.mark.parametrize("failure", [supabase.SupabaseError("answered 500"), httpx.ReadTimeout("slow")])
def test_a_broken_email_server_is_named(monkeypatch, failure):
    """A wrong SMTP password makes Supabase answer 500; that isn't a sign-in problem."""
    gateway = supabase.SupabaseAuth()

    def fail(*a, **k):
        raise failure

    monkeypatch.setattr(gateway, "_call", fail)
    for send in (
        lambda: gateway.invite("a@example.com", "A", "https://x.example/reset-password"),
        lambda: gateway.send_password_reset("a@example.com", "https://x.example/reset-password"),
    ):
        with pytest.raises(ApiError) as refused:
            send()
        assert refused.value.code == "email_failed"
