"""
Database-level guards that Django models can't express:

- The backend is the only way in. Supabase exposes the public schema through its Data API to
  the `anon` and `authenticated` roles; row level security with no policies, plus revoked
  privileges, closes that door. The backend connects as the table owner, which RLS doesn't bind.
- Audit logs are append-only, enforced by triggers rather than trusted to app code.
"""

from django.db import migrations

TABLES = [
    "app_sessions",
    "mfa_recovery_codes",
    "console_members",
    "institutions",
    "support_requests",
    "support_messages",
    "console_audit_log",
    "labs_members",
    "labs_projects",
    "labs_project_members",
    "labs_environments",
    "labs_deploys",
    "labs_access_requests",
    "labs_settings",
    "labs_audit_log",
    "django_migrations",
]

FORWARD = f"""
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array{TABLES!r} loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;

create function public.reject_audit_change() returns trigger language plpgsql as $$
begin
  raise exception 'audit log entries are append-only';
end $$;
revoke all on function public.reject_audit_change() from public, anon, authenticated;

create trigger console_audit_log_append_only before update or delete on public.console_audit_log
  for each row execute function public.reject_audit_change();
create trigger console_audit_log_no_truncate before truncate on public.console_audit_log
  for each statement execute function public.reject_audit_change();
create trigger labs_audit_log_append_only before update or delete on public.labs_audit_log
  for each row execute function public.reject_audit_change();
create trigger labs_audit_log_no_truncate before truncate on public.labs_audit_log
  for each statement execute function public.reject_audit_change();

insert into public.labs_settings (id) values (true) on conflict do nothing;
"""

BACKWARD = """
drop trigger if exists console_audit_log_append_only on public.console_audit_log;
drop trigger if exists console_audit_log_no_truncate on public.console_audit_log;
drop trigger if exists labs_audit_log_append_only on public.labs_audit_log;
drop trigger if exists labs_audit_log_no_truncate on public.labs_audit_log;
drop function if exists public.reject_audit_change();
"""


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0001_initial"),
        ("console", "0001_initial"),
        ("labs", "0001_initial"),
    ]

    operations = [migrations.RunSQL(FORWARD, BACKWARD)]
