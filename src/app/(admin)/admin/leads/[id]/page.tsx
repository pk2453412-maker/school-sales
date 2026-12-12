import Link from "next/link";
import { ArrowLeft, CalendarDays, MapPin, School, Users } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InfoBanner } from "@/components/ui/info-banner";
import { ContactActions } from "@/features/leads/components/contact-actions";
import { AdminLeadControls } from "@/features/leads/components/admin-lead-controls";
import { AdminContactPermissionControl } from "@/features/leads/components/admin-contact-permission-control";
import { AdminDuplicateReviews } from "@/features/leads/components/admin-duplicate-reviews";
import {
  LeadPriorityLabel,
  LeadSourceBadge,
  LeadStatusBadge,
} from "@/features/leads/components/lead-status";
import {
  getActiveSalesPartners,
  getAdminLeadDetail,
} from "@/features/leads/services/lead.service";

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

export default async function AdminLeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [lead, partners] = await Promise.all([
    getAdminLeadDetail(id),
    getActiveSalesPartners(),
  ]);
  const archived = Boolean(lead.archivedAt);
  const ownershipExpired =
    lead.ownershipExpiresAt !== null &&
    lead.ownershipExpiresAt.getTime() <= Date.now();

  return (
    <div className="space-y-6">
      <PageHeader
        title={lead.schoolName}
        description={`${lead.leadCode} · ${lead.city}${lead.state ? `, ${lead.state}` : ""}`}
        action={
          <Link
            href="/admin/leads"
            className={buttonVariants({ variant: "outline" })}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            All leads
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <LeadStatusBadge status={lead.status} />
        <LeadSourceBadge source={lead.source} />
        <LeadPriorityLabel priority={lead.priority} />
        {archived && (
          <span className="bg-muted text-secondary rounded-full px-2.5 py-1 text-xs">
            Archived
          </span>
        )}
      </div>

      {lead.status === "DEMO_SCHEDULED" && (
        <InfoBanner title="Partner-planned demo">
          This status does not represent a verified meeting booking.
        </InfoBanner>
      )}

      <Card className="space-y-4 p-4 sm:p-5">
        <div>
          <h2 className="font-semibold">School contact</h2>
          <p className="text-secondary mt-1 text-sm">
            Contact details are visible only to authorized administrators and
            the assigned partner.
          </p>
        </div>
        <ContactActions
          schoolName={lead.schoolName}
          phone={lead.primaryPhone}
          alternatePhone={lead.alternatePhone}
          email={lead.email}
          website={lead.website}
          optedOut={Boolean(lead.contactOptOutAt)}
          phoneNeedsVerification={lead.phoneNeedsVerification}
        />
        {lead.contactOptOutAt && (
          <p className="text-warning text-sm">
            Outbound contact is disabled by the school&apos;s request recorded{" "}
            {formatDate(lead.contactOptOutAt)}.
          </p>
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
              <DetailItem
                label="Created by"
                value={`${lead.createdBy.fullName} · ${lead.createdBy.email}`}
              />
            </dl>
          </Card>
          {lead.contactOptOutAt && (
            <Card className="p-4 sm:p-5">
              <AdminContactPermissionControl
                leadId={lead.id}
                updatedAt={lead.updatedAt.toISOString()}
              />
            </Card>
          )}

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

          <Card className="p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <CalendarDays
                className="text-primary size-4"
                aria-hidden="true"
              />
              <h2 className="font-semibold">Activity timeline</h2>
            </div>
            <ol className="divide-border mt-4 divide-y">
              {lead.activities.map((activity) => (
                <li key={activity.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-medium">
                      {activity.description}
                    </p>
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

        <aside className="space-y-5">
          <Card className="p-4 sm:p-5">
            <h2 className="font-semibold">Ownership</h2>
            <p className="mt-3 text-sm font-medium">
              {lead.assignedPartner?.user.fullName ?? "Unassigned"}
            </p>
            {lead.assignedPartner && (
              <>
                <p className="text-secondary mt-1 text-sm">
                  {lead.assignedPartner.partnerCode} ·{" "}
                  {lead.assignedPartner.user.email}
                </p>
                <p className="text-secondary mt-1 text-xs">
                  Account status:{" "}
                  {lead.assignedPartner.user.status.toLowerCase()}
                </p>
              </>
            )}
            {lead.ownershipExpiresAt && (
              <p
                className={`mt-3 flex items-center gap-1.5 text-sm ${ownershipExpired ? "text-warning" : "text-secondary"}`}
              >
                <MapPin className="size-4" aria-hidden="true" />
                {ownershipExpired ? "Expired " : "Reserved until "}
                {formatDate(lead.ownershipExpiresAt)}
              </p>
            )}
            <div className="border-border mt-5 border-t pt-4">
              <AdminLeadControls
                key={`${lead.updatedAt.toISOString()}-${lead.assignedPartnerId ?? ""}-${archived}`}
                leadId={lead.id}
                assignedPartnerId={lead.assignedPartnerId}
                assignedPartnerName={
                  lead.assignedPartner?.user.fullName ?? null
                }
                updatedAt={lead.updatedAt.toISOString()}
                ownershipExpiresAt={
                  lead.ownershipExpiresAt?.toISOString() ?? null
                }
                archived={archived}
                status={lead.status}
                partners={partners}
              />
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <h2 className="font-semibold">Ownership history</h2>
            <ol className="mt-3 space-y-3">
              {lead.ownershipHistory.map((item) => (
                <li key={item.id} className="border-border border-l-2 pl-3">
                  <p className="text-sm">{item.reason}</p>
                  <p className="text-secondary mt-1 text-xs">
                    {item.previousPartner?.user.fullName ?? "Unassigned"}
                    {" → "}
                    {item.newPartner?.user.fullName ?? "Unassigned"}
                  </p>
                  <p className="text-secondary mt-1 text-xs">
                    {item.changedBy.fullName} · {formatDate(item.createdAt)}
                  </p>
                </li>
              ))}
              {!lead.ownershipHistory.length && (
                <li className="text-secondary text-sm">
                  No ownership changes recorded.
                </li>
              )}
            </ol>
          </Card>
          <section
            aria-labelledby="duplicate-reviews-title"
            className="space-y-3"
          >
            <div>
              <h2 id="duplicate-reviews-title" className="font-semibold">
                Duplicate review requests
              </h2>
              <p className="text-secondary mt-1 text-sm">
                Decide whether a partner-submitted school is already registered
                or is a separate campus.
              </p>
            </div>
            <AdminDuplicateReviews
              reviews={lead.duplicateReviews.map((review) => ({
                ...review,
                lead: {
                  id: lead.id,
                  leadCode: lead.leadCode,
                  schoolName: lead.schoolName,
                },
              }))}
            />
          </section>
        </aside>
      </div>
    </div>
  );
}
