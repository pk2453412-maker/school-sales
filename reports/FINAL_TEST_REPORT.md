# ArclivoLabs Sales Portal — Final Test Report

Date: 2026-12-13
Environment: Windows 11, Node 24, pnpm 11, Next.js 16.5.1 (Turbopack), PostgreSQL 19 (embedded-postgres, port 5433), real Chrome via playwright-core.

## Executive Summary

| Check | Result |
|---|---|
| Dependency install (`pnpm install`) | PASS |
| Prisma migrate deploy (6 migrations) | PASS |
| Prisma generate + seed (admin, commission rules, 10 training modules) | PASS |
| `pnpm typecheck` (tsc --noEmit) | PASS — 0 errors |
| `pnpm lint` (eslint) | PASS — 0 errors/warnings |
| Unit tests (`tsx --test tests/*.test.ts`) | PASS — 46/46 |
| E2E service workflow (`tests/e2e/full-sales-workflow.test.ts`) | PASS — full 23-step workflow, 9 notifications, revenue ₹30,000 verified |
| UI/route verification (`scripts/verify-ui-playwright.mjs`) | PASS — 26 routes × 10 viewports = 260 checks, 0 overflow, 0 console errors, 0 page errors, 0 HTTP 5xx |
| Cross-role isolation (partner → /admin blocked) | PASS |
| Unauthenticated redirect (/partner/dashboard → /login) | PASS |
| Service worker registered, manifest valid (`ArclivoLabs Sales`, standalone) | PASS |
| Dark mode toggle | PASS |
| `/api/health` | PASS — db connected, storage writable, worker running |
| `/api/admin/health` (admin-only) | PASS — 403 for anonymous |
| Background worker (`pnpm worker`) | PASS — cycles every ~15s, all sweeps execute, reconcile clean |
| Production build (`pnpm build` + standalone) | PASS |
| Production standalone server (`node .next/standalone/server.js`) | PASS — health 200, landing/login/manifest 200 |

## Routes Discovered and Tested

- Public (5): `/`, `/privacy`, `/terms`, `/login`, `/offline` — all viewports.
- Partner (9 route groups, 19+ pages incl. nested lead/quotation/client pages rendered via service tests): dashboard, leads, follow-ups, pipeline, demos, quotations, clients, call-history, import, resources (+demo/pricing/referral), earnings (+commissions/payouts/history), profile, support.
- Admin (12): dashboard, partners, leads (+activity/new/[id]), clients (+onboarding/referrals/registrations/verification/[id]), payments, resources (+demo), support, announcements, automation, settings (+pricing/quotation).
- API routes: all 15 route handlers reviewed; every private handler enforces `requireUser`/`requireAdmin` or in-service ownership scoping (verified `/api/partner/demos/[id]/calendar` scopes by partnerId inside service).

Viewport matrix: 320, 360, 375, 390, 430, 768, 1024, 1280, 1440, 1920 px — no page-level horizontal overflow anywhere after fixes.

## Bugs Found and Fixed

1. **P1 — Login form never hydrated in real browsers (GET-submit leaked credentials into URL).**
   Root cause A: hydration mismatch in `PartnerIllustration` (motion.div SSR/client style divergence).
   Root cause B (worse): `public/sw.js` cached `/_next/static/` chunks cache-first, so a stale service worker served outdated JS → React never hydrated → native GET form submit.
   Fixes: mount-gated animation in `src/components/shared/partner-illustration.tsx`; `sw.js` switched to network-first for static assets + cache version bump `v1→v2` (old caches purged on activate).
   Retest: headless login → `/admin/dashboard` and `/partner/dashboard` verified; verify script login now waits for React props before submit.

2. **P2 — Responsive layout weaknesses (user-reported "My Leads" heading wrap, button crowding, visible tab scrollbar).**
   - `src/components/shared/page-header.tsx`: action block now full-width below heading under `sm`, right-aligned row on `sm+`; title can no longer be squeezed.
   - `src/app/(partner)/partner/leads/page.tsx`: action buttons use `grid-cols-2` on mobile (My Clients | Import CSV, Add School full-width primary), `sm:flex` row on desktop.
   - `src/components/ui/tabs.tsx`: hidden scrollbar (`scrollbar-width:none`, webkit hidden), `whitespace-nowrap`, `shrink-0`, tighter mobile gap — smooth horizontal touch scroll preserved, active indicator unchanged.
   - Retest: 7 partner routes × 9 widths — zero page overflow, no squeezed headings.

3. **P2 — `.pgdata/` (full database) was inside OneDrive-synced folder and not git-ignored; intermittent DB stalls observed (health 503 under load).**
   Fix: relocated cluster to `%LOCALAPPDATA%/arclivo-pgdata` via `scripts/dev-postgres.mjs` (new `PGDATA_DIR` support, skips re-init when cluster exists); added `.pgdata/` + `/backups/` to `.gitignore`.

## Known Limitations / Blocked Items

- SMTP, Web Push (VAPID), School ERP API: not configured — documented in `.env.example`; in-app notifications verified (9 generated in E2E), email/push delivery BLOCKED pending credentials.
- Docker build not executed (Docker unavailable on this machine); Dockerfile/compose statically reviewed — multi-stage, non-root, healthcheck, no public DB port.
- PWA verified via browser emulation only; no physical device install test.
- Lighthouse not run; dev-mode timings only (prod build succeeds; further perf tuning possible).

## Evidence Artifacts

- `reports/artifacts/landing-390.png`, `landing-1440.png` (UI script)
- `scripts/dev-postgres.mjs`, `scripts/check-responsive.mjs` (repro tooling)
