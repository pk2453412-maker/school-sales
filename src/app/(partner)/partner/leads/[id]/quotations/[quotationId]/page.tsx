import Link from "next/link";
import { ArrowLeft, FilePlus2 } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { QuotationActions } from "@/features/pricing/components/quotation-actions";
import { getPartnerQuotation } from "@/features/pricing/quotation.service";
import { formatIndianCurrency } from "@/features/pricing/pricing.utils";

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

export default async function PartnerQuotationPage({
  params,
}: {
  params: Promise<{ id: string; quotationId: string }>;
}) {
  const { id, quotationId } = await params;
  const quotation = await getPartnerQuotation(id, quotationId);
  if (!quotation) {
    return (
      <PageHeader
        title="Quotation not found"
        description="This quotation is unavailable or is not assigned to your partner account."
      />
    );
  }

  const hasActiveShare = quotation.shareTokens.some(
    (token) => !token.revokedAt && token.expiresAt > new Date(),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={quotation.quotationNumber}
        description={`${quotation.schoolNameSnapshot} · Revision ${quotation.revisionNumber}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/partner/leads/${id}/quotations`}
              className={buttonVariants({ variant: "outline" })}
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              History
            </Link>
            {["ISSUED", "REJECTED", "DRAFT"].includes(quotation.status) && (
              <Link
                href={`/partner/leads/${id}/quotations/new?revision=${quotation.id}`}
                className={buttonVariants({ variant: "primary" })}
              >
                <FilePlus2 className="size-4" aria-hidden="true" />
                Create revision
              </Link>
            )}
          </div>
        }
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(18rem,0.8fr)]">
        <Card className="space-y-5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">
                {quotation.pricingPlanVersion.plan.name}
              </h2>
              <p className="text-secondary mt-1 text-sm">
                {quotation.studentCount.toLocaleString("en-IN")} students ·{" "}
                {quotation.billingCycle.toLowerCase()} billing
              </p>
            </div>
            <span className="bg-primary/10 text-primary rounded-full px-3 py-1 text-xs font-medium">
              {quotation.status.replaceAll("_", " ")}
            </span>
          </div>
          <div className="text-secondary grid gap-2 text-sm sm:grid-cols-2">
            <p>Created {formatDate(quotation.createdAt)}</p>
            <p>Valid until {formatDate(quotation.validUntil)}</p>
            <p>Sales partner {quotation.partner.partnerCode}</p>
            {quotation.discountStatus !== "NOT_REQUESTED" && (
              <p>Discount review {quotation.discountStatus.toLowerCase()}</p>
            )}
          </div>
          <div className="divide-border divide-y border-y">
            {quotation.items.map((item) => (
              <div
                key={item.id}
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
          </div>
          <div className="flex justify-between gap-4">
            <span className="font-semibold">Quotation total</span>
            <span className="text-primary text-xl font-semibold tabular-nums">
              {formatIndianCurrency(quotation.totalAmount, quotation.currency)}
            </span>
          </div>
          {quotation.discountReviewNote && (
            <p className="bg-muted rounded-lg p-3 text-sm">
              Administrator discount review: {quotation.discountReviewNote}
            </p>
          )}
        </Card>
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">Actions</h2>
          <QuotationActions
            leadId={id}
            quotationId={quotation.id}
            quotationNumber={quotation.quotationNumber}
            schoolName={quotation.schoolNameSnapshot}
            partnerName={quotation.partner.user.fullName}
            status={quotation.status}
            validUntil={quotation.validUntil.toISOString()}
            hasPdf={Boolean(quotation.pdfStorageKey)}
            hasActiveShare={hasActiveShare}
          />
        </Card>
      </div>
      {quotation.activities.length > 0 && (
        <Card className="space-y-3 p-5">
          <h2 className="font-semibold">Quotation activity</h2>
          <ol className="space-y-3">
            {quotation.activities.map((activity) => (
              <li key={activity.id} className="border-border border-l-2 pl-3">
                <p className="text-sm">{activity.description}</p>
                <p className="text-secondary mt-1 text-xs">
                  {activity.performedBy.fullName} ·{" "}
                  {formatDate(activity.createdAt)}
                </p>
              </li>
            ))}
          </ol>
        </Card>
      )}
      {quotation.revisions.length > 1 && (
        <Card className="space-y-3 p-5">
          <h2 className="font-semibold">Revisions</h2>
          <ul className="space-y-2">
            {quotation.revisions.map((revision) => (
              <li key={revision.id}>
                <Link
                  className="text-primary underline-offset-4 hover:underline"
                  href={`/partner/leads/${id}/quotations/${revision.id}`}
                >
                  {revision.quotationNumber} · Revision{" "}
                  {revision.revisionNumber} ·{" "}
                  {revision.status.replaceAll("_", " ")}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
