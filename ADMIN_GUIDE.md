# ArclivoLabs Administrator Operation Guide

A concise daily & weekly operational manual for the business owner and portal administrators.

---

## Daily Routine (5–10 Minutes)

1. Open **Admin Dashboard** (`/admin/dashboard`).
2. Review the **Needs Your Attention** center at the top. Only categories with pending items appear, ordered by urgency:
   - **Failed automation jobs (`/admin/automation`):** Review failure reason and click **Retry** after fixing external config if needed.
   - **Payments awaiting verification (`/admin/clients/verification`):** Verify school UTR/cheque/receipt independently against your bank statement before marking **VERIFIED**. Commissions generate automatically & idempotently once client conversion and payment verification are both complete.
   - **School registrations (`/admin/clients/registrations`):** Approve accurate school details or request corrections via the status workflow.
   - **Referral attribution / Duplicate disputes (`/admin/clients/referrals`, `/admin/leads`):** Resolve ownership conflicts transparently without silently overwriting partner records.
   - **Payout requests (`/admin/payments?tab=payouts`):** Verify partner bank/UPI details first, approve payout requests, perform the actual bank/UPI transfer manually through your bank portal, and then record the UTR/reference date to mark as **PAID**.
   - **Commission approvals (`/admin/payments?tab=approvals`):** Review pending commissions and run **Reconciliation Check** if any edge cases need auditing.
   - **Pending onboarding (`/admin/clients/onboarding`):** Record manual School ERP provisioning details (External School ID, School Portal URL, activation checklist) unless an authorized ERP API is connected.
   - **Open support tickets (`/admin/support`):** Reply to partner inquiries and update ticket status.

---

## Onboarding a New Sales Partner

1. Go to **Admin Dashboard** or **Sales Partners** (`/admin/partners`).
2. Enter the partner's email address (and optional name).
3. Click **Create Invitation**:
   - If SMTP email is configured, check **Send invitation email** to dispatch directly.
   - Otherwise, copy the single-use invitation link and share privately with the partner.
4. Once activated, click into the partner's profile (`/admin/partners/[id]`) to set optional territory (`City`, `District`, `State`), optional monthly targets, or review training completion.

---

## Managing Pricing, Quotations & Commission Rules

- **Pricing Plans & Add-ons (`/admin/settings/pricing`):** Create effective-dated pricing versions and active plans. Existing issued quotations preserve their immutable pricing snapshots.
- **Branding & Quotation Terms (`/admin/settings/quotation`):** Set Company Name, Email, Phone, GSTIN, Tax rate/label, default link expiry, and max partner discount guardrails.
- **Commission Rules & Payout Policy (`/admin/payments?tab=rules`):**
  - Default suggested rates: **30%** (self-generated), **15%** (company-assigned), **5%** (referral-only).
  - You can add partner-specific or plan-specific overrides with priority numbers and effective dates.
  - Overlapping rules for the exact same scope are automatically blocked to avoid ambiguity.
  - Configure Minimum Payout Amount (e.g., ₹1,000), whether taxes are excluded from commission base, and whether renewal commissions are enabled (disabled by default).

---

## Reports, Training, Resources & Announcements

- **Resources & Training (`/admin/resources`):** Upload private brochures/presentations (PDF/JPG/PNG/WEBP), configure Live ERP Demo environments (`/admin/resources/demo`), publish calling scripts, WhatsApp/email templates, FAQs, and 10 onboarding training modules.
- **Announcements (`/admin/announcements`):** Publish urgent or routine updates to All Active Partners, Selected Partners, or Admins.
- **Reports (`/admin/payments?tab=reports`):** Export CSV reports (with formula-injection protection and masked sensitive data) for Leads, Partner Performance, Clients, Payments, Commissions, Payouts, Subscriptions, and Onboarding.
- **System & Integration Status (`/admin/settings`):** Configure `Asia/Kolkata` timezone, lead reservation days, referral attribution days, allowed school payment methods, and check live readiness of Storage, Encryption, SMTP, Web Push, and ERP integrations.
