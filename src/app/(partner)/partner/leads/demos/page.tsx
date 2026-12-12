import Link from "next/link";
import { CalendarCheck, CalendarClock, CalendarDays } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSection } from "@/components/shared/page-section";
import { EmptyState } from "@/components/shared/empty-state";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { DemoBookingCard } from "@/features/demos/components/demo-booking-card";
import { DemoBookingCreator } from "@/features/demos/components/demo-booking-creator";
import {
  getDemoDurationOptions,
  getPartnerDemoLeadOptions,
  getPartnerDemos,
} from "@/features/demos/demo.service";
import { getBusinessTimezone } from "@/features/follow-ups/services/follow-up.service";
import type { DemoFilter } from "@/features/demos/demo.types";

const filters: { value: DemoFilter; label: string }[] = [
  { value: "TODAY", label: "Today" },
  { value: "UPCOMING", label: "Upcoming" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

export default async function PartnerDemosPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; new?: string }>;
}) {
  const params = await searchParams;
  const filter = filters.some((item) => item.value === params.filter)
    ? (params.filter as DemoFilter)
    : "UPCOMING";
  const [result, leads, durationOptions, timeZone] = await Promise.all([
    getPartnerDemos(filter),
    getPartnerDemoLeadOptions(),
    getDemoDurationOptions(),
    getBusinessTimezone(),
  ]);
  const counts = [
    { label: "Today's demos", value: result.summary.today, icon: CalendarDays },
    { label: "Upcoming", value: result.summary.upcoming, icon: CalendarClock },
    {
      label: "Completed",
      value: result.summary.completed,
      icon: CalendarCheck,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Demos"
        description="Schedule and manage product demonstrations for your schools."
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/partner/resources/demo"
              className={buttonVariants({ variant: "outline" })}
            >
              Open live demo
            </Link>
            <DemoBookingCreator
              leads={leads}
              durationOptions={durationOptions}
              timeZone={timeZone}
              initiallyOpen={params.new === "1"}
            />
          </div>
        }
      />

      <section
        aria-label="Demonstration statistics"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3"
      >
        {counts.map(({ label, value, icon: Icon }) => (
          <Card key={label} className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-secondary text-sm font-medium">{label}</p>
              <Icon className="text-secondary size-4" aria-hidden="true" />
            </div>
            <p className="mt-3 text-2xl font-semibold tabular-nums">
              {value.toLocaleString("en-IN")}
            </p>
          </Card>
        ))}
      </section>

      <PageSection
        title="Demo schedule"
        description={`Times shown in ${timeZone}.`}
      >
        <nav
          aria-label="Demo status filters"
          className="flex gap-2 overflow-x-auto pb-2"
        >
          {filters.map((item) => (
            <Link
              key={item.value}
              href={`/partner/leads/demos?filter=${item.value}`}
              aria-current={filter === item.value ? "page" : undefined}
              className={`inline-flex min-h-10 shrink-0 items-center rounded-full px-4 text-sm font-medium ${
                filter === item.value
                  ? "bg-primary text-white"
                  : "bg-muted text-secondary hover:text-foreground"
              }`}
            >
              {item.label}
              {item.value === "CANCELLED" && (
                <span className="ml-1.5 tabular-nums">
                  ({result.summary.cancelled})
                </span>
              )}
            </Link>
          ))}
        </nav>
        {result.bookings.length ? (
          <div className="space-y-3">
            {result.bookings.map((booking) => (
              <DemoBookingCard
                key={booking.id}
                booking={booking}
                timeZone={timeZone}
                durationOptions={durationOptions}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            title={
              filter === "TODAY"
                ? "No demos scheduled today"
                : filter === "UPCOMING"
                  ? "No upcoming demos"
                  : filter === "COMPLETED"
                    ? "No completed demos yet"
                    : "No cancelled demos"
            }
            description="Schedule a demonstration from an authorized school lead."
          />
        )}
      </PageSection>
    </div>
  );
}
