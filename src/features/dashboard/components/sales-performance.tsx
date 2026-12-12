"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { ModuleUnavailable } from "@/features/dashboard/components/module-unavailable";
import type {
  DashboardModule,
  PerformanceRange,
  SalesPerformanceData,
} from "@/features/dashboard/dashboard.types";
import { filterPerformancePoints } from "@/features/dashboard/dashboard.utils";

const Chart = dynamic(
  () =>
    import("@/features/dashboard/components/sales-performance-chart").then(
      (module) => module.SalesPerformanceChart,
    ),
  {
    ssr: false,
    loading: () => <Skeleton className="h-64 w-full sm:h-72" />,
  },
);

const ranges: { key: PerformanceRange; label: string }[] = [
  { key: "last_7_days", label: "7 days" },
  { key: "last_30_days", label: "30 days" },
  { key: "this_month", label: "This month" },
];

export function SalesPerformance({
  module,
}: {
  module: DashboardModule<SalesPerformanceData>;
}) {
  const [range, setRange] = useState<PerformanceRange>("last_30_days");

  if (
    module.status === "not_implemented" ||
    module.status === "temporary_failure"
  ) {
    return (
      <ModuleUnavailable
        title={
          module.status === "temporary_failure"
            ? "Performance data is temporarily unavailable"
            : "Sales trends will appear here"
        }
        message={module.message}
        icon={TrendingUp}
      />
    );
  }

  if (module.status === "empty") {
    return (
      <Card className="p-4 sm:p-5">
        <EmptyState
          title="No sales trends yet"
          description="Your lead and conversion activity will appear here when available."
        />
      </Card>
    );
  }

  const points = filterPerformancePoints(
    module.data.points,
    range,
    module.data.asOfDate,
  );

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap gap-2" aria-label="Performance date range">
        {ranges.map((option) => (
          <Button
            key={option.key}
            type="button"
            variant={range === option.key ? "primary" : "outline"}
            aria-pressed={range === option.key}
            onClick={() => setRange(option.key)}
          >
            {option.label}
          </Button>
        ))}
      </div>
      {points.length ? (
        <Chart points={points} />
      ) : (
        <EmptyState
          title="No activity in this period"
          description="Choose a different date range to view sales activity."
        />
      )}
      <div className="text-secondary flex flex-wrap gap-x-4 gap-y-2 text-xs">
        <span className="inline-flex items-center gap-2">
          <span className="bg-primary size-2 rounded-full" aria-hidden="true" />
          Leads
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="bg-warning size-2 rounded-full" aria-hidden="true" />
          Interested schools
        </span>
        {points.some((point) => point.closedDeals !== null) ? (
          <span className="inline-flex items-center gap-2">
            <span
              className="bg-success size-2 rounded-full"
              aria-hidden="true"
            />
            Verified conversions
          </span>
        ) : (
          <span className="text-secondary">
            Verified conversions are not tracked yet
          </span>
        )}
      </div>
    </Card>
  );
}
