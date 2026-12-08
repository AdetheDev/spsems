# Deploying SPSEMS

Three parts, deployed separately:

| Part | Folder | Where | Cloudflare Worker name |
| --- | --- | --- | --- |
| Legend Labs | `Frontend/labs` | Cloudflare Workers (OpenNext) | `spsems-labs` |
| SPSEMS console | `Frontend/console` | Cloudflare Workers (OpenNext) | `spsems-console` |
| Backend (Django) | `Backend` | Any container host (see below) | n/a |

`Frontend/web` is not set up for Cloudflare yet.

## 1. Backend first

The frontends need its URL. Cloudflare Workers can't run Django with a Postgres driver, so run
the container from `Backend/Dockerfile` on a container host: Cloudflare Containers, Render,
Railway or Fly.io. It listens on `$PORT` (default 4000).

Environment variables (see `Backend/.env.example`; never bake them into the image):

- `DJANGO_SECRET_KEY`, `RECOVERY_CODE_PEPPER`: new values for production, not the local ones.
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- `DATABASE_URL`: the Supabase **transaction pooler, port 6543**. The session pooler (5432)
  runs out of connections.
- `ALLOWED_HOSTS`: the backend's hostname.
- `CONSOLE_APP_URL`, `LABS_APP_URL`: the two Workers' public URLs, e.g.
  `https://spsems-console.<account>.workers.dev`. Requests from any other origin are refused,
  and single sign-in links point at these.
- `DJANGO_ENV=production` is set by the Dockerfile (Secure `__Host-` cookies, HSTS).

Run migrations as a separate step when the schema changes: `python manage.py migrate`.

## 2. The two frontends on Cloudflare

For each app, create a Worker in the Cloudflare dashboard: **Workers & Pages → Create →
Import a repository → `AdetheDev/spsems-staging`**. Then, under **Settings → Build**:

| Setting | Labs | Console |
| --- | --- | --- |
| Worker name | `spsems-labs` | `spsems-console` |
| Production branch | the branch to deploy (e.g. `main` once merged) | same |
| Root directory | `Frontend/labs` | `Frontend/console` |
| Build command | `npx opennextjs-cloudflare build` | same |
| Deploy command | `npx opennextjs-cloudflare deploy` | same |

The Worker name must match `name` in the app's `wrangler.jsonc`.

Variables, under **Settings → Variables and secrets**, and again under **Settings → Build →
Variables**:

- `BACKEND_URL`: the backend's public URL, e.g. `https://spsems-api.example.com`. It's needed in
  both places: the `/api` rewrite is fixed at build time, and server rendering and `proxy.ts`
  read it at run time. Without it the apps build but call `localhost`.

`wrangler.jsonc` sets `keep_vars`, so deploys keep the variables set in the dashboard.

### Try it locally first

From an app folder (works best in WSL on Windows):

```
echo BACKEND_URL=http://localhost:4000 > .dev.vars
npm run preview
```

## 3. Supabase

Under Authentication → URL configuration, add the production pages to Redirect URLs:
`https://<labs-url>/reset-password` and `https://<console-url>/reset-password`.

## Known limits

- **`proxy.ts` runs on Cloudflare as experimental OpenNext support.** Next 16's proxy always
  uses the Node runtime. It's small (a cookie check and one fetch) and passed local tests, but
  re-test it after Next.js or OpenNext upgrades.
- **Cache Components are off** (`next.config.ts`). OpenNext doesn't support them on Cloudflare
  yet (pages hang), and every page is per-user anyway.
- **Rate limits by IP.** On Cloudflare, requests reach the backend from Cloudflare's addresses,
  not the visitor's, so the per-IP limits on sign-in count everyone together. The per-account
  limits still apply. Check the client address the backend sees after the first deploy before
  turning on `TRUST_PROXY`, because the backend is reachable from the internet and a forwarded
  header can be forged.
