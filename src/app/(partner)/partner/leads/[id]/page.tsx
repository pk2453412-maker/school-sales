import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  MapPin,
  Pencil,
  School,
  UserPlus,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InfoBanner } from "@/components/ui/info-banner";
import { LeadDetailActions } from "@/features/leads/components/lead-detail-actions";
import { ContactActions } from "@/features/leads/components/contact-actions";
import { CommunicationReportDialog } from "@/features/calling/components/communication-report-dialog";
import { LeadWorkspaceNav } from "@/features/leads/components/lead-workspace-nav";
import {
  LeadPriorityLabel,
  LeadSourceBadge,
  LeadStatusBadge,
} from "@/features/leads/components/lead-status";
import { getPartnerLeadDetail } from "@/features/leads/services/lead.service";
import { getBusinessTimezone } from "@/features/follow-ups/services/follow-up.service";

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function DetailItem({
  label,
  value,
}: {
  label: string;
  value: string | number | null;
}) {
  if (value === null || value === "") return null;
  return (
    <div>
      <dt className="text-secondary text-xs">{label}</dt>
      <dd className="mt-1 text-sm whitespace-pre-wrap">{value}</dd>
    </div>
  );
}

export default async function PartnerLeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [lead, timeZone] = await Promise.all([
    getPartnerLeadDetail(id),
    getBusinessTimezone(),
  ]);
  const ownershipExpired =
    lead.ownershipExpiresAt !== null &&
    lead.ownershipExpiresAt.getTime() <= Date.now();

  return (
    <div className="space-y-6">
      <PageHeader
        title={lead.schoolName}
        description={`${lead.leadCode} · ${lead.city}${lead.state ? `, ${lead.state}` : ""}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/partner/leads"
              className={buttonVariants({ variant: "outline" })}
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              My leads
            </Link>
            {!lead.archivedAt && lead.status !== "CLOSED_WON" && (
              <Link
                href={`/partner/leads/${lead.id}/edit`}
                className={buttonVariants({ variant: "outline" })}
              >
                <Pencil className="size-4" aria-hidden="true" />
                Edit details
              </Link>
            )}
            {!lead.archivedAt &&
              lead.status !== "CLOSED_WON" &&
              lead.status !== "CLOSED_LOST" && (
                <Link
                  href={`/partner/leads/${lead.id}/convert`}
                  className={buttonVariants({ variant: "primary" })}
                >
                  <UserPlus className="size-4" aria-hidden="true" />
                  Register school
                </Link>
              )}
          </div>
        }
      />

      <LeadWorkspaceNav current="leads" />

      <div className="flex flex-wrap items-center gap-2">
        <LeadStatusBadge status={lead.status} />
        <LeadSourceBadge source={lead.source} />
        <LeadPriorityLabel priority={lead.priority} />
      </div>

      {lead.status === "DEMO_SCHEDULED" && (
        <InfoBanner title="Partner-planned demo">
          This status records your planned next step. It is not a verified
          meeting booking.
        </InfoBanner>
      )}
      {lead.archivedAt && (
        <InfoBanner title="Archived lead">
          This record is retained for audit and duplicate protection. Contact an
          administrator if it needs to be restored.
        </InfoBanner>
      )}
      {lead.contactOptOutAt && (
        <InfoBanner title="No further contact requested">
          Outbound calls, messages, and new follow-ups are disabled. Contact an
          administrator if renewed permission is recorded.
        </InfoBanner>
      )}
      {lead.phoneNeedsVerification && !lead.contactOptOutAt && (
        <InfoBanner title="Phone number needs verification">
          Update the school number before making another call.
        </InfoBanner>
      )}

      <Card className="space-y-4 p-4 sm:p-5">
        <div>
          <h2 className="font-semibold">Contact the school</h2>
          <p className="text-secondary mt-1 text-sm">
            Contact actions will not change the lead status automatically.
          </p>
        </div>
        <ContactActions
          schoolName={lead.schoolName}
          contactPersonName={lead.contactPersonName}
          phone={lead.primaryPhone}
          alternatePhone={lead.alternatePhone}
          email={lead.email}
          website={lead.website}
          leadId={lead.id}
          timeZone={timeZone}
          optedOut={Boolean(lead.contactOptOutAt)}
          phoneNeedsVerification={lead.phoneNeedsVerification}
        />
        {!lead.archivedAt &&
          !lead.contactOptOutAt &&
          lead.status !== "CLOSED_WON" &&
          lead.status !== "CLOSED_LOST" && (
            <Link
              href={`/partner/leads/follow-ups?new=1&leadId=${encodeURIComponent(lead.id)}`}
              className={buttonVariants({ variant: "outline" })}
            >
              <CalendarDays className="size-4" aria-hidden="true" />
              Schedule follow-up
            </Link>
          )}
        {!lead.archivedAt && (
          <CommunicationReportDialog
            leadId={lead.id}
            schoolName={lead.schoolName}
            optedOut={Boolean(lead.contactOptOutAt)}
          />
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,0.7fr)]">
        <div className="space-y-5">
          <Card className="p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <School className="text-primary size-4" aria-hidden="true" />
              <h2 className="font-semibold">School information</h2>
            </div>
            <dl className="mt-5 grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <DetailItem label="School name" value={lead.schoolName} />
              <DetailItem label="School type" value={lead.schoolType} />
              <DetailItem label="Student count" value={lead.studentCount} />
              <DetailItem
                label="Existing software"
                value={lead.existingSoftware}
              />
              <DetailItem label="Requirements" value={lead.requirements} />
              <DetailItem label="Address" value={lead.address} />
              <DetailItem label="City" value={lead.city} />
              <DetailItem label="District" value={lead.district} />
              <DetailItem label="State" value={lead.state} />
              <DetailItem label="PIN code" value={lead.pinCode} />
              <DetailItem label="UDISE code" value={lead.udiseCode} />
            </dl>
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <Users className="text-primary size-4" aria-hidden="true" />
              <h2 className="font-semibold">Contact details</h2>
            </div>
            <dl className="mt-5 grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <DetailItem label="Primary phone" value={lead.primaryPhone} />
              <DetailItem label="Alternate phone" value={lead.alternatePhone} />
              <DetailItem
                label="Contact person"
                value={lead.contactPersonName}
              />
              <DetailItem label="Designation" value={lead.contactPersonRole} />
              <DetailItem label="Email" value={lead.email} />
              <DetailItem label="Website" value={lead.website} />
            </dl>
          </Card>
        </div>

        <aside className="space-y-5">
          <Card className="p-4 sm:p-5">
            <h2 className="font-semibold">Ownership</h2>
            <p className="mt-3 text-sm font-medium">
              {ownershipExpired ? "Reservation expired" : "Reserved for you"}
            </p>
            {lead.ownershipExpiresAt ? (
              <p className="text-secondary mt-1 flex items-center gap-1.5 text-sm">
                <CalendarDays className="size-4" aria-hidden="true" />
                {ownershipExpired ? "Expired " : "Expires "}
                {formatDate(lead.ownershipExpiresAt)}
              </p>
            ) : (
              <p className="text-secondary mt-1 flex items-center gap-1.5 text-sm">
                <MapPin className="size-4" aria-hidden="true" />
                {lead.source === "COMPANY_ASSIGNED"
                  ? "Company lead; no automatic expiry"
                  : "No expiry recorded"}
              </p>
            )}
            {ownershipExpired && (
              <p className="text-secondary mt-3 text-xs">
                Ownership has not been transferred. An administrator may review
                the lead.
              </p>
            )}
          </Card>

          <Card className="p-4 sm:p-5">
            <h2 className="font-semibold">Update this lead</h2>
            <div className="mt-4">
              <LeadDetailActions
                key={`${lead.updatedAt.toISOString()}-${lead.status}`}
                leadId={lead.id}
                status={lead.status}
                updatedAt={lead.updatedAt.toISOString()}
                archived={Boolean(lead.archivedAt)}
              />
            </div>
          </Card>
        </aside>
      </div>

      <Card className="p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <CalendarDays className="text-primary size-4" aria-hidden="true" />
          <h2 className="font-semibold">Activity</h2>
        </div>
        <ol className="divide-border mt-4 divide-y">
          {lead.activities.map((activity) => (
            <li key={activity.id} className="py-4 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-medium">{activity.description}</p>
                <time
                  dateTime={activity.createdAt.toISOString()}
                  className="text-secondary text-xs"
                >
                  {formatDate(activity.createdAt)}
                </time>
              </div>
              <p className="text-secondary mt-1 text-xs">
                {activity.performedBy.fullName}
              </p>
              {activity.previousStatus && activity.newStatus && (
                <p className="text-secondary mt-1 text-xs">
                  {activity.previousStatus.replaceAll("_", " ")} →{" "}
                  {activity.newStatus.replaceAll("_", " ")}
                </p>
              )}
            </li>
          ))}
          {!lead.activities.length && (
            <li className="text-secondary py-4 text-sm">
              No activity recorded yet.
            </li>
          )}
        </ol>
      </Card>
    </div>
  );
}
