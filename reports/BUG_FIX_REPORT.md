# Bug Fix Report

| # | Severity | Area | Symptom | Root Cause | Fix | Retest |
|---|----------|------|---------|------------|-----|--------|
| 1 | P1 | Auth / PWA | Login appeared broken; form submitted as GET with credentials in URL | (a) hydration mismatch in `PartnerIllustration`; (b) `sw.js` served `/_next/static/` chunks cache-first → stale JS, React never hydrated | Mount-gated motion animation; SW network-first + cache bump v1→v2 | Login verified to `/admin/dashboard` and `/partner/dashboard` in real Chromium; 260-check UI suite passes |
| 2 | P2 | Responsive | "My Leads" heading could be squeezed by action buttons; buttons crowded on mobile | `PageHeader` flex row let action sit beside title; leads actions were a single wrapping row | `PageHeader` → column on mobile / row on `sm+`, action wrapper `w-full sm:w-auto`; leads actions → `grid-cols-2` mobile, `sm:flex` desktop, Add School primary full-width on mobile | 7 routes × 9 viewports: no overflow, h1 ≥ full width |
| 3 | P2 | Tabs | Visible horizontal scrollbar, tab text could wrap | `Tabs` nav lacked scrollbar hiding / nowrap | `scrollbar-width:none`, `[&::-webkit-scrollbar]:hidden`, `whitespace-nowrap`, `shrink-0`, `gap-4 sm:gap-5` | Verified in UI sweep (no overflow, scroll still works) |
| 4 | P2 | Environment | Intermittent `/api/health` 503 (`database: unavailable`) under load; `.pgdata` inside OneDrive + untracked | OneDrive file locking/I/O stalls on live DB files | Moved cluster to `%LOCALAPPDATA%/arclivo-pgdata`; `scripts/dev-postgres.mjs` supports `PGDATA_DIR` and existing-cluster start; gitignore updated | Health 200 across repeated + burst checks; UI suite completed end-to-end |
| 5 | P3 | Tooling | `verify-ui-playwright.mjs` used wrong env var name (`BASE_URL` vs `E2E_BASE_URL`) and clicked before hydration | Script defaults to port 3099; no hydration wait | Documented `E2E_BASE_URL`; added React-props wait + failure body logging | Suite now passes fully |

## Regression coverage

- `pnpm typecheck` — clean after all fixes
- `pnpm lint` — clean
- `pnpm test` — 46/46 unit tests pass
- `pnpm test:e2e` — 23-step workflow passes (covers leads, calls, follow-ups, demos, pricing, quotations, registration, payment verification, conversion, commissions, payout, automation, notifications, admin analytics)
- `scripts/verify-ui-playwright.mjs` — 260 viewport checks pass
