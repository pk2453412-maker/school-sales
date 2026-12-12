import Link from "next/link";
import {
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  ClockAlert,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Card } from "@/components/ui/card";
import { Tabs } from "@/components/ui/tabs";
import { LeadWorkspaceNav } from "@/features/leads/components/lead-workspace-nav";
import { FollowUpCard } from "@/features/follow-ups/components/follow-up-card";
import { FollowUpCreator } from "@/features/follow-ups/components/follow-up-creator";
import {
  getBusinessTimezone,
  getFollowUpLeadOptions,
  getPartnerFollowUps,
  type FollowUpFilter,
} from "@/features/follow-ups/services/follow-up.service";

type SearchParams = Record<string, string | string[] | undefined>;

const FOLLOW_UP_FILTERS: {
  label: string;
  value: FollowUpFilter;
}[] = [
  { label: "Today", value: "TODAY" },
  { label: "Overdue", value: "OVERDUE" },
  { label: "Upcoming", value: "UPCOMING" },
  { label: "Completed", value: "COMPLETED" },
];

function getFilter(value: string | string[] | undefined): FollowUpFilter {
  const first = Array.isArray(value) ? value[0] : value;
  return FOLLOW_UP_FILTERS.some((filter) => filter.value === first)
    ? (first as FollowUpFilter)
    : "TODAY";
}

export default async function PartnerFollowUpsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const filter = getFilter(params.filter);
  const leadIdValue = Array.isArray(params.leadId)
    ? params.leadId[0]
    : params.leadId;
  const leadId = leadIdValue?.slice(0, 40);
  const initiallyOpen =
    (Array.isArray(params.new) ? params.new[0] : params.new) === "1";
  const [result, leadOptions, timeZone] = await Promise.all([
    getPartnerFollowUps(filter),
    getFollowUpLeadOptions(),
    getBusinessTimezone(),
  ]);
  const selectedLead = leadOptions.find((lead) => lead.id === leadId);
  const todayLabel = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "full",
    timeZone,
  }).format(new Date());
  const summaryCards = [
    {
      label: "Due today",
      value: result.summary.dueToday,
      icon: CalendarDays,
    },
    {
      label: "Overdue",
      value: result.summary.overdue,
      icon: ClockAlert,
      urgent: result.summary.overdue > 0,
    },
    {
      label: "Upcoming",
      value: result.summary.upcoming,
      icon: CalendarClock,
    },
    {
      label: "Completed today",
      value: result.summary.completedToday,
      icon: CalendarCheck2,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Follow-ups"
        description={`${todayLabel} · Your scheduled school tasks`}
        action={
          <FollowUpCreator
            leads={leadOptions}
            timeZone={timeZone}
            initialLeadId={selectedLead?.id}
            initiallyOpen={initiallyOpen}
          />
        }
      />
      <LeadWorkspaceNav current="follow-ups" />

      <section
        aria-label="Follow-up summary"
        className="grid grid-cols-2 gap-3 xl:grid-cols-4"
      >
        {summaryCards.map(({ label, value, icon: Icon, urgent }) => (
          <Card key={label} className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-secondary text-sm font-medium">{label}</p>
              <Icon
                className={`size-4 ${urgent ? "text-danger" : "text-secondary"}`}
                aria-hidden="true"
              />
            </div>
            <p
              className={`mt-3 text-2xl font-semibold tabular-nums ${urgent ? "text-danger" : ""}`}
            >
              {value.toLocaleString("en-IN")}
            </p>
          </Card>
        ))}
      </section>

      <Tabs
        items={FOLLOW_UP_FILTERS.map((item) => ({
          label: `${item.label} (${result.summary[
            item.value === "TODAY"
              ? "dueToday"
              : item.value === "OVERDUE"
                ? "overdue"
                : item.value === "UPCOMING"
                  ? "upcoming"
                  : "completed"
          ].toLocaleString("en-IN")})`,
          href:
            item.value === "TODAY"
              ? "/partner/leads/follow-ups"
              : `/partner/leads/follow-ups?filter=${item.value}`,
          current: filter === item.value,
        }))}
      />

      {result.followUps.length ? (
        <div className="space-y-3">
          {result.followUps.map((followUp) => (
            <FollowUpCard
              key={followUp.id}
              followUp={followUp}
              timeZone={timeZone}
              now={new Date()}
            />
          ))}
        </div>
      ) : (
        <Card className="p-6 sm:p-8">
          <EmptyState
            icon={<CalendarDays className="size-6" aria-hidden="true" />}
            title={
              filter === "TODAY"
                ? "You're all caught up!"
                : `No ${filter.toLowerCase()} follow-ups`
            }
            description={
              filter === "TODAY"
                ? "No pending follow-ups for today."
                : "Follow-up tasks in this view will appear here."
            }
            action={
              <Link
                href="/partner/leads"
                className="text-primary inline-flex min-h-11 items-center font-medium hover:underline"
              >
                View my leads
              </Link>
            }
          />
        </Card>
      )}
    </div>
  );
}
