from datetime import timedelta

import pytest
from django.utils import timezone

from core.models import AppSession
from labs.models import (
    AccessRequest,
    Deploy,
    Environment,
    LabsAuditEntry,
    LabsMember,
    Project,
    ProjectMember,
    Settings,
)

from .fakes import GOOD_CODE, PASSWORD, client, error_code, make_user, post, sign_in

pytestmark = pytest.mark.django_db


@pytest.fixture
def labs(auth):
    Settings.objects.update(allowed_email_domain="legendlabs.dev")
    owner = make_user(auth, "owner@legendlabs.dev", labs="owner", two_step=True, name="Tobi Owner")
    dev = make_user(auth, "dev@legendlabs.dev", labs="developer", name="Dami Dev")
    project = Project.objects.create(id="spsems", name="SPSEMS", stack=["Next.js", "Django"])
    staging = Environment.objects.create(id="staging", project=project, name="Staging", kind="staging")
    Environment.objects.create(id="production", project=project, name="Production", kind="production")
    for user in (owner, dev):
        ProjectMember.objects.create(project=project, member_id=user.id)
    Deploy.objects.create(environment=staging, by=owner, by_name="Tobi Owner", result="succeeded")
    return project


class TestRoles:
    def test_members_without_two_step_get_in_but_those_with_it_must_finish(self, labs):
        dev = client("labs")
        assert post(
            dev, "/labs/auth/sign-in", {"email": "dev@legendlabs.dev", "password": PASSWORD}
        ).json() == {"next": "done"}
        assert dev.get("/labs/me").json()["role"] == "developer"

        owner = client("labs")
        assert post(
            owner, "/labs/auth/sign-in", {"email": "owner@legendlabs.dev", "password": PASSWORD}
        ).json() == {"next": "verify"}
        assert error_code(owner.get("/labs/me")) == "mfa_required"
        post(owner, "/labs/auth/verify", {"code": GOOD_CODE})
        assert owner.get("/labs/me").json()["initials"] == "TO"

    def test_developers_are_kept_out_of_owner_pages(self, labs):
        dev = sign_in("labs", "dev@legendlabs.dev")
        for url in ("/labs/settings", "/labs/access-requests", "/labs/audit-log"):
            assert error_code(dev.get(url)) == "forbidden", url
        assert error_code(post(dev, "/labs/invites", {})) == "forbidden"

        owner = sign_in("labs", "owner@legendlabs.dev")
        assert owner.get("/labs/audit-log").status_code == 200

    def test_reports_deploy_rules_per_environment(self, labs):
        dev = sign_in("labs", "dev@legendlabs.dev")
        envs = {e["id"]: e for e in dev.get("/labs/environments").json()["environments"]}
        staging, production = envs["staging"], envs["production"]
        assert staging["canDeploy"] == ["owner", "admin", "developer"]
        assert staging["youCanDeploy"] is True and staging["lastDeployBy"] == "Tobi Owner"
        assert production["canDeploy"] == ["owner", "admin"]
        assert production["youCanDeploy"] is False and production["requiresTwoStep"] is True

    def test_projects_and_detail(self, labs):
        dev = sign_in("labs", "dev@legendlabs.dev")
        [p] = dev.get("/labs/projects").json()["projects"]
        assert p["peopleCount"] == 2 and p["stack"] == ["Next.js", "Django"] and p["lastDeployAt"]
        assert {e["id"] for e in p["environments"]} == {"staging", "production"}

        detail = dev.get("/labs/projects/spsems").json()
        assert detail["lastDeploy"]["environmentName"] == "Staging"
        people = {x["name"]: x for x in detail["people"]}
        assert people["Tobi Owner"]["canReachProduction"] and not people["Dami Dev"]["canReachProduction"]
        assert people["Dami Dev"]["isYou"]
        assert dev.get("/labs/projects/NOPE!").status_code == 404
        assert dev.get("/labs/deploys").json()["deploys"][0]["projectName"] == "SPSEMS"


class TestInvites:
    def test_only_owners_invite_owners_and_only_on_the_allowed_domain(self, labs, auth):
        make_user(auth, "admin@legendlabs.dev", labs="admin", name="Ade Admin")
        admin = sign_in("labs", "admin@legendlabs.dev")
        body = {
            "name": "New Person",
            "email": "new@legendlabs.dev",
            "role": "owner",
            "projectIds": ["spsems"],
        }
        assert error_code(post(admin, "/labs/invites", body)) == "forbidden"
        assert (
            error_code(post(admin, "/labs/invites", {**body, "role": "developer", "email": "x@gmail.com"}))
            == "domain_not_allowed"
        )
        assert (
            error_code(post(admin, "/labs/invites", {**body, "role": "developer", "projectIds": ["ghost"]}))
            == "invalid_input"
        )

        res = post(admin, "/labs/invites", {**body, "role": "developer"})
        assert res.status_code == 201 and res.json() == {"ok": True, "emailSent": True}
        assert auth.invites == ["new@legendlabs.dev"]
        assert error_code(post(admin, "/labs/invites", {**body, "role": "developer"})) == "already_member"
        assert LabsAuditEntry.objects.filter(action="Invited New Person as Developer").exists()


class TestAccessRequests:
    def test_an_outsider_asks_once_and_an_owner_decides_once(self, labs, auth):
        make_user(auth, "visitor@legendlabs.dev", name="Vic Visitor")
        visitor = sign_in("labs", "visitor@legendlabs.dev")
        assert error_code(visitor.get("/labs/me")) == "no_access"
        assert post(visitor, "/labs/access-requests", {"role": "developer"}).status_code == 201
        assert error_code(post(visitor, "/labs/access-requests", {"role": "admin"})) == "already_requested"
        assert error_code(post(visitor, "/labs/access-requests", {"role": "owner"})) == "invalid_input"

        owner = sign_in("labs", "owner@legendlabs.dev")
        [waiting] = owner.get("/labs/access-requests").json()["waiting"]
        assert waiting["name"] == "Vic Visitor" and waiting["requestedRole"] == "developer"
        url = f"/labs/access-requests/{waiting['id']}/decision"
        assert post(owner, url, {"outcome": "approved"}).status_code == 200
        assert error_code(post(owner, url, {"outcome": "declined"})) == "already_decided"

        assert visitor.get("/labs/me").json()["role"] == "developer"
        assert ProjectMember.objects.filter(member__user__email="visitor@legendlabs.dev").count() == 1
        assert owner.get("/labs/access-requests").json()["decided"][0]["status"] == "approved"
        assert error_code(post(visitor, "/labs/access-requests", {"role": "admin"})) == "already_member"
        assert AccessRequest.objects.count() == 1


class TestSettings:
    def test_validates_saves_and_drives_the_idle_rule(self, labs):
        owner = sign_in("labs", "owner@legendlabs.dev")
        current = owner.get("/labs/settings").json()["settings"]
        bad = owner.put(
            "/labs/settings",
            {**current, "allowedEmailDomain": "not a domain"},
            content_type="application/json",
        )
        assert error_code(bad) == "invalid_input"

        saved = owner.put(
            "/labs/settings",
            {**current, "signOutAfterIdle": False, "allowedEmailDomain": " @LegendLabs.Dev "},
            content_type="application/json",
        ).json()["settings"]
        assert saved["allowedEmailDomain"] == "legendlabs.dev" and saved["signOutAfterIdle"] is False

        AppSession.objects.update(last_seen_at=timezone.now() - timedelta(hours=2))
        assert owner.get("/labs/me").status_code == 200
        Settings.objects.update(sign_out_after_idle=True)
        AppSession.objects.update(last_seen_at=timezone.now() - timedelta(hours=2))
        assert error_code(owner.get("/labs/me")) == "session_expired"


class TestPasswords:
    def test_forgot_password_answers_the_same_whether_or_not_the_account_exists(self, labs, auth):
        c = client("labs")
        known = post(c, "/labs/auth/forgot-password", {"email": "dev@legendlabs.dev"})
        unknown = post(c, "/labs/auth/forgot-password", {"email": "nobody@legendlabs.dev"})
        assert known.status_code == unknown.status_code == 202
        assert known.json() == unknown.json() == {"ok": True}
        assert auth.reset_emails == ["dev@legendlabs.dev"]

    def test_maps_reset_outcomes_and_ends_every_session(self, labs, auth):
        signed_in = sign_in("labs", "dev@legendlabs.dev")
        c = client("labs")
        body = {"token": "hash-dev@legendlabs.dev", "password": "a much longer password"}
        assert (
            error_code(post(c, "/labs/auth/reset-password", {**body, "password": "short"})) == "invalid_input"
        )
        for outcome, code in (
            ("invalid_link", "link_invalid"),
            ("same_password", "password_reused"),
            ("weak_password", "password_weak"),
        ):
            auth.reset_outcome = outcome
            assert error_code(post(c, "/labs/auth/reset-password", body)) == code
        auth.reset_outcome = "ok"
        assert post(c, "/labs/auth/reset-password", body).json() == {"next": "sign-in"}
        assert error_code(signed_in.get("/labs/me")) == "signed_out"
        assert LabsMember.objects.count() == 2
        assert LabsAuditEntry.objects.filter(action="Reset their password").exists()
