import Link from "next/link";
import { ArrowLeft, FilePlus2, FileText } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { getPartnerQuotationsForLead } from "@/features/pricing/quotation.service";
import { formatIndianCurrency } from "@/features/pricing/pricing.utils";

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

export default async function PartnerQuotationHistoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const lead = await getPartnerQuotationsForLead(id);
  if (!lead) {
    return (
      <PageHeader
        title="School not found"
        description="This school is no longer available in your assigned leads."
      />
    );
  }
  return (
    <div className="space-y-6">
      <PageHeader
        title="Quotation history"
        description={`${lead.schoolName} · ${lead.city}`}
        action={
          <div className="flex gap-2">
            <Link
              href={`/partner/leads/${lead.id}`}
              className={buttonVariants({ variant: "outline" })}
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              School
            </Link>
            <Link
              href={`/partner/leads/${lead.id}/quotations/new`}
              className={buttonVariants({ variant: "primary" })}
            >
              <FilePlus2 className="size-4" aria-hidden="true" />
              New quotation
            </Link>
          </div>
        }
      />
      {lead.quotations.length ? (
        <div className="space-y-3">
          {lead.quotations.map((quotation) => {
            const expired =
              quotation.status === "ISSUED" &&
              quotation.validUntil.getTime() <= Date.now();
            return (
              <Link
                key={quotation.id}
                href={`/partner/leads/${lead.id}/quotations/${quotation.id}`}
                className="focus-visible:ring-primary block rounded-xl focus-visible:ring-2 focus-visible:outline-none"
              >
                <Card className="hover:border-primary/40 flex flex-col gap-3 p-4 transition-colors sm:flex-row sm:items-center sm:justify-between sm:p-5">
                  <div className="flex min-w-0 items-start gap-3">
                    <FileText
                      className="text-primary mt-0.5 size-5 shrink-0"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold">
                        {quotation.quotationNumber}
                      </p>
                      <p className="text-secondary mt-1 text-sm">
                        {quotation.items.find(
                          (item) => item.itemType === "SUBSCRIPTION",
                        )?.itemName ?? quotation.pricingPlanVersion.plan.name}
                        {" · "}
                        {quotation.studentCount.toLocaleString("en-IN")}{" "}
                        students
                      </p>
                      <p className="text-secondary mt-1 text-xs">
                        Created {formatDate(quotation.createdAt)} · Valid until{" "}
                        {formatDate(quotation.validUntil)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        expired
                          ? "bg-warning/10 text-warning"
                          : quotation.status === "ACCEPTED"
                            ? "bg-success/10 text-success"
                            : quotation.status === "CANCELLED" ||
                                quotation.status === "REJECTED"
                              ? "bg-muted text-secondary"
                              : "bg-primary/10 text-primary"
                      }`}
                    >
                      {expired
                        ? "Expired"
                        : quotation.status.replaceAll("_", " ")}
                    </span>
                    <span className="text-sm font-semibold tabular-nums">
                      {formatIndianCurrency(
                        quotation.totalAmount,
                        quotation.currency,
                      )}
                    </span>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      ) : (
        <EmptyState
          title="No quotations yet"
          description="Create a quotation from administrator-approved pricing for this school."
          action={
            <Link
              href={`/partner/leads/${lead.id}/quotations/new`}
              className={buttonVariants({ variant: "primary" })}
            >
              <FilePlus2 className="size-4" aria-hidden="true" />
              Create quotation
            </Link>
          }
        />
      )}
    </div>
  );
}
