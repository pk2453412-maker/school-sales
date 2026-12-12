import Link from "next/link";
import { FileText, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { formatIndianCurrency } from "@/features/pricing/pricing.utils";
import { getPublicQuotationByToken } from "@/features/pricing/quotation.service";

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "long",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

export default async function PublicQuotationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const share = await getPublicQuotationByToken(token);
  if (!share?.quotation) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-12">
        <Card className="space-y-2 p-6">
          <h1 className="text-xl font-semibold">Quotation link unavailable</h1>
          <p className="text-secondary text-sm leading-6">
            This link may have expired or been revoked. Please contact the sales
            partner who shared it with you.
          </p>
        </Card>
      </main>
    );
  }

  const quotation = share.quotation;
  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:py-12">
      <header className="space-y-2">
        <p className="text-primary text-sm font-semibold">ArclivoLabs Sales</p>
        <h1 className="text-2xl font-semibold">School ERP quotation</h1>
        <p className="text-secondary text-sm">
          {quotation.quotationNumber} · Prepared for{" "}
          {quotation.schoolNameSnapshot}
        </p>
      </header>
      <Card className="space-y-5 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">
              {quotation.schoolNameSnapshot}
            </h2>
            {quotation.schoolAddressSnapshot && (
              <p className="text-secondary mt-1 text-sm whitespace-pre-line">
                {quotation.schoolAddressSnapshot}
              </p>
            )}
            <p className="text-secondary mt-2 text-sm">
              {quotation.studentCount.toLocaleString("en-IN")} students ·{" "}
              {quotation.billingCycle.toLowerCase()} billing
            </p>
          </div>
          <p className="text-secondary text-sm">
            Valid until {formatDate(quotation.validUntil)}
          </p>
        </div>
        <div className="divide-border divide-y border-y">
          {quotation.items.map((item, index) => (
            <div
              key={`${item.itemName}-${index}`}
              className="flex justify-between gap-4 py-3 text-sm"
            >
              <div>
                <p className="font-medium">{item.itemName}</p>
                <p className="text-secondary mt-0.5">{item.description}</p>
              </div>
              <p className="shrink-0 font-medium tabular-nums">
                {formatIndianCurrency(item.amount, quotation.currency)}
              </p>
            </div>
          ))}
          <div className="flex justify-between gap-4 py-3 text-sm">
            <span>Discount</span>
            <span className="tabular-nums">
              −
              {formatIndianCurrency(
                quotation.discountAmount,
                quotation.currency,
              )}
            </span>
          </div>
          <div className="flex justify-between gap-4 py-3 text-sm">
            <span>Tax</span>
            <span className="tabular-nums">
              {formatIndianCurrency(quotation.taxAmount, quotation.currency)}
            </span>
          </div>
          <div className="flex justify-between gap-4 py-4">
            <span className="font-semibold">Quotation total</span>
            <span className="text-primary text-xl font-semibold tabular-nums">
              {formatIndianCurrency(quotation.totalAmount, quotation.currency)}
            </span>
          </div>
        </div>
        <div>
          <h3 className="font-semibold">Included features</h3>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {quotation.pricingPlanVersion.features.map((feature) => (
              <li key={feature.featureName} className="text-secondary text-sm">
                {feature.featureName}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="font-semibold">Terms</h3>
          <p className="text-secondary mt-2 text-sm leading-6 whitespace-pre-line">
            {quotation.termsSnapshot}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <p className="text-secondary flex items-center gap-2 text-xs">
            <ShieldCheck className="size-4" aria-hidden="true" />
            Private quotation link · Expires {formatDate(share.expiresAt)}
          </p>
          <Link
            href={`/q/${token}/pdf`}
            className="bg-primary inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-medium text-white"
          >
            <FileText className="size-4" aria-hidden="true" />
            Download quotation
          </Link>
        </div>
        <p className="text-secondary text-xs leading-5">
          This document is a quotation, not a tax invoice. Opening it does not
          constitute acceptance or payment.
        </p>
      </Card>
    </main>
  );
}
