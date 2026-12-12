import Link from "next/link";
import { Activity, CalendarClock, PhoneCall } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { CALL_OUTCOME_LABELS } from "@/features/calling/call.constants";
import { getAdminSalesActivity } from "@/features/calling/services/admin-activity.service";

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function formatDate(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(date);
}

export default async function AdminLeadActivityPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const result = await getAdminSalesActivity({
    partnerId: first(params.partner),
    range: first(params.range),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Partner sales activity"
        description="Review self-reported calls, follow-up tasks and recent lead progression."
      />

      <Card className="p-4 sm:p-5">
        <form className="grid gap-4 sm:grid-cols-[minmax(12rem,1fr)_minmax(10rem,16rem)_auto] sm:items-end">
          <label className="text-sm font-medium">
            Sales partner
            <Select
              name="partner"
              defaultValue={result.selectedPartnerId}
              className="mt-1.5"
            >
              <option value="">All partners</option>
              {result.partners.map((partner) => (
                <option key={partner.id} value={partner.id}>
                  {partner.user.fullName} · {partner.partnerCode}
                </option>
              ))}
            </Select>
          </label>
          <label className="text-sm font-medium">
            Time period
            <Select name="range" defaultValue={result.range} className="mt-1.5">
              <option value="today">Today</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
            </Select>
          </label>
          <button
            type="submit"
            className="bg-primary text-primary-foreground inline-flex h-11 items-center justify-center rounded-lg px-4 text-sm font-medium"
          >
            Apply filters
          </button>
        </form>
      </Card>

      <section className="grid gap-4 xl:grid-cols-2">
        <Card className="p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <PhoneCall className="text-primary size-4" aria-hidden="true" />
            <h2 className="font-semibold">Reported calls</h2>
          </div>
          <p className="text-secondary mt-1 text-sm">
            Latest {result.callLogs.length} call records · all are self-reported
          </p>
          {result.callLogs.length ? (
            <ul className="mt-4 divide-y">
              {result.callLogs.map((call) => (
                <li key={call.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <Link
                      href={`/admin/leads/${call.lead.id}`}
                      className="text-primary font-medium hover:underline"
                    >
                      {call.lead.schoolName}
                    </Link>
                    <time
                      dateTime={call.occurredAt.toISOString()}
                      className="text-secondary text-xs"
                    >
                      {formatDate(call.occurredAt, result.timeZone)}
                    </time>
                  </div>
                  <p className="text-secondary mt-1 text-sm">
                    {call.partner.user.fullName} ·{" "}
                    {CALL_OUTCOME_LABELS[call.callOutcome]} ·{" "}
                    {call.callDirection.toLowerCase()}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-secondary mt-4 text-sm">
              No call activity matches these filters.
            </p>
          )}
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <CalendarClock className="text-primary size-4" aria-hidden="true" />
            <h2 className="font-semibold">Follow-up tasks</h2>
          </div>
          <p className="text-secondary mt-1 text-sm">
            Up to 100 upcoming, overdue and recently completed tasks
          </p>
          {result.followUps.length ? (
            <ul className="mt-4 divide-y">
              {result.followUps.map((followUp) => {
                const overdue =
                  followUp.status === "PENDING" &&
                  followUp.scheduledAt.getTime() < Date.now();
                return (
                  <li key={followUp.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <Link
                        href={`/admin/leads/${followUp.lead.id}`}
                        className="text-primary font-medium hover:underline"
                      >
                        {followUp.lead.schoolName}
                      </Link>
                      <time
                        dateTime={followUp.scheduledAt.toISOString()}
                        className="text-secondary text-xs"
                      >
                        {formatDate(followUp.scheduledAt, result.timeZone)}
                      </time>
                    </div>
                    <p className="text-secondary mt-1 text-sm">
                      {followUp.partner.user.fullName} ·{" "}
                      {followUp.followUpType.toLowerCase().replaceAll("_", " ")}
                      {" · "}
                      {followUp.status === "COMPLETED"
                        ? "Completed"
                        : overdue
                          ? "Overdue"
                          : "Pending"}
                    </p>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-secondary mt-4 text-sm">
              No follow-up tasks match these filters.
            </p>
          )}
        </Card>
      </section>

      <Card className="p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <Activity className="text-primary size-4" aria-hidden="true" />
          <h2 className="font-semibold">Lead progression</h2>
        </div>
        <p className="text-secondary mt-1 text-sm">
          Latest 50 partner activity records in the selected period
        </p>
        {result.activities.length ? (
          <ul className="mt-4 divide-y">
            {result.activities.map((activity) => (
              <li key={activity.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <Link
                    href={`/admin/leads/${activity.lead.id}`}
                    className="text-primary font-medium hover:underline"
                  >
                    {activity.lead.schoolName}
                  </Link>
                  <time
                    dateTime={activity.createdAt.toISOString()}
                    className="text-secondary text-xs"
                  >
                    {formatDate(activity.createdAt, result.timeZone)}
                  </time>
                </div>
                <p className="mt-1 text-sm">{activity.description}</p>
                <p className="text-secondary mt-1 text-xs">
                  {activity.performedBy.fullName}
                  {activity.previousStatus && activity.newStatus
                    ? ` · ${activity.previousStatus.replaceAll("_", " ")} → ${activity.newStatus.replaceAll("_", " ")}`
                    : ""}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-secondary mt-4 text-sm">
            No partner activity matches these filters.
          </p>
        )}
      </Card>
    </div>
  );
}
