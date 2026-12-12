"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";

type EarningsPoint = { date: string; amount: number };
type RangeKey = "this_month" | "30d" | "90d" | "all";

const InnerChart = dynamic(
  () => import("./earnings-chart-inner").then((mod) => mod.EarningsChartInner),
  {
    ssr: false,
    loading: () => <Skeleton className="h-64 w-full" />,
  },
);

const RANGE_OPTIONS: { key: RangeKey; label: string }[] = [
  { key: "this_month", label: "This month" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "all", label: "All time" },
];

export function EarningsChart({ points }: { points: EarningsPoint[] }) {
  const [range, setRange] = useState<RangeKey>("30d");

  const now = new Date();
  const monthPrefix = now.toISOString().slice(0, 7);
  const cutoff30 = new Date(now.getTime() - 30 * 86400_000)
    .toISOString()
    .slice(0, 10);
  const cutoff90 = new Date(now.getTime() - 90 * 86400_000)
    .toISOString()
    .slice(0, 10);

  const filtered = points.filter((p) => {
    if (range === "this_month") return p.date.startsWith(monthPrefix);
    if (range === "30d") return p.date >= cutoff30;
    if (range === "90d") return p.date >= cutoff90;
    return true;
  });

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold">Approved earnings trend</h3>
          <p className="text-secondary mt-0.5 text-xs">
            Based strictly on approved and paid commissions (excludes pending or
            projected amounts).
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {RANGE_OPTIONS.map((opt) => (
            <Button
              key={opt.key}
              type="button"
              size="sm"
              variant={range === opt.key ? "primary" : "outline"}
              onClick={() => setRange(opt.key)}
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>

      {filtered.length ? (
        <InnerChart points={filtered} />
      ) : (
        <EmptyState
          title="No approved commissions in this period"
          description="Approved commission earnings will be charted here as verified school payments are approved."
        />
      )}
    </Card>
  );
}
