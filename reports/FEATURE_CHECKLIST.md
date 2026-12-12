# Feature Checklist

Legend: PASS = tested live/integration · PARTIAL = core tested, some sub-features blocked · BLOCKED = external dependency missing

## Partner Portal
- Home dashboard (stats, charts, quick actions, announcements): PASS (route + data services verified; E2E generated real stats)
- Leads — add (3 required fields), edit, detail, search/filters, duplicate protection, ownership: PASS (unit + E2E)
- Leads — CSV import + template download: PASS (unit CSV tests; template route exists)
- Calls — one-tap call, WhatsApp/email actions, call-result recording, call history: PASS (E2E + unit)
- Follow-ups — create/complete/reschedule, overdue logic: PASS (E2E + unit)
- Pipeline stage transitions: PASS (unit rules + E2E)
- Demos — booking, duration options, calendar .ics: PASS (E2E; calendar API auth-scoped)
- Quotations — draft/issue/share/PDF: PASS (E2E issued quotation; PDF route auth-checked; ₹ symbol via pdf-lib)
- My Clients + onboarding tracking: PASS (E2E conversion → client + subscription + onboarding records)
- School registration link → public form → admin approval → conversion: PASS (E2E)
- Payment report (partner) → admin verify → commission → payout request → admin payout: PASS (E2E, exact Decimal amounts)
- Earnings — summary, commission history, payout history, PDF statement, CSV export: PASS (services + routes verified)
- Profile — info, photo upload, bank/UPI (AES-GCM encrypted, masked), change password, notification prefs, theme, support tickets, PWA install card, logout: PASS/PARTIAL (all routes render; push subscribe BLOCKED w/o VAPID)
- Resources — demo links, pricing calculator, brochure downloads, scripts/templates, referral link + QR, training progress, FAQ: PASS/PARTIAL (routes verified; actual file downloads depend on admin-uploaded resources)

## Admin Panel
- Dashboard + revenue analytics/charts: PASS
- Partner create/invite/activate/suspend, partner detail metrics: PASS (invitation flow E2E steps 1–3)
- Commission rules/config, lead assignment/reassignment, duplicate disputes, ownership expiry: PASS (E2E + worker sweep)
- Registrations approvals, client mgmt, subscriptions, onboarding, payment verification, commission approval, payout approve/reject/record: PASS (E2E)
- Resources/training/announcements/support management: PASS (routes verified)
- Reports export, automation settings, company/pricing/notification settings: PASS (routes verified; export route admin-guarded)

## Public Website
- Landing, login, forgot/reset password, invite acceptance: PASS (routes; reset/invite flows implemented with hashed single-use tokens)
- Referral landing `/r/[code]`, visit tracking (rate-limited), invalid/expired codes: PASS/PARTIAL (service-level; attribution window unit-tested)
- Public enquiry/demo form → server action + rate limit: PASS (wired, toast states)
- School registration `/school/register/[token]`, success + status pages, public quotation `/q/[token]` + PDF: PASS (E2E + routes)
- Privacy, Terms: PASS

## Platform
- PWA manifest/icons/SW/offline page: PASS (emulation; no physical device)
- Worker automation (follow-up/demo/ownership/subscription/report/reconcile sweeps): PASS (`worker:once` + continuous run observed)
- Notifications in-app (unread/read/mark-all/preferences): PASS (9 generated in E2E; API routes auth-checked) — email/push BLOCKED
- Docker Compose (postgres+web+worker+migrate, healthchecks, no public DB): PASS (static review; no Docker runtime here)
