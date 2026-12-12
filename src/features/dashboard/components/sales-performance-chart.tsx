"use client";

import { useReducedMotion } from "motion/react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PerformancePoint } from "@/features/dashboard/dashboard.types";

function formatChartDate(date: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00.000Z`));
}

export function SalesPerformanceChart({
  points,
}: {
  points: PerformancePoint[];
}) {
  const reduceMotion = useReducedMotion();

  return (
    <figure className="min-w-0" aria-label="Sales performance chart">
      <figcaption className="sr-only">
        Line chart showing leads added and interested schools by date. Verified
        conversions are not tracked in this phase.
      </figcaption>
      <div className="h-64 w-full min-w-0 sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={points}
            margin={{ top: 8, right: 12, bottom: 0, left: -18 }}
            accessibilityLayer
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--border)"
              strokeDasharray="3 3"
            />
            <XAxis
              dataKey="date"
              tickFormatter={formatChartDate}
              tickLine={false}
              axisLine={false}
              minTickGap={24}
              tick={{ fill: "var(--secondary)", fontSize: 12 }}
            />
            <YAxis
              allowDecimals={false}
              width={36}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--secondary)", fontSize: 12 }}
            />
            <Tooltip
              cursor={{ stroke: "var(--border)" }}
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null;

                return (
                  <div className="border-border bg-card text-foreground rounded-lg border p-3 text-sm shadow-md">
                    <p className="mb-2 font-medium">
                      {typeof label === "string" ? formatChartDate(label) : ""}
                    </p>
                    {payload.map((item) => (
                      <p
                        key={String(item.dataKey)}
                        className="text-secondary flex justify-between gap-5"
                      >
                        <span>{item.name}</span>
                        <span className="text-foreground font-medium tabular-nums">
                          {item.value}
                        </span>
                      </p>
                    ))}
                  </div>
                );
              }}
            />
            <Line
              type="monotone"
              dataKey="leads"
              name="Leads"
              stroke="var(--primary)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
              isAnimationActive={!reduceMotion}
              animationDuration={200}
            />
            <Line
              type="monotone"
              dataKey="interested"
              name="Interested"
              stroke="var(--warning)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
              isAnimationActive={!reduceMotion}
              animationDuration={200}
            />
            <Line
              type="monotone"
              dataKey="closedDeals"
              name="Closed deals"
              stroke="var(--success)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
              isAnimationActive={!reduceMotion}
              animationDuration={200}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Sales performance chart data</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Leads</th>
            <th scope="col">Interested schools</th>
            <th scope="col">Verified conversions</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.date}>
              <th scope="row">{formatChartDate(point.date)}</th>
              <td>{point.leads}</td>
              <td>{point.interested}</td>
              <td>{point.closedDeals ?? "Not tracked"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
