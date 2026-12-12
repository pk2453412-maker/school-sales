import Link from "next/link";
import { Card } from "@/components/ui/card";
import { getQuotationSettings } from "@/features/pricing/pricing.service";
import { resolvePublicCompanySettings } from "@/features/pricing/public-settings";

export const dynamic = "force-dynamic";

export default async function RegistrationTermsPage() {
  const company = await resolvePublicCompanySettings(getQuotationSettings);
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:py-16">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Link href="/" className="text-primary font-medium underline">
          ArclivoLabs School ERP
        </Link>
        <div className="flex gap-4">
          <Link
            href="/privacy"
            className="text-secondary hover:text-foreground underline"
          >
            Privacy Notice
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
            These portal and partner commercial terms must be reviewed and
            finalized by the business owner before commercial launch.
          </p>
        </div>

        <h1 className="text-3xl font-semibold">
          Application &amp; School Registration Terms
        </h1>
        <p className="text-secondary leading-7">
          Submitting an enquiry, demo request, or school registration requests{" "}
          {company.companyName || "ArclivoLabs"} to review the school&apos;s
          information and communicate with the nominated school contact.
        </p>

        <section className="space-y-2">
          <h2 className="font-semibold">1. No automatic account or contract</h2>
          <p className="text-secondary text-sm leading-6">
            Submitting an enquiry, scheduling a demonstration, or accepting an
            estimate does not by itself activate a School ERP environment or
            confirm payment. Subscriptions and provisioning begin only after
            administrator registration approval and independent payment
            verification.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold">2. Payment verification</h2>
          <p className="text-secondary text-sm leading-6">
            Payment reference submissions and uploaded payment screenshots are
            submitted for manual verification. Actual receipt of funds is
            verified independently by an administrator. Never transmit
            passwords, OTPs, UPI PINs, card CVVs, or banking credentials.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold">
            3. Sales partner commercial terms overview
          </h2>
          <p className="text-secondary text-sm leading-6">
            Independent sales partners generate their own school leads;
            company-provided leads are optional and not guaranteed. Commissions
            apply exclusively to eligible verified school subscription payments
            according to the commission rules configured by the administrator at
            payment verification time. Refunds, chargebacks, or payment
            reversals trigger corresponding commission adjustments. Payouts
            require an approved commission balance, verified payout details, and
            manual transfer confirmation by an administrator.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold">4. Corrections &amp; acceptable use</h2>
          <p className="text-secondary text-sm leading-6">
            Submit accurate school details and respect lead ownership and
            communication boundaries. Automated scraping, bulk unsolicited
            messaging, duplicate manipulation, or sharing private
            status/quotation links publicly is prohibited.
          </p>
        </section>

        <p className="text-secondary text-sm leading-6">
          These application terms do not replace an accepted quotation or signed
          commercial agreement with {company.companyName || "ArclivoLabs"}.
        </p>
      </Card>
    </main>
  );
}
