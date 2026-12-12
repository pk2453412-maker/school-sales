import Link from "next/link";
import { ArrowRight, MapPin } from "lucide-react";
import { Card } from "@/components/ui/card";
import { CallButton } from "@/features/calling/components/call-button";
import { LeadStatusBadge } from "@/features/leads/components/lead-status";
import type { LeadListRecord } from "@/features/leads/services/lead.service";
import { LeadStatusUpdate } from "@/features/pipeline/components/lead-status-update";

export function PipelineLeadCard({
  lead,
  timeZone,
}: {
  lead: LeadListRecord;
  timeZone: string;
}) {
  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            href={`/partner/leads/${lead.id}`}
            className="font-semibold hover:underline"
          >
            {lead.schoolName}
          </Link>
          <p className="text-secondary mt-1 text-xs">{lead.leadCode}</p>
          <p className="text-secondary mt-2 flex items-center gap-1.5 text-sm">
            <MapPin className="size-4" aria-hidden="true" />
            {lead.city}
          </p>
        </div>
        <LeadStatusBadge status={lead.status} />
      </div>
      <p className="text-secondary text-sm">
        {lead.contactPersonName ?? "School contact"} · {lead.primaryPhone}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
        <CallButton
          leadId={lead.id}
          schoolName={lead.schoolName}
          contactPersonName={lead.contactPersonName}
          phone={lead.primaryPhone}
          alternatePhone={lead.alternatePhone}
          phoneNeedsVerification={lead.phoneNeedsVerification}
          optedOut={Boolean(lead.contactOptOutAt)}
          timeZone={timeZone}
          compact
        />
        <LeadStatusUpdate
          leadId={lead.id}
          status={lead.status}
          updatedAt={lead.updatedAt}
        />
        <Link
          href={`/partner/leads/${lead.id}`}
          className="text-primary inline-flex min-h-11 items-center gap-1 text-sm font-medium"
        >
          Details <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </Card>
  );
}
