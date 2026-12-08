"""
Tests run against a real Postgres (TEST_DATABASE_URL). Supabase's auth schema and roles are
stubbed with just the columns the backend reads, and Supabase Auth itself is faked.
"""

import pytest
from django.core.cache import cache
from django.db.models.signals import pre_migrate

STUB_AUTH = """
do $$ begin
  if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
end $$;
create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key, email text, raw_user_meta_data jsonb not null default '{}'
);
create table if not exists auth.mfa_factors (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade,
  factor_type text not null, status text not null
);
"""


def _stub_auth(sender, using, **kwargs):
    if sender.name != "core":
        return
    from django.db import connections

    with connections[using].cursor() as cur:
        cur.execute(STUB_AUTH)


pre_migrate.connect(_stub_auth)


@pytest.fixture(autouse=True)
def _reset():
    from core.supabase import set_gateway

    from .fakes import FakeAuth

    cache.clear()
    fake = FakeAuth()
    set_gateway(fake)
    yield fake
    set_gateway(None)


@pytest.fixture
def auth(_reset):
    return _reset
