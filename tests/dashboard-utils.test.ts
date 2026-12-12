import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_BUSINESS_TIMEZONE,
  filterPerformancePoints,
  formatIndianCurrency,
  getRelevantActivityWhere,
  getTimeBasedGreeting,
  resolveBusinessTimezone,
} from "@/features/dashboard/dashboard.utils";

test("Indian currency formatting preserves decimal precision and grouping", () => {
  assert.equal(formatIndianCurrency("32500.00"), "₹32,500.00");
  assert.equal(formatIndianCurrency("9999999.99"), "₹99,99,999.99");
  assert.equal(formatIndianCurrency("999.995"), "₹1,000.00");
  assert.equal(formatIndianCurrency(null), "—");
});

test("business greetings use the configured timezone", () => {
  assert.equal(
    getTimeBasedGreeting(new Date("2026-01-15T01:00:00.000Z"), "Asia/Kolkata"),
    "Good morning",
  );
  assert.equal(
    getTimeBasedGreeting(new Date("2026-01-15T12:00:00.000Z"), "Asia/Kolkata"),
    "Good evening",
  );
});

test("invalid timezone settings fall back to Asia/Kolkata", () => {
  assert.equal(resolveBusinessTimezone("Asia/Kolkata"), "Asia/Kolkata");
  assert.equal(resolveBusinessTimezone("Not/A_Timezone"), null);
  assert.equal(DEFAULT_BUSINESS_TIMEZONE, "Asia/Kolkata");
});

test("activity reads are scoped to one partner and sales-only actions", () => {
  const filter = getRelevantActivityWhere("partner-123");
  const allowedActions: readonly string[] = filter.action.in;

  assert.equal(filter.userId, "partner-123");
  assert.ok(allowedActions.includes("LEAD_CREATED"));
  assert.ok(!allowedActions.includes("AUTH_LOGIN_SUCCEEDED"));
  assert.ok(!allowedActions.includes("AUTH_LOGIN_FAILED"));
});

test("performance date ranges use inclusive business-date windows", () => {
  const points = [
    { date: "2026-04-01", leads: 1, interested: 0, closedDeals: 0 },
    { date: "2026-04-25", leads: 2, interested: 1, closedDeals: 0 },
    { date: "2026-04-30", leads: 3, interested: 1, closedDeals: 1 },
    { date: "2026-05-01", leads: 4, interested: 2, closedDeals: 1 },
  ];

  assert.deepEqual(
    filterPerformancePoints(points, "last_7_days", "2026-05-01").map(
      (point) => point.date,
    ),
    ["2026-04-25", "2026-04-30", "2026-05-01"],
  );
  assert.deepEqual(
    filterPerformancePoints(points, "this_month", "2026-05-01").map(
      (point) => point.date,
    ),
    ["2026-05-01"],
  );
});
