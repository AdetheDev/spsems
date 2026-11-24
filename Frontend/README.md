# SPSEMS Web (Next.js)

Frontend for the Smart Project Supervision and Evaluation Management System.
This package owns the web app only: routes, components, state, API integration,
theming, accessibility and frontend tests.

## Setup

```bash
npm install
npm run dev
```

Environment variables (never commit real values):

| Variable                   | Purpose                         | Default |
| -------------------------- | ------------------------------- | ------- |
| `NEXT_PUBLIC_API_BASE_URL` | Base URL for the Django/DRF API | `/api`  |

Authentication tokens live in httpOnly cookies set by the API. Nothing auth
related is stored in `localStorage`.

## Scripts

| Command                | What it does              |
| ---------------------- | ------------------------- |
| `npm run dev`          | Development server        |
| `npm run build`        | Production build          |
| `npm run lint`         | ESLint                    |
| `npm run typecheck`    | TypeScript strict check   |
| `npm run format`       | Prettier write            |
| `npm run format:check` | Prettier check            |
| `npm test`             | Unit tests (Vitest)       |
| `npm run test:e2e`     | Playwright critical paths |

Install Playwright browsers once before running E2E tests:

```bash
npx playwright install chromium
```

## Structure

- `app/` — App Router routes, grouped by role `(student)`, `(supervisor)`,
  `(coordinator)`, `(admin)`, plus `(auth)` for sign-in and 2FA.
- `components/ui/` — design-system primitives built on CSS-variable tokens.
- `components/features/` — feature-level composition (e.g. `auth/`).
- `lib/api/` — API client. Endpoint types are provisional until the backend
  OpenAPI schema is available; replace them with generated types.
- `lib/auth/` — role definitions, theme types and contrast helpers.
- `hooks/`, `types/` — shared hooks and types.

## Theming

Institution branding is applied at runtime. `app/providers.tsx` reads institution
settings and writes `--color-primary`, `--color-secondary` and `--color-accent`
onto the document root, along with readable foreground colours calculated from
the chosen values. Components must not contain brand colours — always use the
tokens in `app/globals.css`.

Until the onboarding endpoint exists, `lib/auth/theme.ts` exports
`defaultInstitutionTheme` as seed/demo data only.

## Status

Implemented: token foundation, theme runtime, auth shell, sign-in screen and
2FA verification screen, with loading/error states and responsive layouts.

Still to do before these screens are shippable:

- Wire real endpoint shapes from the backend OpenAPI schema (replace
  `lib/api/client.ts` types with generated ones).
- Add server- and client-side role protection for the four role route groups.
- Design the `forgot-password`, `recovery-code` and post-login dashboard routes.
- Confirm whether 2FA is in scope and log the decision.
