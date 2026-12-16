"""Test settings: safe placeholder values, then the real settings."""

import os

os.environ.setdefault("DJANGO_SECRET_KEY", "test-secret-key-not-for-production")
# Never the real database, even if DATABASE_URL is set in the shell.
os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL", "postgresql://postgres@127.0.0.1:55432/spsems"
)
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_ANON_KEY", "anon")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "service")
os.environ.setdefault("CONSOLE_APP_URL", "http://localhost:3001")
os.environ.setdefault("LABS_APP_URL", "http://localhost:3000")
os.environ.setdefault("RECOVERY_CODE_PEPPER", "p" * 64)
os.environ["DJANGO_ENV"] = "development"
os.environ["TRUST_PROXY"] = "false"

from config.settings import *  # noqa: F403
