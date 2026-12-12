# ArclivoLabs School ERP Sales Partner Portal

A mobile-first, multi-role web application and Progressive Web App (PWA) for managing ArclivoLabs' independent School ERP sales partner network, school acquisition pipeline, quotations, client conversions, subscription tracking, verified payment accounting, exact-Decimal commissions, encrypted payout accounts, and background automations.

> **Important Scope Notice:** This portal is standalone sales & partner operations software. It does **not** modify the separate School ERP application unless an explicit ERP provisioning API integration is configured.

---

## Architecture & Technology Stack

- **Framework:** Next.js 16 App Router (`next@16.5.1`), React 19, TypeScript (strict)
- **Styling & UI:** Tailwind CSS v4, Lucide React, Motion, Recharts
- **Database & ORM:** PostgreSQL + Prisma (`prisma@6.19.3`)
- **Authentication:** Auth.js / NextAuth (`next-auth@4.24.15`) with Credentials provider, `argon2id` password hashing, JWT + database status & password-rotation invalidation
- **Validation & Forms:** Zod (`zod@4.6.7`), React Hook Form
- **PDF & QR Exports:** `pdf-lib`, `qrcode`, CSV formula-injection sanitizer (`normalizeCsvExportCell`)
- **Background Worker:** Dedicated PostgreSQL-backed job queue (`FOR UPDATE SKIP LOCKED`) via `tsx src/worker/index.ts` (zero Redis/MongoDB/Firebase required)
- **Notifications:** In-app notification center, optional SMTP (`nodemailer`), optional Web Push (`web-push` VAPID)
- **Deployment:** Multi-stage Docker (`runner`, `worker`, `migrator`), Docker Compose, reverse proxy (Caddy/Nginx) on Linux VPS (`sales.arclivolabs.com`)

---

## Folder Structure

```text
prisma/
  schema.prisma              # Complete relational + Decimal schema (Phases 1-9)
  migrations/                # Non-destructive SQL migrations & sequences
  seed.ts                    # Idempotent initial admin, timezone & default suggested rules
public/
  icons/                     # PWA standard & maskable PNG icons + Apple touch icon
  sw.js                      # Static-only Service Worker + offline fallback + push handler
scripts/
  backup-db.sh               # Linux cron PostgreSQL + private storage backup script
  backup-db.mjs              # Cross-platform backup runner with retention pruning
  restore-test.mjs           # Isolated separate-database pg_restore verification script
  prepare-standalone.mjs     # Next.js standalone asset bundler
  prune-payment-evidence.ts  # Retention cleanup script for payment evidence
src/
  app/
    page.tsx                 # Public landing page, ERP overview & school enquiry/demo form
    (auth)/                  # Login, partner invitation accept, forgot/reset password
    (partner)/partner/       # 5-tab partner portal (Home, Leads, Resources, Earnings, Profile)
    (admin)/admin/           # 7-section admin panel + Support, Announcements, Automation
    api/                     # Auth, health checks, private downloads, exports, notifications, push
    q/[token]/               # Public expiring quotation view
    r/[partnerCode]/         # Partner referral landing & enquiry page
    school/                  # Expiring school registration, success & status pages
    privacy/, terms/, offline/
  components/                # Reusable UI, navigation, PWA install/push, charts, dialogs
  config/navigation.ts       # Fixed 5-item partner nav & 7-item admin nav
  features/                  # Domain services, Decimal calculators, Zod validations & actions
  lib/                       # Env validation, Prisma client, auth, crypto, private storage, logger
  worker/index.ts            # Standalone PostgreSQL background automation & delivery daemon
tests/                       # Automated unit, financial, security, integration & E2E suites
```

---

## Prerequisites & Local Installation

- Node.js 22+
- `pnpm` (`pnpm@11.22.0`)
- PostgreSQL 16/17

```bash
# 1. Install dependencies
pnpm install

# 2. Copy and configure environment variables
cp .env.example .env
# Edit DATABASE_URL, AUTH_SECRET, ENCRYPTION_KEY, ADMIN_EMAIL, ADMIN_INITIAL_PASSWORD

# 3. Generate Prisma Client & apply database migrations
pnpm db:generate
pnpm db:migrate:deploy

# 4. Seed initial administrator, default timezone & suggested commission rules/training
pnpm db:seed
```

---

## Development & Runtime Commands

| Command                    | Purpose                                                              |
| -------------------------- | -------------------------------------------------------------------- |
| `pnpm dev`                 | Run Next.js development server                                       |
| `pnpm worker`              | Run persistent background automation worker                          |
| `pnpm worker:once`         | Run a single scheduled sweep + job batch and exit                    |
| `pnpm lint`                | Run ESLint across project                                            |
| `pnpm typecheck`           | Run TypeScript `tsc --noEmit`                                        |
| `pnpm test`                | Execute automated unit/integration test suite                        |
| `pnpm build`               | Build production bundle + prepare `.next/standalone`                 |
| `pnpm start`               | Start compiled production server (`node .next/standalone/server.js`) |
| `pnpm backup:db`           | Run PostgreSQL + private storage backup (requires `pg_dump`)         |
| `pnpm backup:restore-test` | Verify a backup dump against an isolated test DB                     |

---

## Environment Variables Summary

See [.env.example](.env.example) for the full documented template:

- **Required:** `DATABASE_URL`, `AUTH_SECRET` (min 32 chars, no placeholder), `APP_BASE_URL` (`https://...` enforced in `NODE_ENV=production`)
- **Required for Bank/UPI Payout Accounts:** `ENCRYPTION_KEY` (32+ bytes / `openssl rand -hex 32`)
- **Required for Initial Seed:** `ADMIN_EMAIL`, `ADMIN_INITIAL_PASSWORD` (min 12 chars)
- **Optional Email Delivery (SMTP):** `SMTP_HOST`, `EMAIL_FROM`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`
- **Optional Web Push (VAPID):** `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
- **Storage & Worker:** `PRIVATE_STORAGE_DIR`, `BUSINESS_TIMEZONE`, `WORKER_POLL_INTERVAL_MS`, `RESOURCE_MAX_BYTES`, `SUPPORT_ATTACHMENT_MAX_BYTES`, `PAYMENT_EVIDENCE_RETENTION_DAYS`
- **Backups:** `BACKUP_DIR`, `BACKUP_RETENTION_DAYS`, `BACKUP_ENCRYPTION_PASSPHRASE`, `BACKUP_OFFSITE_TARGET`
- **Optional ERP API:** `SCHOOL_ERP_API_URL`, `SCHOOL_ERP_API_KEY` (when omitted, admins use manual onboarding tracking)

---

## Core Business Workflows

### 1. Administrator Setup & Partner Invitations

- Seed creates one `ADMIN` account using `ADMIN_EMAIL` / `ADMIN_INITIAL_PASSWORD` without overwriting an existing user.
- Partners cannot self-register openly. Administrators generate single-use expiring invitation links via **Admin Dashboard** or **Sales Partners**.
- When SMTP is configured, invitation emails send automatically; otherwise admins copy the secure onboarding link.

### 2. Sales Process & Duplicate Protection

1. Partner adds a school (`My Leads -> Add School`) with only School Name, Phone, and City required (or receives a referral/company-assigned lead).
2. Server normalizes phone numbers, UDISE codes, school names, cities, addresses, and website domains to detect duplicates and open review disputes without silent reassignment.
3. Partner records call logs, schedules follow-ups, books demonstrations, computes package pricing, and generates versioned PDF quotations with revocable expiring links (`/q/[token]`).
4. Accepted quotations generate single-use expiring school registration links (`/school/register/[token]`).
5. Submitted registrations undergo admin review, optional payment reference reporting (with private receipt upload), and **independent payment verification**.

### 3. Commission Rules & Calculations

- Initial suggested defaults created only when rule table is empty (fully editable in `/admin/payments?tab=rules`):
  - **Self-generated leads:** `30%` (initial payments)
  - **Company-assigned leads:** `15%` (initial payments)
  - **Referral-only acquisitions:** `5%` (initial payments)
- Renewal commissions are **disabled by default** unless explicitly enabled in Commission Policy.
- Formula (all exact Decimal arithmetic): `Commission = Eligible Verified Payment Amount × Rule RateSnapshot / 100`.
- Proportional taxes can be excluded based on administrator policy. Historical rate snapshots are immutable.
- Payment reversals/refunds create auditable `CommissionAdjustment` records rather than altering historical ledger lines.

### 4. Payout Processing & Account Encryption

- Partners submit bank/UPI payout details inside **Profile** after confirming their current password. Account numbers and UPI IDs are encrypted with AES-256-GCM (`ENCRYPTION_KEY`) and masked everywhere by default.
- Administrators review & verify payout accounts (`/admin/payments?tab=payouts`), review submitted payout requests (which reserve available approved commission balance transactionally using PostgreSQL advisory locks + FIFO allocations), make external manual bank/UPI transfers, and record UTR references to transition requests to `PAID`.
- Rejected/cancelled payouts safely release reserved funds back to available balance.

### 5. Automation, Notifications & PWA

- Run `pnpm worker` (or Docker `worker` service) for automated follow-up reminders, demo reminders (default 24h & 1h before), lead reservation expiry flagging, subscription renewal reminders (default 30, 15, 7, 1 days), daily/weekly internal summaries, and periodic commission reconciliation checks.
- Partners and admins configure In-App / Email / Web Push preferences individually.
- Visit on Android Chrome/Edge, iOS Safari, or desktop Chrome to install **ArclivoLabs Sales** (`manifest.webmanifest` + static-only `sw.js` + `/offline` fallback). Private endpoints and financial data are never cached by the service worker.

---

## Documentation Index

- [VPS Deployment & Update Guide](DEPLOYMENT.md)
- [Administrator Operation Guide](ADMIN_GUIDE.md)
- [Sales Partner Getting-Started Guide](SALES_PARTNER_GUIDE.md)
- [Security Architecture & Audit Notes](SECURITY.md)
- [Backup & Disaster Recovery Guide](BACKUP_RESTORE.md)

---

## Known Limitations & External Dependencies

- **SMTP / Web Push / School ERP Provisioning:** Require external credentials (`SMTP_*`, `VAPID_*`, `SCHOOL_ERP_API_*`) before those external integrations can transmit. When absent, the portal operates with copyable invite links, in-app notifications, and manual onboarding tracking rather than simulating external delivery.
- **Automated Bank Transfers:** Intentionally excluded; all partner payouts require manual transfer outside the portal followed by audited UTR recording by an administrator.
- **Legal Documents:** `/privacy` and `/terms` carry explicit owner review notices and must be reviewed with legal counsel before production commercial launch.
- **Local Development Windows Notice:** Installing/running `pg_dump`/`pg_restore` backups natively requires PostgreSQL CLI binaries or executing inside the Docker `worker`/`postgres` containers.
