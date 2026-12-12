import type { Prisma } from "@prisma/client";
import type {
  PerformancePoint,
  PerformanceRange,
  SalesActivityAction,
} from "@/features/dashboard/dashboard.types";

export const DEFAULT_BUSINESS_TIMEZONE = "Asia/Kolkata";

export const RELEVANT_ACTIVITY_ACTIONS = [
  "LEAD_CREATED",
  "LEAD_CONTACTED",
  "FOLLOW_UP_SCHEDULED",
  "DEMO_SCHEDULED",
  "DEAL_CLOSED",
  "COMMISSION_APPROVED",
  "COMMISSION_PAID",
] as const satisfies readonly SalesActivityAction[];

export function getRelevantActivityWhere(userId: string) {
  return {
    userId,
    action: { in: [...RELEVANT_ACTIVITY_ACTIONS] },
  } satisfies Prisma.ActivityLogWhereInput;
}

export function resolveBusinessTimezone(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 64) return null;

  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return null;
  }
}

export function getTimeBasedGreeting(date: Date, timeZone: string): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-IN", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone,
    })
      .formatToParts(date)
      .find((part) => part.type === "hour")?.value ?? 0,
  );

  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
}

export function formatBusinessDate(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone,
  }).format(date);
}

export function formatActivityTimestamp(
  timestamp: string,
  timeZone: string,
): string {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(new Date(timestamp));
}

export function formatIndianCurrency(amount: string | null): string {
  if (amount === null) return "—";

  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(amount.trim());
  if (!match) return "—";

  const [, sign, wholePart, fractionalPart = ""] = match;
  let minorUnits = Number(fractionalPart.padEnd(2, "0").slice(0, 2));
  let wholeUnits = BigInt(wholePart);

  if ((fractionalPart[2] ?? "0") >= "5") minorUnits += 1;
  if (minorUnits === 100) {
    wholeUnits += BigInt(1);
    minorUnits = 0;
  }

  const formattedWhole = new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(wholeUnits);

  return `${sign ? "-" : ""}₹${formattedWhole}.${String(minorUnits).padStart(2, "0")}`;
}

function shiftDate(date: string, days: number): string {
  const shifted = new Date(`${date}T00:00:00.000Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

export function filterPerformancePoints(
  points: PerformancePoint[],
  range: PerformanceRange,
  asOfDate: string,
): PerformancePoint[] {
  if (range === "this_month") {
    return points.filter(
      (point) => point.date.slice(0, 7) === asOfDate.slice(0, 7),
    );
  }

  const days = range === "last_7_days" ? 7 : 30;
  const firstDate = shiftDate(asOfDate, -(days - 1));
  return points.filter(
    (point) => point.date >= firstDate && point.date <= asOfDate,
  );
}
