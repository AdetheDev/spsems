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

# Vercel sets VERCEL=1. A deployment is always production, so a forgotten DJANGO_ENV can't turn off
# Secure cookies.
ON_VERCEL = os.environ.get("VERCEL") == "1"
PRODUCTION = ON_VERCEL or os.environ.get("DJANGO_ENV", "development") == "production"
DEBUG = not PRODUCTION and os.environ.get("DJANGO_DEBUG", "false") == "true"
SECRET_KEY = os.environ["DJANGO_SECRET_KEY"]


def _hostname(value: str) -> str:
    """Just the host, even if a whole URL was pasted in: " https://api.example.com/ "."""
    return value.strip().strip("\"'").split("://")[-1].split("/")[0].lower()


# On Vercel, also the addresses Vercel itself gives this project, so they needn't be typed in.
_hosts = os.environ.get("ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")
if ON_VERCEL:
    _hosts += [
        os.environ.get(name, "")
        for name in ("VERCEL_PROJECT_PRODUCTION_URL", "VERCEL_BRANCH_URL", "VERCEL_URL")
    ]
ALLOWED_HOSTS = [host for host in map(_hostname, _hosts) if host]

# No admin, Django auth or Django sessions: Supabase owns accounts and the backend keeps
# its own session table (core.AppSession).
INSTALLED_APPS = ["core", "console", "labs", "erp"]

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
# new thread, and a kept connection outlives its thread, so there it would leak pooler slots. On
# Vercel, idle instances are paused and would hold theirs open too.
DATABASES = {
    "default": dj_database_url.parse(
        os.environ["DATABASE_URL"],
        conn_max_age=60 if PRODUCTION and not ON_VERCEL else 0,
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
# True when X-Forwarded-For can be believed: on Vercel, which overwrites whatever the client sent, or
# when only a proxy you control (the Next.js apps) can reach the backend.
TRUST_PROXY = os.environ.get("TRUST_PROXY", "false") == "true"
SECURE_COOKIES = PRODUCTION

# Scheduled jobs (labs/jobs.py): the caller must send "Authorization: Bearer <CRON_SECRET>".
# Unset, the job endpoint refuses every call.
CRON_SECRET = os.environ.get("CRON_SECRET") or None

# Optional Vercel API token (+ optional team id) used to automatically fetch deployments and build
# logs from Vercel for every environment whose domain has been entered into Legend Labs.
VERCEL_API_TOKEN = os.environ.get("VERCEL_API_TOKEN") or None
VERCEL_TEAM_ID = os.environ.get("VERCEL_TEAM_ID") or None

# Emails the backend sends itself (alerts, summaries, access requests), through an SMTP account
# such as Gmail with an app password. Unset, nothing is emailed; alerts still show in Labs.
_mail_user = os.environ.get("EMAIL_HOST_USER", "")
MAILERS = {
    "default": {
        "BACKEND": "django.core.mail.backends.smtp.EmailBackend",
        "OPTIONS": {
            "host": os.environ.get("EMAIL_HOST", "smtp.gmail.com"),
            "port": int(os.environ.get("EMAIL_PORT", "587")),
            "username": _mail_user,
            "password": os.environ.get("EMAIL_HOST_PASSWORD", ""),
            "use_tls": True,
            "timeout": 10,
        },
    }
}
DEFAULT_FROM_EMAIL = os.environ.get("ALERTS_FROM_EMAIL") or _mail_user or "alerts@localhost"

SILENCED_SYSTEM_CHECKS = [
    # CSRF is handled by ApiMiddleware's exact-Origin check (JSON API, SameSite=Strict cookies).
    "security.W003",
    # TLS ends at the hosting platform's proxy; the backend itself never serves plain HTTP publicly.
    "security.W008",
]
