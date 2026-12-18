"""Changes to the apps are written down in Labs (labs/changelog.py)."""

import pytest
from django.core.management import call_command

from labs.changelog import CONSOLE, LABS
from labs.models import LabsAuditEntry, Project, Settings

from .fakes import make_user, sign_in

pytestmark = pytest.mark.django_db


def test_labs_changes_go_in_the_audit_log_once(auth):
    call_command("record_changes")
    call_command("record_changes")
    assert LabsAuditEntry.objects.filter(actor_name="Legend Labs update").count() == len(LABS)


def test_console_changes_show_only_on_the_consoles_project(auth, settings):
    Settings.objects.update(allowed_email_domain="legendlabs.dev")
    make_user(auth, "dev@legendlabs.dev", labs="developer")
    Project.objects.create(id="spsems-console", name="SPSEMS console")
    Project.objects.create(id="shop", name="Shop")
    dev = sign_in("labs", "dev@legendlabs.dev")
    shown = dev.get("/labs/projects/spsems-console").json()["consoleChanges"]
    assert [c["text"] for c in shown] == [text for _, text in CONSOLE]
    assert dev.get("/labs/projects/shop").json()["consoleChanges"] == []
