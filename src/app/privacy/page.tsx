import Link from "next/link";
import { Card } from "@/components/ui/card";
import { getQuotationSettings } from "@/features/pricing/pricing.service";
import { resolvePublicCompanySettings } from "@/features/pricing/public-settings";

export const dynamic = "force-dynamic";

export default async function PrivacyPage() {
  const company = await resolvePublicCompanySettings(getQuotationSettings);
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:py-16">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Link href="/" className="text-primary font-medium underline">
          ArclivoLabs School ERP
        </Link>
        <div className="flex gap-4">
          <Link
            href="/terms"
            className="text-secondary hover:text-foreground underline"
          >
            Terms
          </Link>
          <Link
            href="/login"
            className="text-secondary hover:text-foreground underline"
          >
            Partner Login
          </Link>
        </div>
      </div>

      <Card className="space-y-5 p-6 sm:p-8">
        <div className="border-warning/40 bg-warning/10 rounded-lg border px-3.5 py-2.5 text-xs">
          <p className="font-medium text-amber-800 dark:text-amber-300">
            Notice for Business Owner Review
          </p>
          <p className="text-secondary mt-0.5">
            Review and adapt this privacy notice with qualified counsel for your
            final company registration details before commercial production
            launch.
          </p>
        </div>

        <h1 className="text-3xl font-semibold">
          Privacy Notice &amp; Data Protection
        </h1>
        <p className="text-secondary leading-7">
          This notice explains how {company.companyName || "ArclivoLabs"}{" "}
          handles school enquiry, registration, and sales partner account
          information inside the Sales Partner Portal.
        </p>

        <section className="space-y-2">
          <h2 className="font-semibold">1. Information collected</h2>
          <p className="text-secondary text-sm leading-6">
            For school enquiries and registrations, we collect only school-level
            business details: school name, contact person, phone number, city,
            optional official email/address, and optional approximate student
            strength. We do <strong>not</strong> collect student-level records,
            Aadhaar numbers, banking passwords, OTPs, UPI PINs, or card CVVs.
          </p>
          <p className="text-secondary text-sm leading-6">
            For authorized sales partners, we collect identity, city/state
            territory, encrypted bank/UPI payout details (when submitted for
            verified commission payouts), notification preferences, and sales
            activity logs.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold">2. How information is used</h2>
          <p className="text-secondary text-sm leading-6">
            Information is used to evaluate school enquiries and demos, prevent
            duplicate leads, issue administrator-approved quotations, verify
            school registrations and subscription payments, calculate partner
            commissions, and process payouts. Optional marketing consent is
            recorded separately and can be changed in profile settings or upon
            request.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold">
            3. Storage, encryption &amp; document retention
          </h2>
          <p className="text-secondary text-sm leading-6">
            Bank account numbers and UPI IDs are encrypted at rest and masked in
            standard interfaces. Uploaded payment receipts, quotations, support
            attachments, and partner resources are stored in private server
            storage outside public directories and served only over authorized
            endpoints.
          </p>
          <p className="text-secondary text-sm leading-6">
            Financial audit records (verified payments, commission transactions,
            adjustments, and payout records) are retained for financial
            accounting and dispute auditability. Temporary operational artifacts
            and expired tokens are pruned according to configured retention
            schedules.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold">
            4. Data correction &amp; account closure workflow
          </h2>
          <p className="text-secondary text-sm leading-6">
            <strong>Schools:</strong> Use your private registration status link
            when corrections are requested, or contact our team using the
            details below to correct inaccurate school contact information.
          </p>
          <p className="text-secondary text-sm leading-6">
            <strong>Sales Partners:</strong> Update profile details directly in{" "}
            <code>/partner/profile</code> or open a <code>Support Ticket</code>{" "}
            requesting personal data correction or account closure. Upon
            approved closure, your login access is suspended/revoked and
            non-essential personal contact data can be anonymized while
            preserving immutable historical accounting ledgers where required.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold">5. Official contact</h2>
          <p className="text-secondary text-sm leading-6">
            Contact {company.companyName || "ArclivoLabs"} regarding privacy or
            data correction requests:
          </p>
          {company.companyEmail ? (
            <p className="text-sm">
              Email:{" "}
              <a
                className="text-primary underline"
                href={`mailto:${company.companyEmail}`}
              >
                {company.companyEmail}
              </a>
            </p>
          ) : null}
          {company.companyPhone ? (
            <p className="text-sm">Phone: {company.companyPhone}</p>
          ) : null}
          {!company.companyEmail && !company.companyPhone ? (
            <p className="text-secondary text-xs">
              Official support contact details are configured in Administrator
              Settings.
            </p>
          ) : null}
        </section>

        <p className="text-secondary text-xs">
          Policy Identifier: school-registration-v1
        </p>
      </Card>
    </main>
  );
}
