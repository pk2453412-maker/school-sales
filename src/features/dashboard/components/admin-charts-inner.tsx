"use client";

import { useReducedMotion } from "motion/react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

function formatMoney(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

const tooltipStyle = {
  backgroundColor: "var(--card)",
  borderColor: "var(--border)",
  borderRadius: "0.5rem",
  fontSize: "0.8125rem",
};

export function RevenueChartInner({
  data,
}: {
  data: { period: string; collectedRevenue: number }[];
}) {
  const reduceMotion = useReducedMotion();
  return (
    <div className="h-60 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid
            vertical={false}
            stroke="var(--border)"
            strokeDasharray="3 3"
          />
          <XAxis
            dataKey="period"
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--secondary)", fontSize: 11 }}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={58}
            tick={{ fill: "var(--secondary)", fontSize: 11 }}
          />
          <Tooltip
            formatter={(value) => formatMoney(Number(value ?? 0))}
            contentStyle={tooltipStyle}
          />
          <Bar
            dataKey="collectedRevenue"
            name="Verified revenue"
            fill="var(--primary)"
            radius={[6, 6, 0, 0]}
            isAnimationActive={!reduceMotion}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AcquisitionChartInner({
  data,
}: {
  data: { period: string; newSchools: number }[];
}) {
  const reduceMotion = useReducedMotion();
  return (
    <div className="h-60 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid
            vertical={false}
            stroke="var(--border)"
            strokeDasharray="3 3"
          />
          <XAxis
            dataKey="period"
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--secondary)", fontSize: 11 }}
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            width={36}
            tick={{ fill: "var(--secondary)", fontSize: 11 }}
          />
          <Tooltip contentStyle={tooltipStyle} />
          <Bar
            dataKey="newSchools"
            name="Verified schools"
            fill="#16A34A"
            radius={[6, 6, 0, 0]}
            isAnimationActive={!reduceMotion}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PipelineChartInner({
  data,
}: {
  data: { stage: string; count: number }[];
}) {
  const reduceMotion = useReducedMotion();
  return (
    <div className="h-60 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid
            vertical={false}
            stroke="var(--border)"
            strokeDasharray="3 3"
          />
          <XAxis
            dataKey="stage"
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--secondary)", fontSize: 10 }}
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            width={36}
            tick={{ fill: "var(--secondary)", fontSize: 11 }}
          />
          <Tooltip contentStyle={tooltipStyle} />
          <Bar
            dataKey="count"
            name="School leads"
            fill="#2563EB"
            radius={[6, 6, 0, 0]}
            isAnimationActive={!reduceMotion}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CommissionPayoutChartInner({
  data,
}: {
  data: { period: string; approvedCommissions: number; paidPayouts: number }[];
}) {
  const reduceMotion = useReducedMotion();
  return (
    <div className="h-60 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid
            vertical={false}
            stroke="var(--border)"
            strokeDasharray="3 3"
          />
          <XAxis
            dataKey="period"
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--secondary)", fontSize: 11 }}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={58}
            tick={{ fill: "var(--secondary)", fontSize: 11 }}
          />
          <Tooltip
            formatter={(value) => formatMoney(Number(value ?? 0))}
            contentStyle={tooltipStyle}
          />
          <Legend wrapperStyle={{ fontSize: "0.75rem" }} />
          <Bar
            dataKey="approvedCommissions"
            name="Approved commissions"
            fill="#D97706"
            radius={[6, 6, 0, 0]}
            isAnimationActive={!reduceMotion}
          />
          <Bar
            dataKey="paidPayouts"
            name="Paid payouts"
            fill="#16A34A"
            radius={[6, 6, 0, 0]}
            isAnimationActive={!reduceMotion}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
