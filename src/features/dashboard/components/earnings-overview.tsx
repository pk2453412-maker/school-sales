import Link from "next/link";
import { ArrowRight, CircleDollarSign } from "lucide-react";
import { Card } from "@/components/ui/card";
import type {
  DashboardModule,
  EarningsOverview,
} from "@/features/dashboard/dashboard.types";
import { formatIndianCurrency } from "@/features/dashboard/dashboard.utils";

const earningFields = [
  ["Total earned", "totalEarned"],
  ["Approved · unpaid", "approvedUnpaid"],
  ["Paid", "paid"],
  ["Awaiting approval", "awaitingApproval"],
] as const;

export function EarningsOverviewCard({
  module,
}: {
  module: DashboardModule<EarningsOverview>;
}) {
  if (
    module.status === "not_implemented" ||
    module.status === "temporary_failure"
  ) {
    return (
      <Card className="bg-primary overflow-hidden border-0 p-5 text-white shadow-sm sm:p-6">
        <div className="flex items-start gap-3">
          <CircleDollarSign
            aria-hidden="true"
            className="mt-0.5 size-5 shrink-0"
          />
          <div>
            <h2 className="text-base font-semibold">Commission overview</h2>
            <p className="mt-2 text-sm leading-5 text-white/85">
              {module.message}
            </p>
          </div>
        </div>
        <Link
          href="/partner/earnings"
          className="text-primary focus-visible:ring-offset-primary mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold transition-colors hover:bg-white/90 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          View earnings
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </Card>
    );
  }

  return (
    <Card className="bg-primary overflow-hidden border-0 p-5 text-white shadow-sm sm:p-6">
      <div className="flex items-center gap-2">
        <CircleDollarSign aria-hidden="true" className="size-5" />
        <h2 className="text-base font-semibold">Commission overview</h2>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3">
        {earningFields.map(([label, key]) => (
          <div key={key} className="rounded-lg bg-white/10 p-3">
            <p className="text-xs leading-5 text-white/80">{label}</p>
            <p className="mt-1 text-lg font-semibold">
              {formatIndianCurrency(module.data[key])}
            </p>
          </div>
        ))}
      </div>
      <Link
        href="/partner/earnings"
        className="text-primary focus-visible:ring-offset-primary mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold transition-colors hover:bg-white/90 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        View earnings
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </Card>
  );
}
