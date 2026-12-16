# SPSEMS backend

One API for both frontends: the **SPSEMS console** (`Frontend/console`) and the **Legend Labs
console** (`Frontend/labs`). Supabase provides the accounts, two-step sign-in and the Postgres
database.

- **Stack:** Python 3.12+, Django 6.1 (plain JSON views, no DRF), psycopg 3, Pydantic for request
  bodies, httpx for Supabase Auth, PyJWT for token checks.
- **Routes:** `/console/auth/*` and `/console/*` for the SPSEMS console; `/labs/auth/*` and `/labs/*`
  for Labs. `GET /health` for uptime checks.

## Layout

```
config/       settings, root URLs, WSGI entry point
core/         shared: sessions, Supabase Auth client, auth views, rate limits, middleware
console/      SPSEMS console models, views, URLs
labs/         Legend Labs models, views, URLs
*/migrations  the database schema (core/migrations/0002_lockdown.py holds RLS, grants, triggers)
supabase/     seed.example.sql, first-run data
tests/        pytest suite (real Postgres, faked Supabase Auth)
```

## How it fits together

```
browser ──/api/*──▶ Next.js app (rewrite, same origin) ──▶ backend :4000 ──▶ Supabase Auth
                                                                    └──────▶ Supabase Postgres
```

- **Sessions.** Supabase issues the tokens and the backend keeps them in `httpOnly`,
  `SameSite=Strict` cookies (`__Host-` prefixed in production). Page scripts never see a token.
  Each sign-in also gets a row in `app_sessions`, so sign-out and the 30-minute idle rule
  take effect immediately rather than when the token expires.
- **Two-step sign-in.** Authenticator apps (TOTP) through Supabase MFA. Console accounts always
  need it. Labs accounts need it once they have turned it on. Recovery codes are generated here,
  stored as HMACs, and each works once: using one removes the lost authenticator so the person
  can set up a new one.
- **Database access.** Only the backend touches the tables, through the Django ORM (parameterised
  queries). Row level security is on for every table with no policies, and the
  `anon`/`authenticated` roles have no grants, so the public Supabase API can't read any of it.
  Audit logs are append-only, enforced by triggers. Supabase's own `auth.users` and
  `auth.mfa_factors` are read through unmanaged models and never migrated or written by Django.
- **CSRF and CORS.** State-changing requests must carry the app's own `Origin`, cookies are
  `SameSite=Strict`, and bodies must be JSON (64 KB max). CORS is off: browsers only reach the API
  through their own app's origin. This replaces Django's cookie-based CSRF middleware.
- **Abuse limits.** Sign-in, code entry and password-reset requests are rate-limited per IP and
  per account. The counters live in Postgres (`rate_limits`, hashed keys), shared by every instance.
- **Errors.** Every error is JSON, `{"error": {"code", "message"}}`, with a stable `code` the
  frontends switch on. Unexpected errors return a bare 500 and log only the exception type, never
  request bodies or tokens.

## Setup

1. **Install** (from `Backend/`):
   ```
   python -m venv .venv
   .venv\Scripts\activate          # Windows; on macOS/Linux: source .venv/bin/activate
   pip install -r requirements-dev.txt
   ```
2. **Environment:** copy `.env.example` to `.env` and fill it in. Generate `DJANGO_SECRET_KEY` and
   `RECOVERY_CODE_PEPPER` with the commands in that file. The service-role key, database URL and
   pepper are secrets: never commit them, and never put them in a frontend. The app refuses to
   start if any required value is missing.
3. **Database:** `python manage.py migrate` creates the tables in your Supabase database, then run
   a filled-in copy of `supabase/seed.example.sql` in the Supabase SQL editor.
4. **Supabase Auth settings** (dashboard → Authentication):
   - *Multi-Factor:* enable TOTP (authenticator app).
   - *URL configuration → Redirect URLs:* add `http://localhost:3000/reset-password` and
     `http://localhost:3001/reset-password` (plus the production URLs).
   - *Email templates:* the frontends read the token from the link, so point the links at them:
     - Reset password: `{{ .RedirectTo }}?type=recovery&token={{ .TokenHash }}&email={{ .Email }}`
     - Invite user: `{{ .RedirectTo }}?type=invite&token={{ .TokenHash }}&email={{ .Email }}`
   - *Sessions:* an access-token lifetime of 10–15 minutes is a good fit for admin consoles.
   - *Passwords:* set the minimum length to 12 to match the forms.
   - *JWT signing keys:* asymmetric signing keys are checked against the project's public JWKS.
     Only a project still on the legacy shared secret needs `SUPABASE_JWT_SECRET`.
5. **Run:** `python manage.py runserver 4000`. Then in `Frontend/labs` run `npm run dev` (port 3000)
   and in `Frontend/console` run `npm run dev` (port 3001). Each app reads `BACKEND_URL` (default
   `http://localhost:4000`).

## Checks

The tests run against a real Postgres, with Supabase's `auth` schema stubbed and Supabase Auth
faked. They never touch the database in `.env`. Point `TEST_DATABASE_URL` at any local Postgres
the tests may create a `test_*` database on (default `postgresql://postgres@127.0.0.1:55432/spsems`).

```
ruff check .
ruff format --check .
pytest
python manage.py makemigrations --check --dry-run
```

## Changing the schema

Edit the models, run `python manage.py makemigrations`, and commit the new migration. Every new
table must be added to the RLS/revoke list: add a migration like `core/0002_lockdown.py` for it.
`tests/test_schema.py` fails if any table is left open.

## One sign-in for both apps

Someone on both teams signs in once. The sidebar link ("Legend Labs" in the console, "SPSEMS
Console" in Labs) calls `POST /{app}/auth/handoff {to}`, which needs a full session (two-step
done) and membership of the other app. It returns a link to the other app's `/handoff` page with
a one-time code in the URL fragment, so it never reaches a server log. The code lasts 60 seconds,
works once and only for that app, and the database keeps only its SHA-256 hash. The other app
posts it to `/{to}/auth/handoff/redeem`, which starts a new session there. Two-step carries over
only if it was done in the first app. Each app keeps its own session, sign-out and idle timeout;
**Sign out everywhere** on the account page ends both.

## Not built yet

- Emailing support replies to project offices (replies are saved, not sent).
- Reminders to turn on two-step sign-in (Labs shows who has it off).
- Recording deploys is manual (the Environments page): nothing reports them from CI yet.

## Production notes

- Hosting on Vercel is covered in `../DEPLOY.md`. Production mode (Secure `__Host-` cookies, HSTS)
  is always on there; on any other host set `DJANGO_ENV=production`.
- Set `ALLOWED_HOSTS` to the backend's hostname. `python manage.py check --deploy` should report
  nothing but the optional HSTS preload.
- The backend has a public URL on Vercel. Changes need the right `Origin`, and everything but
  sign-in needs a session.
- Set `TRUST_PROXY=true` only where `X-Forwarded-For` can't be forged: on Vercel, or when only a
  proxy you run can reach the backend.
- Packages are listed in both `pyproject.toml` (used by Vercel) and `requirements.txt` (used by
  pip). Change both together.
