"""
Settings for the SPSEMS backend: one JSON API for the SPSEMS console and the Legend Labs console.

Everything secret or environment-specific comes from environment variables (or Backend/.env
in development). The app refuses to start if any required one is missing.
"""

import os
from pathlib import Path
from urllib.parse import urlparse

import dj_database_url
from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

REQUIRED = [
    "DJANGO_SECRET_KEY",
    "DATABASE_URL",
    "SUPABASE_URL",
    "SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "CONSOLE_APP_URL",
    "LABS_APP_URL",
    "RECOVERY_CODE_PEPPER",
]
_missing = [name for name in REQUIRED if not os.environ.get(name)]
if _missing:
    # Names only: never print the values, they include secrets.
    raise ImproperlyConfigured(f"Missing environment variables: {', '.join(_missing)}")
if len(os.environ["RECOVERY_CODE_PEPPER"]) < 32:
    raise ImproperlyConfigured("RECOVERY_CODE_PEPPER must be at least 32 characters")

PRODUCTION = os.environ.get("DJANGO_ENV", "development") == "production"
DEBUG = not PRODUCTION and os.environ.get("DJANGO_DEBUG", "false") == "true"
SECRET_KEY = os.environ["DJANGO_SECRET_KEY"]
ALLOWED_HOSTS = os.environ.get("ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")

# No admin, Django auth or Django sessions: Supabase owns accounts and the backend keeps
# its own session table (core.AppSession).
INSTALLED_APPS = ["core", "console", "labs"]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    # JSON errors, the Origin check (CSRF) and no-store / CSP headers. Django's cookie-based
    # CSRF middleware isn't used: this is a JSON-only API with SameSite=Strict cookies and an
    # exact Origin check on every state-changing request.
    "core.middleware.ApiMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
TEMPLATES: list = []

_db_host = urlparse(os.environ["DATABASE_URL"]).hostname or ""
_local_db = _db_host in {"localhost", "127.0.0.1"}
# Persistent connections suit long-lived workers (gunicorn). The dev server runs each request on a
# new thread, and a kept connection outlives its thread, so there it would leak pooler slots.
DATABASES = {
    "default": dj_database_url.parse(
        os.environ["DATABASE_URL"],
        conn_max_age=60 if PRODUCTION else 0,
        conn_health_checks=True,
        ssl_require=not _local_db,
    )
}
DATABASES["default"].setdefault("OPTIONS", {})
# Supabase's pooler (transaction mode) can't use prepared statements or server-side cursors.
DATABASES["default"]["OPTIONS"]["prepare_threshold"] = None
DATABASES["default"]["DISABLE_SERVER_SIDE_CURSORS"] = True

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
USE_TZ = True
TIME_ZONE = "UTC"
APPEND_SLASH = False
DATA_UPLOAD_MAX_MEMORY_SIZE = 64 * 1024

# Rate-limit counters. Local memory is per process: use a shared cache (e.g. Redis) when
# running more than one worker or instance.
CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}

SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "no-referrer"
SECURE_CROSS_ORIGIN_OPENER_POLICY = "same-origin"
X_FRAME_OPTIONS = "DENY"
if PRODUCTION:
    SECURE_HSTS_SECONDS = 15_552_000
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": "INFO"},
    # httpx logs every request URL at INFO; keep only its warnings.
    "loggers": {"httpx": {"level": "WARNING"}, "httpcore": {"level": "WARNING"}},
}

# App settings.
SUPABASE_URL = os.environ["SUPABASE_URL"].rstrip("/")
SUPABASE_ANON_KEY = os.environ["SUPABASE_ANON_KEY"]
SUPABASE_SERVICE_ROLE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
# Only for older projects that still sign tokens with the shared HS256 secret. New projects
# use asymmetric signing keys, checked against the project's public JWKS.
SUPABASE_JWT_SECRET = os.environ.get("SUPABASE_JWT_SECRET") or None
APP_URLS = {
    "console": os.environ["CONSOLE_APP_URL"].rstrip("/"),
    "labs": os.environ["LABS_APP_URL"].rstrip("/"),
}
RECOVERY_CODE_PEPPER = os.environ["RECOVERY_CODE_PEPPER"]
# True when only a proxy you control (the Next.js apps) can reach the backend.
TRUST_PROXY = os.environ.get("TRUST_PROXY", "false") == "true"
SECURE_COOKIES = PRODUCTION

SILENCED_SYSTEM_CHECKS = [
    # CSRF is handled by ApiMiddleware's exact-Origin check (JSON API, SameSite=Strict cookies).
    "security.W003",
    # TLS ends at the hosting platform's proxy; the backend itself never serves plain HTTP publicly.
    "security.W008",
]
