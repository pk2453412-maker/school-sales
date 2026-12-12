# Security Architecture & Audit Controls

## 1. Authentication & Session Controls

- Passwords hashed exclusively with **Argon2id**.
- Session cookies protected via Auth.js (`AUTH_SECRET` min 32 chars, HTTPS-enforced `APP_BASE_URL` in production).
- Server-side `getCurrentUser()` and `requireUser()` verify live database account `status === "ACTIVE"` AND invalidate JWT tokens issued before `user.passwordChangedAt` (`src/lib/permissions.ts`).
- Login, password resets, and public forms use persistent/DB-backed rate limiting (`consumePublicRateLimit`). Invitation and password-reset tokens are SHA-256 hashed, expiring, and single-use.
- Password reset and public enquiry endpoints return uniform safe responses to prevent account/school enumeration.

## 2. Authorization & Partner Data Isolation

- Every query, mutation, file download, and export re-checks server-side role (`ADMIN` vs `SALES_PARTNER`) and verifies record ownership (`assignedPartnerId === partnerId`, `partnerId === user.salesPartner.id`) — never trusting client-supplied IDs or amounts.
- Private administrator operations (`/admin/*`, `/api/admin/*`) enforce `requireAdmin()` (`role === "ADMIN"` & `status === "ACTIVE"`).

## 3. Financial Integrity & Concurrency Safety

- All money and rate math uses exact `Prisma.Decimal` arithmetic (`commission.calculator.ts`); floating point math is prohibited in ledger mutations.
- Commissions generate idempotently inside transactions with `clientPaymentId` unique constraint and advisory locks (`pg_advisory_xact_lock`).
- Payout requests reserve approved commission balances atomically inside PostgreSQL transactions using FIFO `PayoutAllocation` rows protected by `pg_advisory_xact_lock(hashtext('payout:' || partnerId))` and idempotency keys, preventing concurrent double-spending or over-withdrawal.
- Payouts transition to `PAID` **only** after explicit administrator confirmation and transaction reference (`UTR`/ref) recording.
- Refunds/reversals generate append-only `CommissionAdjustment` records rather than mutating historical transactions.

## 4. Encryption & Sensitive Information Protection

- Bank account numbers and UPI IDs in `PartnerPayoutAccount` are encrypted at rest via AES-256-GCM (`ENCRYPTION_KEY`) in `src/lib/crypto.ts`.
- Standard UI tables, CSV exports, and logs store/display only masked representations (`XXXX1234`, `ab***@upi`).
- Partner account updates require verifying the current login password; administrator full reveal logs an immutable `ADMIN_VIEWED_PAYOUT_ACCOUNT` event in `ActivityLog`.
- Structured logger (`src/lib/logger.ts`) redacts keys like `password`, `secret`, `token`, `accountNumber`, `upiId`, `authorization`.

## 5. Private File Storage Security

- Payment receipts, brochures, training attachments, support files, and profile photos live outside `public/` under `PRIVATE_STORAGE_DIR` (`storage/private`).
- Files use UUID-generated storage keys, strict canonical path containment (`resolveStoragePath`), and magic-byte inspection blocking Windows `MZ`, Linux ELF, and `#!` scripts.
- All file downloads route through authorized server handlers (`/api/resources/[id]/download`, `/api/support/attachments/[messageId]`, `/api/profile/photo/[partnerId]`, etc.) with `X-Content-Type-Options: nosniff`.

## 6. PWA & Service Worker Safety

- `public/sw.js` caches **only** verified public static assets, `/offline`, and icons.
- Auth endpoints (`/api/auth/*`), API responses, partner/admin private routes, quotation links (`/q/*`), referral pages (`/r/*`), and school registration tokens (`/school/*`) are **never** cached in Service Worker caches (`cache: "no-store"` on network, clean error responses on offline).
- Signing out dispatches `{ type: "CLEAR_PRIVATE_CACHES" }` to the service worker.

## 7. Pre-Launch Owner Legal Checklist

- Review [/privacy](src/app/privacy/page.tsx) and [/terms](src/app/terms/page.tsx) with legal counsel to add final corporate entity, registered address, grievance officer, and applicable statutory notices prior to public launch.
