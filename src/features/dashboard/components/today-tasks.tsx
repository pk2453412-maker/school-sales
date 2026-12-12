import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Card } from "@/components/ui/card";
import { ModuleUnavailable } from "@/features/dashboard/components/module-unavailable";
import type {
  DashboardModule,
  DashboardTask,
} from "@/features/dashboard/dashboard.types";
import { FollowUpCard } from "@/features/follow-ups/components/follow-up-card";

export function TodayTasks({
  module,
  timeZone,
}: {
  module: DashboardModule<DashboardTask[]>;
  timeZone: string;
}) {
  if (
    module.status === "not_implemented" ||
    module.status === "temporary_failure"
  ) {
    return (
      <ModuleUnavailable
        title={
          module.status === "temporary_failure"
            ? "Tasks are temporarily unavailable"
            : "No tasks to show yet"
        }
        message={module.message}
        icon={CalendarDays}
      />
    );
  }

  if (module.status === "empty") {
    return (
      <Card className="p-4 sm:p-5">
        <EmptyState
          icon={<CalendarDays className="size-6" aria-hidden="true" />}
          title="You're all caught up!"
          description="No pending tasks are due soon."
          action={
            <Link
              href="/partner/leads/follow-ups"
              className="text-primary inline-flex min-h-11 items-center font-medium hover:underline"
            >
              View all follow-ups
            </Link>
          }
        />
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {module.data.map((task) => (
        <FollowUpCard
          key={task.id}
          followUp={task}
          timeZone={timeZone}
          now={new Date()}
        />
      ))}
      <Link
        href="/partner/leads/follow-ups"
        className="text-primary inline-flex min-h-11 items-center font-medium hover:underline"
      >
        View all follow-ups
      </Link>
    </div>
  );
}
