import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { InfoBanner } from "@/components/ui/info-banner";
import { LeadForm } from "@/features/leads/components/lead-form";
import { getPartnerLeadDetail } from "@/features/leads/services/lead.service";

export default async function EditPartnerLeadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const lead = await getPartnerLeadDetail(id);
  if (lead.archivedAt) notFound();

  const initialValues = {
    schoolName: lead.schoolName,
    primaryPhone: lead.primaryPhone,
    city: lead.city,
    contactPersonName: lead.contactPersonName ?? "",
    contactPersonRole: lead.contactPersonRole ?? "",
    alternatePhone: lead.alternatePhone ?? "",
    email: lead.email ?? "",
    website: lead.website ?? "",
    schoolType: lead.schoolType ?? "",
    state: lead.state ?? "",
    district: lead.district ?? "",
    address: lead.address ?? "",
    pinCode: lead.pinCode ?? "",
    udiseCode: lead.udiseCode ?? "",
    studentCount: lead.studentCount?.toString() ?? "",
    existingSoftware: lead.existingSoftware ?? "",
    requirements: lead.requirements ?? "",
    notes: lead.notes ?? "",
    priority: lead.priority,
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Edit school details"
        description={`${lead.schoolName} · ${lead.leadCode}`}
        action={
          <Link
            href={`/partner/leads/${lead.id}`}
            className={buttonVariants({ variant: "outline" })}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to school
          </Link>
        }
      />
      {lead.status === "CLOSED_WON" ? (
        <InfoBanner title="Converted school details are locked">
          Verified school conversions cannot be edited from lead management.
        </InfoBanner>
      ) : (
        <LeadForm
          mode="edit"
          leadId={lead.id}
          expectedUpdatedAt={lead.updatedAt.toISOString()}
          initialValues={initialValues}
        />
      )}
    </div>
  );
}
