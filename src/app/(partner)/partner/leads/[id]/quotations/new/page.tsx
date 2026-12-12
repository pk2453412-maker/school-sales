import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { QuotationDraftForm } from "@/features/pricing/components/quotation-draft-form";
import { getPartnerLeadDetail } from "@/features/leads/services/lead.service";
import {
  getPricingPackagesForPartner,
  getQuotationSettings,
} from "@/features/pricing/pricing.service";
import { getBusinessTimezone } from "@/features/follow-ups/services/follow-up.service";
import { getPartnerQuotation } from "@/features/pricing/quotation.service";

export default async function NewPartnerQuotationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ revision?: string; plan?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const [lead, packages, settings, timezone, previous] = await Promise.all([
    getPartnerLeadDetail(id),
    getPricingPackagesForPartner(),
    getQuotationSettings(),
    getBusinessTimezone(),
    query.revision ? getPartnerQuotation(id, query.revision) : null,
  ]);
  if (
    query.revision &&
    (!previous || !["DRAFT", "ISSUED", "REJECTED"].includes(previous.status))
  ) {
    return (
      <>
        <PageHeader
          title="Revision unavailable"
          description="The previous quotation is no longer available for revision."
        />
        <Card className="p-5">
          <Link
            href={`/partner/leads/${id}/quotations`}
            className={buttonVariants({ variant: "outline" })}
          >
            Return to quotation history
          </Link>
        </Card>
      </>
    );
  }
  const plans = packages.map((plan) => {
    const version = plan.versions[0];
    return {
      id: plan.id,
      name: plan.name,
      pricingType: plan.pricingType,
      billingCycleOptions: plan.billingCycleOptions,
      version: {
        version: version.version,
        features: version.features,
      },
      addons: plan.addons.map((addon) => ({
        ...addon,
        price: addon.price.toFixed(2),
      })),
    };
  });
  const companyReady =
    Boolean(settings.companyName.trim()) &&
    Boolean(settings.companyAddress.trim()) &&
    Boolean(settings.companyPhone.trim() || settings.companyEmail.trim());
  const termsReady = Boolean(settings.terms.trim());

  return (
    <>
      <PageHeader
        title={previous ? "Create revision" : "New quotation"}
        description={`${lead.schoolName} · ${lead.city}`}
        action={
          <Link
            href={`/partner/leads/${lead.id}/quotations`}
            className={buttonVariants({ variant: "outline" })}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Quotation history
          </Link>
        }
      />
      {lead.status === "CLOSED_WON" || lead.status === "CLOSED_LOST" ? (
        <Card className="border-dashed p-5">
          <p className="font-medium">A quotation cannot be created</p>
          <p className="text-secondary mt-1 text-sm">
            This school is closed in the sales pipeline.
          </p>
        </Card>
      ) : (
        <QuotationDraftForm
          leadId={lead.id}
          schoolName={lead.schoolName}
          schoolCity={lead.city}
          studentCount={previous?.studentCount ?? lead.studentCount}
          plans={plans}
          allowDiscounts={settings.partnerDiscountsAllowed}
          maximumDiscount={settings.maxPartnerDiscountPercent}
          discountApprovalThreshold={settings.partnerDiscountApprovalPercent}
          timezone={timezone}
          optedOut={Boolean(lead.contactOptOutAt)}
          previousQuotationId={previous?.id}
          initialPlanId={previous?.pricingPlanVersion.plan.id ?? query.plan}
          companyReady={companyReady}
          termsReady={termsReady}
        />
      )}
    </>
  );
}
