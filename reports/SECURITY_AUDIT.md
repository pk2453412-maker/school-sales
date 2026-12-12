# Security Audit

## Verified protections (code review + live tests)

- **AuthN/AuthZ**: NextAuth credentials + Argon2id; JWT session with `authExpiresAt` and `passwordChangedAt` invalidation; `requireUser`/`requireAdmin` server-side guards on every page layout and API route; partner↔admin cross-access blocked (verified live: partner hitting `/admin/dashboard` redirected; `/api/admin/health` returns 403 anonymous).
- **IDOR**: file/download/calendar/statement APIs scope records to `user.id`/`salesPartner.id` inside services (spot-verified `/api/partner/demos/[id]/calendar`, `/api/payments/evidence/[id]`, `/api/resources/[id]/download`, `/api/profile/photo/[partnerId]`, `/api/support/attachments/[messageId]`).
- **Rate limiting**: login (5/15min per email+IP, HMAC-keyed, advisory-lock transaction), public endpoints (`consumePublicRateLimit`, e.g. referral visits 120/h).
- **Account enumeration**: identical failure path + dummy Argon2 verify for unknown emails; generic error message.
- **Secrets**: `ENCRYPTION_KEY`-derived AES-256-GCM for bank/UPI at rest; masking helpers (`maskBankAccountNumber`, `maskUpiId`); payout secrets only decryptable via admin reveal action; `.env` git-ignored; no `NEXT_PUBLIC` secrets; logger redacts sensitive keys; no `dangerouslySetInnerHTML`.
- **File uploads**: magic-byte validation (JPEG/PNG/WEBP/PDF), executable-header rejection, UUID storage keys, path-traversal guard, private storage outside web root, size limits.
- **Headers**: nosniff, DENY frame, Referrer-Policy, Permissions-Policy, HSTS in production, no-cache on `/sw.js`.
- **Tokens**: invitation/reset/registration/quotation tokens stored hashed; single-use `updateMany` claims; expiry enforced.
- **Financial**: commissions only from admin-verified payments; Decimal arithmetic; payout double-spend prevented via status transitions in transactions (E2E verified ₹6,000 payout lifecycle).
- **Service worker**: never caches `/api/`, `/q/`, `/school/`, `/r/`, `/partner`, `/admin`, `/login` navigations; network-first static assets (fixed).
- **Logs**: structured JSON logs, no secrets/passwords.

## Findings

| Severity | Finding | Status |
|---|---|---|
| P1 | SW stale-cache could break hydration and leak credentials via GET form submit | FIXED (network-first + v2 cache) |
| P3 | Login form relies on JS; without JS a GET submit would place credentials in URL/history | Documented; acceptable for an authenticated app behind JS requirement; consider `method="post"` hardening later |
| Info | No CSRF tokens on server actions — Next.js server actions include origin checks by default; cookies are SameSite=Lax | Acceptable |
| Info | Rate limit keyed on `x-forwarded-for` — must be set correctly by reverse proxy in production | Deployment note (see DEPLOYMENT.md) |

## Not tested / blocked

- SMTP credential exposure paths (no SMTP configured)
- Real Web Push delivery (no VAPID keys)
- External School ERP API (not configured — manual onboarding workflow used)
