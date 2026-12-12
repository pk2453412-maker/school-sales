import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { RegistrationLinkCreator } from "@/features/registrations/components/registration-link-creator";
import { getPartnerLeadDetail } from "@/features/leads/services/lead.service";
import { getPartnerQuotationsForLead } from "@/features/pricing/quotation.service";

export default async function ConvertLeadToClientPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const lead = await getPartnerLeadDetail(id);
  const quotationData = await getPartnerQuotationsForLead(id);
  const quotations = (quotationData?.quotations ?? [])
    .filter((quotation) => quotation.status === "ACCEPTED")
    .map((quotation) => ({
      id: quotation.id,
      quotationNumber: quotation.quotationNumber,
      totalAmount: quotation.totalAmount.toFixed(2),
      currency: quotation.currency,
      validUntil: quotation.validUntil.toISOString(),
    }));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Register this school"
        description={`${lead.schoolName} · ${lead.city}`}
        action={
          <Link
            href={`/partner/leads/${lead.id}`}
            className={buttonVariants({ variant: "outline" })}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            School details
          </Link>
        }
      />
      {lead.status === "CLOSED_WON" || lead.status === "CLOSED_LOST" ? (
        <Card className="p-5">
          <h2 className="font-semibold">This lead is closed</h2>
          <p className="text-secondary mt-1 text-sm">
            Registration cannot be initiated from a closed lead.
          </p>
        </Card>
      ) : (
        <RegistrationLinkCreator leadId={lead.id} quotations={quotations} />
      )}
    </div>
  );
}
