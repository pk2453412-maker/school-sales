import {
  Activity,
  BadgeCheck,
  Building2,
  CalendarDays,
  CalendarCheck,
  CircleDollarSign,
  Phone,
  MessageSquareText,
  FileText,
  Presentation,
} from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Card } from "@/components/ui/card";
import { ModuleUnavailable } from "@/features/dashboard/components/module-unavailable";
import type {
  DashboardModule,
  RecentActivityItem,
  SalesActivityAction,
} from "@/features/dashboard/dashboard.types";
import { formatActivityTimestamp } from "@/features/dashboard/dashboard.utils";

const activityIcons = {
  LEAD_CREATED: Building2,
  LEAD_DETAILS_UPDATED: Building2,
  LEAD_STATUS_CHANGED: Activity,
  LEAD_NOTE_ADDED: Activity,
  LEAD_OWNERSHIP_CHANGED: Activity,
  LEAD_CONTACTED: Phone,
  LEAD_CALL_LOGGED: Phone,
  LEAD_COMMUNICATION_REPORTED: MessageSquareText,
  FOLLOW_UP_SCHEDULED: CalendarDays,
  FOLLOW_UP_COMPLETED: CalendarCheck,
  FOLLOW_UP_CANCELLED: CalendarDays,
  DEMO_SCHEDULED: Presentation,
  DEMO_COMPLETED: Presentation,
  DEMO_CANCELLED: CalendarDays,
  QUOTATION_CREATED: FileText,
  QUOTATION_ISSUED: FileText,
  QUOTATION_SHARED: FileText,
  QUOTATION_ACCEPTANCE_REPORTED: FileText,
  QUOTATION_CANCELLED: FileText,
  REFERRAL_ENQUIRY: Building2,
  CLIENT_REGISTRATION_SUBMITTED: FileText,
  CLIENT_CONVERTED: BadgeCheck,
  PAYMENT_REPORTED: CircleDollarSign,
  PAYMENT_VERIFIED: CircleDollarSign,
  PAYMENT_REVERSED: CircleDollarSign,
  DEAL_CLOSED: BadgeCheck,
  COMMISSION_APPROVED: CircleDollarSign,
  COMMISSION_PAID: CircleDollarSign,
  COMMISSION_GENERATED: CircleDollarSign,
  COMMISSION_ADJUSTED: CircleDollarSign,
  OWNERSHIP_EXPIRED_FLAGGED: CalendarDays,
} satisfies Record<SalesActivityAction, typeof Activity>;

export function RecentActivity({
  module,
  timeZone,
}: {
  module: DashboardModule<RecentActivityItem[]>;
  timeZone: string;
}) {
  if (
    module.status === "not_implemented" ||
    module.status === "temporary_failure"
  ) {
    return (
      <ModuleUnavailable
        title="Recent activity is temporarily unavailable"
        message={module.message}
        icon={Activity}
      />
    );
  }

  if (module.status === "empty") {
    return (
      <Card className="p-4 sm:p-5">
        <EmptyState
          title="No school sales activity yet"
          description="New leads and sales progress will appear here."
        />
      </Card>
    );
  }

  return (
    <Card className="divide-border divide-y p-4 sm:p-5">
      {module.data.map((item) => {
        const Icon = activityIcons[item.action];

        return (
          <article
            key={item.id}
            className="flex gap-3 py-3 first:pt-0 last:pb-0"
          >
            <span className="bg-muted text-secondary flex size-9 shrink-0 items-center justify-center rounded-lg">
              <Icon aria-hidden="true" className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{item.summary}</p>
              {item.entityLabel && (
                <p className="text-secondary mt-0.5 truncate text-sm">
                  {item.entityLabel}
                </p>
              )}
              <time
                dateTime={item.createdAt}
                className="text-secondary mt-1 block text-xs"
              >
                {formatActivityTimestamp(item.createdAt, timeZone)}
              </time>
            </div>
          </article>
        );
      })}
    </Card>
  );
}
