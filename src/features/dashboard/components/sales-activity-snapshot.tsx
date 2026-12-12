import { Activity, CalendarClock, CalendarCheck, Phone } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ModuleUnavailable } from "@/features/dashboard/components/module-unavailable";
import type {
  DashboardModule,
  SalesActivityAnalytics,
} from "@/features/dashboard/dashboard.types";

export function SalesActivitySnapshot({
  module,
}: {
  module: DashboardModule<SalesActivityAnalytics>;
}) {
  if (
    module.status === "not_implemented" ||
    module.status === "temporary_failure"
  ) {
    return (
      <ModuleUnavailable
        title="Sales activity is temporarily unavailable"
        message={module.message}
        icon={Activity}
      />
    );
  }

  const data = module.data;
  const metrics = [
    { label: "Calls today", value: data.callsLoggedToday, icon: Phone },
    { label: "Calls this week", value: data.callsLoggedThisWeek, icon: Phone },
    {
      label: "Schools contacted today",
      value: data.schoolsContactedToday,
      icon: Activity,
    },
    {
      label: "Conversations today",
      value: data.successfulConversationsToday,
      icon: Activity,
    },
    {
      label: "Interested call outcomes",
      value: data.interestedCallsToday,
      icon: Activity,
    },
    {
      label: "Follow-ups completed today",
      value: data.completedFollowUpsToday,
      icon: CalendarCheck,
    },
    {
      label: "Overdue follow-ups",
      value: data.overdueFollowUps,
      icon: CalendarClock,
      warning: data.overdueFollowUps > 0,
    },
    {
      label: "Upcoming follow-ups",
      value: data.upcomingFollowUps,
      icon: CalendarClock,
    },
    {
      label: "Upcoming demos",
      value: data.upcomingDemos,
      icon: CalendarClock,
    },
  ];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {metrics.map(({ label, value, icon: Icon, warning }) => (
          <Card key={label} className="p-3 sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-secondary text-xs font-medium">{label}</p>
              <Icon
                className={`size-4 ${warning ? "text-danger" : "text-secondary"}`}
                aria-hidden="true"
              />
            </div>
            <p
              className={`mt-2 text-xl font-semibold tabular-nums ${warning ? "text-danger" : ""}`}
            >
              {value.toLocaleString("en-IN")}
            </p>
          </Card>
        ))}
      </div>
      <p className="text-secondary text-xs">
        Call totals are self-reported. Schools contacted counts unique schools
        with a conversation outcome.
      </p>
    </div>
  );
}
