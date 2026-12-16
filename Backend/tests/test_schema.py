"""The database guards from core/migrations/0002_lockdown.py."""

import pytest
from django.db import DatabaseError, IntegrityError, connection, transaction

from console.models import ConsoleAuditEntry
from labs.models import LabsAuditEntry, Settings

pytestmark = pytest.mark.django_db

TABLES = """
  select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'
"""


def query(sql: str, params=None) -> list[tuple]:
    with connection.cursor() as cur:
        cur.execute(sql, params)
        return cur.fetchall()


def test_row_level_security_is_on_for_every_table_with_no_policies():
    tables = query(TABLES)
    assert len(tables) >= 16
    assert [name for name, rls in tables if not rls] == []
    assert query("select count(*) from pg_policies where schemaname = 'public'") == [(0,)]


def test_the_public_api_roles_have_no_access_to_any_table():
    grants = query(
        "select table_name, grantee from information_schema.role_table_grants "
        "where table_schema = 'public' and grantee in ('anon', 'authenticated')"
    )
    assert grants == []


def test_audit_entries_cannot_be_changed_deleted_or_truncated():
    # Truncate first: Postgres refuses it anyway once this transaction has pending row triggers.
    for model in (ConsoleAuditEntry, LabsAuditEntry):
        with pytest.raises(DatabaseError, match="append-only"), transaction.atomic():
            query(f"truncate {model._meta.db_table}")
    ConsoleAuditEntry.objects.create(actor_name="A", action="Signed in to the console")
    LabsAuditEntry.objects.create(actor_name="A", action="Signed in")
    for model in (ConsoleAuditEntry, LabsAuditEntry):
        for change in (
            lambda m=model: m.objects.update(action="edited"),
            lambda m=model: m.objects.all().delete(),
        ):
            with pytest.raises(DatabaseError, match="append-only"), transaction.atomic():
                change()


def test_exactly_one_settings_row_and_bad_domains_are_refused():
    assert Settings.objects.count() == 1
    with pytest.raises(IntegrityError), transaction.atomic():
        Settings.objects.create(id=False)
    with pytest.raises(IntegrityError), transaction.atomic():
        Settings.objects.update(allowed_email_domain="not a domain")
