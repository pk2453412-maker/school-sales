"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import type { AdminRangeKey } from "@/features/dashboard/services/admin-dashboard.service";

const RevenueChart = dynamic(
  () => import("./admin-charts-inner").then((m) => m.RevenueChartInner),
  { ssr: false, loading: () => <Skeleton className="h-60 w-full" /> },
);
const AcquisitionChart = dynamic(
  () => import("./admin-charts-inner").then((m) => m.AcquisitionChartInner),
  { ssr: false, loading: () => <Skeleton className="h-60 w-full" /> },
);
const PipelineChart = dynamic(
  () => import("./admin-charts-inner").then((m) => m.PipelineChartInner),
  { ssr: false, loading: () => <Skeleton className="h-60 w-full" /> },
);
const CommissionPayoutChart = dynamic(
  () =>
    import("./admin-charts-inner").then((m) => m.CommissionPayoutChartInner),
  { ssr: false, loading: () => <Skeleton className="h-60 w-full" /> },
);

const RANGES: { key: AdminRangeKey; label: string }[] = [
  { key: "30d", label: "30 days" },
  { key: "90d", label: "90 days" },
  { key: "365d", label: "12 months" },
  { key: "all", label: "All time" },
];

export function AdminDashboardCharts({
  range,
  charts,
}: {
  range: AdminRangeKey;
  charts: {
    revenuePerformance: { period: string; collectedRevenue: number }[];
    schoolAcquisition: { period: string; newSchools: number }[];
    salesPipeline: { stage: string; count: number }[];
    commissionAndPayouts: {
      period: string;
      approvedCommissions: number;
      paidPayouts: number;
    }[];
  };
}) {
  const hasLeads = charts.salesPipeline.some((p) => p.count > 0);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Performance Overview</h2>
          <p className="text-secondary text-xs">
            All metrics aggregate live database records without projected
            assumptions.
          </p>
        </div>
        <div
          role="group"
          aria-label="Chart timeframe"
          className="border-border bg-card inline-flex flex-wrap rounded-lg border p-1"
        >
          {RANGES.map((opt) => (
            <Link
              key={opt.key}
              href={`/admin/dashboard?range=${opt.key}`}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                range === opt.key
                  ? "bg-primary text-white"
                  : "text-secondary hover:text-foreground"
              }`}
            >
              {opt.label}
            </Link>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3 p-4 sm:p-5">
          <div>
            <h3 className="font-semibold">Revenue Performance</h3>
            <p className="text-secondary text-xs">
              Verified collected client subscription revenue.
            </p>
          </div>
          {charts.revenuePerformance.length > 0 ? (
            <RevenueChart data={charts.revenuePerformance} />
          ) : (
            <EmptyState
              title="No verified payments in range"
              description="Verified subscription collections will chart here automatically."
            />
          )}
        </Card>

        <Card className="space-y-3 p-4 sm:p-5">
          <div>
            <h3 className="font-semibold">School Acquisition</h3>
            <p className="text-secondary text-xs">
              New verified school clients converted over time.
            </p>
          </div>
          {charts.schoolAcquisition.length > 0 ? (
            <AcquisitionChart data={charts.schoolAcquisition} />
          ) : (
            <EmptyState
              title="No school conversions in range"
              description="Verified client conversions will appear here."
            />
          )}
        </Card>

        <Card className="space-y-3 p-4 sm:p-5">
          <div>
            <h3 className="font-semibold">Sales Pipeline</h3>
            <p className="text-secondary text-xs">
              Active school leads across sales stages.
            </p>
          </div>
          {hasLeads ? (
            <PipelineChart data={charts.salesPipeline} />
          ) : (
            <EmptyState
              title="No active leads yet"
              description="Lead stage counts will populate once school leads are created."
            />
          )}
        </Card>

        <Card className="space-y-3 p-4 sm:p-5">
          <div>
            <h3 className="font-semibold">Commission and Payouts</h3>
            <p className="text-secondary text-xs">
              Approved commission liabilities compared with actual recorded
              payouts.
            </p>
          </div>
          {charts.commissionAndPayouts.length > 0 ? (
            <CommissionPayoutChart data={charts.commissionAndPayouts} />
          ) : (
            <EmptyState
              title="No commissions or payouts in range"
              description="Approved commissions and paid partner transfers appear here."
            />
          )}
        </Card>
      </div>
    </section>
  );
}
