# Deploying SPSEMS to Vercel

Three Vercel projects from the same repository, one per folder:

| Part | Root directory | Address |
| --- | --- | --- |
| Backend (Django) | `Backend` | `<backend-url>` |
| SPSEMS console (Next.js) | `Frontend/console` | `<console-url>` |
| Legend Labs (Next.js) | `Frontend/labs` | `https://legend-labs.vercel.app` |

`<backend-url>` and `<console-url>` below stand for each project's production domain: in Vercel,
open the project, then **Settings → Domains**. `spsems-api.vercel.app` is not ours.

Each folder's `vercel.json` sets the framework and runs the functions in Dublin (`dub1`), next to
the Supabase database (`eu-west-1`). If the database moves, change `regions` in all three.

`Frontend/web` isn't set up for deployment yet.

## 1. Create the projects

For each row above: **Add New → Project →** import the repository, set **Root Directory**, and
leave the build settings alone. Add the variables below **before the first deploy**: the backend
build loads Django's settings, which refuse to start if a required one is missing.

Under **Settings → Environments → Production**, choose the branch to deploy.

The projects need each other's URLs. Use the production domains (`https://<project>.vercel.app`,
shown under **Settings → Domains**, or your own), not the long per-deployment URLs. If a name was
taken and Vercel gave you a different domain, correct the variables and redeploy.

## 2. Variables

Set these for the **Production** environment. Changing one needs a redeploy.

**Backend** (details in `Backend/.env.example`):

| Name | Value |
| --- | --- |
| `DJANGO_SECRET_KEY`, `RECOVERY_CODE_PEPPER` | New values for production, not the local ones. Sensitive. |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | From Supabase. |
| `SUPABASE_SERVICE_ROLE_KEY` | From Supabase. Sensitive. |
| `DATABASE_URL` | Supabase's **transaction pooler, port 6543**. The session pooler (5432) runs out of connections. Sensitive. |
| `ALLOWED_HOSTS` | Only needed for extra hostnames. The project's own Vercel addresses are accepted automatically, as long as **Automatically expose System Environment Variables** is on. |
| `CONSOLE_APP_URL`, `LABS_APP_URL` | The frontends' production URLs. Changes sent from any other origin are refused, and single sign-in links point at these. |
| `TRUST_PROXY` | `true`. Vercel overwrites `X-Forwarded-For`, so visitors can't forge it. |
| `SUPABASE_JWT_SECRET` | Only for a Supabase project on the legacy JWT secret. |
| `CRON_SECRET` | Lets the scheduler run uptime checks and the weekly summary. See section 5. Sensitive. |
| `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` | The account that sends alert and access-request emails. See section 6. The password is sensitive. |
| `EMAIL_HOST`, `EMAIL_PORT`, `ALERTS_FROM_EMAIL` | Only when not using Gmail, or to send from another address. Default: `smtp.gmail.com`, `587`, the account itself. |

Production mode (Secure `__Host-` cookies, HSTS) is always on when running on Vercel.

**Console and Labs**, one each:

| Name | Value |
| --- | --- |
| `BACKEND_URL` | `https://<backend-url>` (no trailing slash). Read at build time too, so changing it needs a redeploy; without it the app builds but calls `localhost`. |

## 3. Database

Vercel doesn't run migrations. Run them yourself **before** deploying code that needs them, from
`Backend` with the production `DATABASE_URL` in your environment:

```
python manage.py migrate
python manage.py record_changes   # new Labs changes into its audit log
```

`python manage.py showmigrations` lists any not applied yet. `core/0005_rate_limits` is required:
sign-in fails without its table.

## 4. Supabase

Under Authentication → URL configuration, add the production pages to Redirect URLs:
`https://<labs-url>/reset-password` and `https://<console-url>/reset-password`.

## 5. Scheduled jobs

The Supabase pg_cron job `spsems-labs-jobs` calls `https://legend-labs.vercel.app/api/jobs/run`
every 5 minutes with a secret from Supabase Vault. The backend's `CRON_SECRET` must be the same
value; until it's set, every call is refused and no uptime checks run.

1. In Supabase → SQL Editor, see which Vault secret the job uses:
   `select command from cron.job where jobname = 'spsems-labs-jobs';`
2. Read its value (don't share the result):
   `select name, decrypted_secret from vault.decrypted_secrets;`
3. Add that value as `CRON_SECRET` on the backend project (Production), then redeploy.
4. Check it: `curl -X POST https://legend-labs.vercel.app/api/jobs/run` without a secret should
   answer "Wrong job secret." ("CRON_SECRET is missing" means it isn't set or not redeployed.)
   Then, after 5 minutes, see that the scheduler's own calls get a 200:
   `select status_code, content, created from net._http_response order by created desc limit 5;`

## 6. Email

With Gmail: turn on 2-Step Verification for the sending account, create an app password at
https://myaccount.google.com/apppasswords, then set `EMAIL_HOST_USER` to the full address and
`EMAIL_HOST_PASSWORD` to the 16-character app password without spaces (not the account's normal
password). Redeploy.

Invites and password resets are sent by Supabase, with its own SMTP settings.

## 7. Check it

1. `https://<backend-url>/health` returns `{"ok": true}`.
2. Sign in to both apps, and use the sidebar link to move between them.
3. Check the per-IP limits see visitors, not Vercel (see below).

## Good to know

- **Preview deployments can't sign in.** The backend accepts changes only from the two production
  URLs. Don't give previews the production secrets; for a working preview, set up a separate
  backend and Supabase project.
- **Rate limits by IP.** Browsers reach the backend through the frontends' `/api` rewrite. Vercel's
  docs don't say which address the backend then sees. If it's Vercel's rather than the visitor's,
  everyone shares the per-IP sign-in limit (20 per 15 minutes). To check, log
  `X-Forwarded-For` once on a test deploy and sign in from two networks. The per-account limits
  work either way.
- **Backend packages** are installed from `Backend/pyproject.toml`; Vercel ignores
  `requirements.txt` when both exist. Change both together (a test checks they match).
