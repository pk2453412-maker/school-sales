import { CalendarDays } from "lucide-react";
import type { PartnerDashboardProfile } from "@/features/dashboard/dashboard.types";

export function WelcomeHeader({
  partner,
}: {
  partner: PartnerDashboardProfile;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-secondary mb-1 text-sm font-medium">
          {partner.greeting}
        </p>
        <h1 className="text-[26px] leading-tight font-semibold tracking-tight sm:text-[28px]">
          {partner.firstName}
        </h1>
        <p className="text-secondary mt-2 text-sm leading-6">
          Here is your sales overview for today.
        </p>
      </div>
      <p className="text-secondary inline-flex min-h-10 items-center gap-2 text-sm">
        <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
        <time>{partner.dateLabel}</time>
      </p>
    </header>
  );
}
