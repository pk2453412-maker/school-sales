import "server-only";
import { LeadActivityType, LeadStatus, Prisma } from "@prisma/client";
import { requireUser } from "@/lib/permissions";
import { db } from "@/lib/db";
import {
  DEFAULT_BUSINESS_TIMEZONE,
  formatBusinessDate,
  getTimeBasedGreeting,
  resolveBusinessTimezone,
} from "@/features/dashboard/dashboard.utils";
import type {
  DashboardAnnouncement,
  DashboardDataAvailability,
  DashboardModule,
  DashboardModuleStatus,
  DashboardTask,
  EarningsOverview,
  MonthlyTargetData,
  PartnerDashboardData,
  PartnerDashboardProfile,
  RecentActivityItem,
  SalesActivityAction,
  SalesActivityAnalytics,
  SalesPerformanceData,
  SalesPipelineData,
} from "@/features/dashboard/dashboard.types";
import {
  getDashboardFollowUpTasks,
  getFollowUpSummaryForPartner,
} from "@/features/follow-ups/services/follow-up.service";
import { getDateInTimeZone } from "@/features/follow-ups/date.utils";
import { computePartnerCommissionSummary } from "@/features/commissions/commission.calculator";
import { getActiveAnnouncementsForPartner } from "@/features/partners/partner.service";

const TIMEZONE_SETTING_KEY = "business.timezone";
const PERFORMANCE_DAYS = 30;

const activitySelect = {
  id: true,
  activityType: true,
  newStatus: true,
  createdAt: true,
  lead: { select: { schoolName: true } },
} satisfies Prisma.LeadActivitySelect;

type DashboardLeadActivity = Prisma.LeadActivityGetPayload<{
  select: typeof activitySelect;
}>;

const LEAD_ACTIVITY_COPY: Record<
  LeadActivityType,
  { action: SalesActivityAction; summary: string }
> = {
  LEAD_CREATED: { action: "LEAD_CREATED", summary: "Added a school lead" },
  DETAILS_UPDATED: {
    action: "LEAD_DETAILS_UPDATED",
    summary: "Updated school details",
  },
  STATUS_CHANGED: {
    action: "LEAD_STATUS_CHANGED",
    summary: "Updated a school lead status",
  },
  NOTE_ADDED: { action: "LEAD_NOTE_ADDED", summary: "Added a lead note" },
  OWNERSHIP_ASSIGNED: {
    action: "LEAD_OWNERSHIP_CHANGED",
    summary: "Lead ownership assigned",
  },
  OWNERSHIP_REASSIGNED: {
    action: "LEAD_OWNERSHIP_CHANGED",
    summary: "Lead ownership reassigned",
  },
  OWNERSHIP_RELEASED: {
    action: "LEAD_OWNERSHIP_CHANGED",
    summary: "Lead ownership released",
  },
  OWNERSHIP_EXTENDED: {
    action: "LEAD_OWNERSHIP_CHANGED",
    summary: "Lead reservation extended",
  },
  OWNERSHIP_EXPIRED_FLAGGED: {
    action: "OWNERSHIP_EXPIRED_FLAGGED",
    summary: "Lead reservation expired for review",
  },
  DUPLICATE_WARNING_OVERRIDDEN: {
    action: "LEAD_DETAILS_UPDATED",
    summary: "Reviewed a possible school match",
  },
  ARCHIVED: {
    action: "LEAD_DETAILS_UPDATED",
    summary: "Archived a school lead",
  },
  RESTORED: {
    action: "LEAD_DETAILS_UPDATED",
    summary: "Restored a school lead",
  },
  CALL_LOGGED: {
    action: "LEAD_CALL_LOGGED",
    summary: "Reported a school call",
  },
  COMMUNICATION_REPORTED: {
    action: "LEAD_COMMUNICATION_REPORTED",
    summary: "Reported a school communication",
  },
  FOLLOW_UP_SCHEDULED: {
    action: "FOLLOW_UP_SCHEDULED",
    summary: "Scheduled a follow-up",
  },
  FOLLOW_UP_RESCHEDULED: {
    action: "FOLLOW_UP_SCHEDULED",
    summary: "Rescheduled a follow-up",
  },
  FOLLOW_UP_COMPLETED: {
    action: "FOLLOW_UP_COMPLETED",
    summary: "Completed a follow-up",
  },
  FOLLOW_UP_CANCELLED: {
    action: "FOLLOW_UP_CANCELLED",
    summary: "Cancelled a follow-up",
  },
  DEMO_REQUESTED: {
    action: "LEAD_CALL_LOGGED",
    summary: "Reported a demo request",
  },
  DEMO_BOOKING_SCHEDULED: {
    action: "DEMO_SCHEDULED",
    summary: "Scheduled a product demonstration",
  },
  DEMO_BOOKING_RESCHEDULED: {
    action: "DEMO_SCHEDULED",
    summary: "Rescheduled a product demonstration",
  },
  DEMO_BOOKING_COMPLETED: {
    action: "DEMO_COMPLETED",
    summary: "Completed a product demonstration",
  },
  DEMO_BOOKING_CANCELLED: {
    action: "DEMO_CANCELLED",
    summary: "Cancelled a product demonstration",
  },
  QUOTATION_CREATED: {
    action: "QUOTATION_CREATED",
    summary: "Created a quotation",
  },
  QUOTATION_ISSUED: {
    action: "QUOTATION_ISSUED",
    summary: "Issued a quotation",
  },
  QUOTATION_SHARED: {
    action: "QUOTATION_SHARED",
    summary: "Created a secure quotation link",
  },
  QUOTATION_ACCEPTANCE_REPORTED: {
    action: "QUOTATION_ACCEPTANCE_REPORTED",
    summary: "Reported verbal quotation acceptance",
  },
  QUOTATION_CANCELLED: {
    action: "QUOTATION_CANCELLED",
    summary: "Cancelled a quotation",
  },
  REFERRAL_ENQUIRY: {
    action: "REFERRAL_ENQUIRY",
    summary: "Received a school referral enquiry",
  },
  CLIENT_REGISTRATION_SUBMITTED: {
    action: "CLIENT_REGISTRATION_SUBMITTED",
    summary: "School submitted its registration",
  },
  CLIENT_CONVERTED: {
    action: "CLIENT_CONVERTED",
    summary: "Verified school client conversion",
  },
  PAYMENT_REPORTED: {
    action: "PAYMENT_REPORTED",
    summary: "School payment reported for verification",
  },
  PAYMENT_VERIFIED: {
    action: "PAYMENT_VERIFIED",
    summary: "School payment verified",
  },
  PAYMENT_REVERSED: {
    action: "PAYMENT_REVERSED",
    summary: "Verified school payment reversed",
  },
  COMMISSION_GENERATED: {
    action: "COMMISSION_GENERATED",
    summary: "Commission generated from verified payment",
  },
  COMMISSION_APPROVED: {
    action: "COMMISSION_APPROVED",
    summary: "Commission status updated",
  },
  COMMISSION_ADJUSTED: {
    action: "COMMISSION_ADJUSTED",
    summary: "Commission adjustment recorded",
  },
  CONTACT_PERMISSION_RESTORED: {
    action: "LEAD_DETAILS_UPDATED",
    summary: "Recorded renewed contact permission",
  },
};

function logDashboardQueryFailure(section: string, error: unknown): void {
  const errorType = error instanceof Error ? error.name : "UnknownError";
  console.error(`Partner dashboard ${section} query failed (${errorType}).`);
}

function getLocalDate(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function shiftDate(date: string, days: number): string {
  const shifted = new Date(`${date}T00:00:00.000Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

function startOfBusinessDate(date: string, timeZone: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  const target = Date.UTC(year, month - 1, day);
  let guess = target;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(guess));
    const part = (type: string) =>
      Number(parts.find((item) => item.type === type)?.value ?? 0);
    const localAsUtc = Date.UTC(
      part("year"),
      part("month") - 1,
      part("day"),
      part("hour"),
      part("minute"),
      part("second"),
    );
    const next = target - (localAsUtc - guess);
    if (next === guess) break;
    guess = next;
  }
  return new Date(guess);
}

function getPipelineCounts(
  groups: { status: LeadStatus; _count: { _all: number } }[],
) {
  const counts: Record<LeadStatus, number> = {
    NEW: 0,
    CONTACTED: 0,
    INTERESTED: 0,
    DEMO_SCHEDULED: 0,
    NEGOTIATION: 0,
    CLOSED_WON: 0,
    CLOSED_LOST: 0,
  };
  for (const group of groups) counts[group.status] = group._count._all;
  return counts;
}

function moduleForCount(count: number): DashboardModule<number> {
  return count > 0
    ? { status: "available", data: count }
    : { status: "empty", data: 0 };
}

function mapRecentActivity(
  records: DashboardLeadActivity[],
): DashboardModule<RecentActivityItem[]> {
  const items = records.map((activity) => {
    let copy = LEAD_ACTIVITY_COPY[activity.activityType];
    if (activity.activityType === "STATUS_CHANGED") {
      const stageCopy: Partial<Record<LeadStatus, string>> = {
        INTERESTED: "Marked a school as interested",
        DEMO_SCHEDULED: "Recorded a partner-planned demo",
        CLOSED_LOST: "Marked a school not interested",
      };
      if (activity.newStatus && stageCopy[activity.newStatus]) {
        copy = {
          ...copy,
          summary: stageCopy[activity.newStatus] ?? copy.summary,
        };
      }
    }

    return {
      id: activity.id,
      action: copy.action,
      summary: copy.summary,
      entityLabel: activity.lead.schoolName,
      createdAt: activity.createdAt.toISOString(),
    };
  });
  return items.length
    ? { status: "available", data: items }
    : { status: "empty", data: [] };
}

function toPipelineModule(
  counts: Record<LeadStatus, number>,
): DashboardModule<SalesPipelineData> {
  const stages = [
    { key: "new", label: "New", count: counts.NEW },
    { key: "contacted", label: "Contacted", count: counts.CONTACTED },
    { key: "interested", label: "Interested", count: counts.INTERESTED },
    {
      key: "demo_scheduled",
      label: "Demo scheduled",
      count: counts.DEMO_SCHEDULED,
    },
    { key: "negotiation", label: "Negotiation", count: counts.NEGOTIATION },
    { key: "closed_won", label: "Converted", count: counts.CLOSED_WON },
    { key: "closed_lost", label: "Not interested", count: counts.CLOSED_LOST },
  ] satisfies SalesPipelineData["stages"];
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  return total
    ? { status: "available", data: { total, stages } }
    : { status: "empty", data: { total: 0, stages } };
}

async function getPerformanceData(
  partnerId: string,
  timeZone: string,
  asOfDate: string,
): Promise<DashboardModule<SalesPerformanceData>> {
  const firstDate = shiftDate(asOfDate, -(PERFORMANCE_DAYS - 1));
  const start = startOfBusinessDate(firstDate, timeZone);
  const [leadCounts, interestedCounts, clientCounts] = await Promise.all([
    db.$queryRaw<{ date: string; count: number }[]>`
      SELECT to_char(
        DATE(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}),
        'YYYY-MM-DD'
      ) AS date, COUNT(*)::int AS count
      FROM "SchoolLead"
      WHERE "assignedPartnerId" = ${partnerId}
        AND "archivedAt" IS NULL
        AND "createdAt" >= ${start}
      GROUP BY 1
    `,
    db.$queryRaw<{ date: string; count: number }[]>`
      SELECT to_char(
        DATE((activity."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}),
        'YYYY-MM-DD'
      ) AS date, COUNT(DISTINCT activity."leadId")::int AS count
      FROM "LeadActivity" AS activity
      INNER JOIN "SchoolLead" AS lead ON lead."id" = activity."leadId"
      WHERE lead."assignedPartnerId" = ${partnerId}
        AND lead."archivedAt" IS NULL
        AND activity."newStatus" = 'INTERESTED'::"LeadStatus"
        AND activity."createdAt" >= ${start}
      GROUP BY 1
    `,
    db.$queryRaw<{ date: string; count: number }[]>`
      SELECT to_char(
        DATE(("convertedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}),
        'YYYY-MM-DD'
      ) AS date, COUNT(*)::int AS count
      FROM "SchoolClient"
      WHERE "salesPartnerId" = ${partnerId}
        AND "convertedAt" >= ${start}
      GROUP BY 1
    `,
  ]);
  const leadsByDate = new Map(leadCounts.map((row) => [row.date, row.count]));
  const interestedByDate = new Map(
    interestedCounts.map((row) => [row.date, row.count]),
  );
  const clientsByDate = new Map(
    clientCounts.map((row) => [row.date, row.count]),
  );
  const points = Array.from({ length: PERFORMANCE_DAYS }, (_, index) => {
    const date = shiftDate(firstDate, index);
    return {
      date,
      leads: leadsByDate.get(date) ?? 0,
      interested: interestedByDate.get(date) ?? 0,
      closedDeals: clientsByDate.get(date) ?? 0,
    };
  });
  const hasActivity = points.some(
    (point) =>
      point.leads > 0 || point.interested > 0 || (point.closedDeals ?? 0) > 0,
  );
  const data = { asOfDate, points };
  return hasActivity
    ? { status: "available", data }
    : { status: "empty", data };
}

async function getSalesActivityData(
  partnerId: string,
  timeZone: string,
  now: Date,
): Promise<SalesActivityAnalytics> {
  const today = getDateInTimeZone(now, timeZone);
  const todayStart = startOfBusinessDate(today, timeZone);
  const tomorrowStart = startOfBusinessDate(shiftDate(today, 1), timeZone);
  const weekStart = startOfBusinessDate(shiftDate(today, -6), timeZone);
  const successfulOutcomes = [
    "CONNECTED",
    "INTERESTED",
    "NOT_INTERESTED",
    "CALL_BACK_LATER",
    "DEMO_REQUESTED",
  ] as const;
  const [
    callsLoggedToday,
    callsLoggedThisWeek,
    successfulConversationsToday,
    interestedCallsToday,
    contactedSchools,
    upcomingDemos,
    followUps,
  ] = await Promise.all([
    db.callLog.count({
      where: {
        partnerId,
        occurredAt: { gte: todayStart, lt: tomorrowStart },
      },
    }),
    db.callLog.count({
      where: { partnerId, occurredAt: { gte: weekStart, lte: now } },
    }),
    db.callLog.count({
      where: {
        partnerId,
        occurredAt: { gte: todayStart, lt: tomorrowStart },
        callOutcome: { in: [...successfulOutcomes] },
      },
    }),
    db.callLog.count({
      where: {
        partnerId,
        occurredAt: { gte: todayStart, lt: tomorrowStart },
        callOutcome: { in: ["INTERESTED", "DEMO_REQUESTED"] },
      },
    }),
    db.$queryRaw<{ count: number }[]>`
      SELECT COUNT(DISTINCT "leadId")::int AS count
      FROM "CallLog"
      WHERE "partnerId" = ${partnerId}
        AND "occurredAt" >= ${todayStart}
        AND "occurredAt" < ${tomorrowStart}
        AND "callOutcome" IN (
          'CONNECTED'::"CallOutcome",
          'INTERESTED'::"CallOutcome",
          'NOT_INTERESTED'::"CallOutcome",
          'CALL_BACK_LATER'::"CallOutcome",
          'DEMO_REQUESTED'::"CallOutcome"
        )
    `,
    db.demoBooking.count({
      where: { partnerId, status: "SCHEDULED", scheduledAt: { gte: now } },
    }),
    getFollowUpSummaryForPartner(partnerId, timeZone, now),
  ]);
  return {
    todaysFollowUps: followUps.dueToday,
    callsLoggedToday,
    callsLoggedThisWeek,
    schoolsContactedToday: contactedSchools[0]?.count ?? 0,
    successfulConversationsToday,
    interestedCallsToday,
    completedFollowUpsToday: followUps.completedToday,
    overdueFollowUps: followUps.overdue,
    upcomingFollowUps: followUps.upcoming,
    upcomingDemos,
  };
}

async function getPartnerEarningsOverview(
  partnerId: string,
): Promise<DashboardModule<EarningsOverview>> {
  const transactions = await db.commissionTransaction.findMany({
    where: { partnerId },
    select: {
      id: true,
      commissionAmount: true,
      status: true,
      adjustments: { select: { adjustmentAmount: true } },
      payoutAllocations: {
        select: {
          allocatedAmount: true,
          payoutRequest: { select: { status: true } },
        },
      },
    },
  });

  if (!transactions.length) {
    return {
      status: "empty",
      data: {
        currency: "INR",
        totalEarned: "0.00",
        approvedUnpaid: "0.00",
        paid: "0.00",
        awaitingApproval: "0.00",
      },
    };
  }

  const summary = computePartnerCommissionSummary(
    transactions.map((t) => ({
      id: t.id,
      commissionAmount: t.commissionAmount,
      status: t.status,
      adjustments: t.adjustments,
      allocations: t.payoutAllocations,
    })),
  );

  return {
    status: "available",
    data: {
      currency: "INR",
      totalEarned: summary.totalNetEarned.toFixed(2),
      approvedUnpaid: summary.approvedUnpaid.toFixed(2),
      paid: summary.totalPaid.toFixed(2),
      awaitingApproval: summary.pendingApproval.toFixed(2),
    },
  };
}

async function getPartnerMonthlyTarget(
  partnerId: string,
  now: Date,
): Promise<DashboardModule<MonthlyTargetData>> {
  const targetRecord = await db.partnerTarget.findFirst({
    where: {
      partnerId,
      targetType: "CLIENT_CONVERSIONS",
      periodStart: { lte: now },
      periodEnd: { gte: now },
    },
    orderBy: { periodEnd: "desc" },
    select: { targetValue: true, periodStart: true, periodEnd: true },
  });
  if (!targetRecord) {
    return {
      status: "empty",
      data: {
        target: 0,
        converted: 0,
        remaining: 0,
        progressPercent: 0,
        remainingDays: 0,
      },
    };
  }

  const converted = await db.schoolClient.count({
    where: {
      salesPartnerId: partnerId,
      convertedAt: {
        gte: targetRecord.periodStart,
        lte: targetRecord.periodEnd,
      },
    },
  });

  const target = Math.max(1, Number(targetRecord.targetValue.toString()));
  const remaining = Math.max(0, target - converted);
  const progressPercent = Math.min(100, Math.round((converted / target) * 100));
  const remainingDays = Math.max(
    0,
    Math.ceil((targetRecord.periodEnd.getTime() - now.getTime()) / 86400_000),
  );

  return {
    status: "available",
    data: { target, converted, remaining, progressPercent, remainingDays },
  };
}

export async function getPartnerDashboardData(): Promise<PartnerDashboardData> {
  const user = await requireUser("SALES_PARTNER");
  const partnerId = user.salesPartner?.id;
  if (!partnerId) throw new Error("Sales partner profile is missing.");

  const timezoneResult = await Promise.allSettled([
    db.systemSetting.findUnique({
      where: { key: TIMEZONE_SETTING_KEY },
      select: { value: true },
    }),
  ]).then(([result]) => result);
  if (timezoneResult.status === "rejected") {
    logDashboardQueryFailure("business timezone", timezoneResult.reason);
  }
  const configuredTimezone =
    timezoneResult.status === "fulfilled"
      ? resolveBusinessTimezone(timezoneResult.value?.value)
      : null;
  const businessTimezone = configuredTimezone ?? DEFAULT_BUSINESS_TIMEZONE;
  const timezoneStatus: DashboardModuleStatus =
    timezoneResult.status === "rejected"
      ? "temporary_failure"
      : configuredTimezone
        ? "available"
        : "empty";

  const now = new Date();
  const asOfDate = getLocalDate(now, businessTimezone);
  const fullName = user.fullName.trim();

  const [
    activityResult,
    groupsResult,
    performanceResult,
    tasksResult,
    salesActivityResult,
    earningsResult,
    clientsCountResult,
    targetResult,
    announcementsResult,
  ] = await Promise.allSettled([
    db.leadActivity.findMany({
      where: {
        lead: { assignedPartnerId: partnerId, archivedAt: null },
      },
      select: activitySelect,
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    db.schoolLead.groupBy({
      by: ["status"],
      where: { assignedPartnerId: partnerId, archivedAt: null },
      _count: { _all: true },
    }),
    getPerformanceData(partnerId, businessTimezone, asOfDate),
    getDashboardFollowUpTasks(partnerId, businessTimezone, now),
    getSalesActivityData(partnerId, businessTimezone, now),
    getPartnerEarningsOverview(partnerId),
    db.schoolClient.count({ where: { salesPartnerId: partnerId } }),
    getPartnerMonthlyTarget(partnerId, now),
    getActiveAnnouncementsForPartner(partnerId),
  ]);

  let totalLeads: DashboardModule<number>;
  let interestedSchools: DashboardModule<number>;
  let pipeline: DashboardModule<SalesPipelineData>;
  let totalLeadsNum = 0;
  if (groupsResult.status === "rejected") {
    logDashboardQueryFailure("lead statistics", groupsResult.reason);
    totalLeads = {
      status: "temporary_failure",
      message: "Lead statistics are temporarily unavailable.",
    };
    interestedSchools = {
      status: "temporary_failure",
      message: "Interested school counts are temporarily unavailable.",
    };
    pipeline = {
      status: "temporary_failure",
      message: "Your sales pipeline is temporarily unavailable.",
    };
  } else {
    const counts = getPipelineCounts(groupsResult.value);
    totalLeadsNum = Object.values(counts).reduce(
      (sum, count) => sum + count,
      0,
    );
    totalLeads = moduleForCount(totalLeadsNum);
    interestedSchools = moduleForCount(counts.INTERESTED);
    pipeline = toPipelineModule(counts);
  }

  const partner: DashboardModule<PartnerDashboardProfile> = {
    status: "available",
    data: {
      fullName,
      firstName: fullName.split(/\s+/)[0] || fullName,
      partnerCode: user.salesPartner?.partnerCode ?? null,
      accountStatus: user.status,
      businessTimezone,
      greeting: getTimeBasedGreeting(now, businessTimezone),
      dateLabel: formatBusinessDate(now, businessTimezone),
      onboardingCompletedAt:
        user.salesPartner?.onboardingCompletedAt?.toISOString() ?? null,
      onboardingDismissedAt:
        user.salesPartner?.onboardingDismissedAt?.toISOString() ?? null,
      termsAcceptedAt:
        user.salesPartner?.termsAcceptedAt?.toISOString() ?? null,
      hasLeads: totalLeadsNum > 0,
      hasProfileLocation: Boolean(
        user.salesPartner?.city || user.salesPartner?.state,
      ),
    },
  };

  const recentActivity: DashboardModule<RecentActivityItem[]> =
    activityResult.status === "rejected"
      ? (logDashboardQueryFailure(
          "recent lead activity",
          activityResult.reason,
        ),
        {
          status: "temporary_failure",
          message: "Recent lead activity is temporarily unavailable.",
        })
      : mapRecentActivity(activityResult.value);

  const performance: DashboardModule<SalesPerformanceData> =
    performanceResult.status === "rejected"
      ? (logDashboardQueryFailure(
          "sales performance",
          performanceResult.reason,
        ),
        {
          status: "temporary_failure",
          message: "Sales trends are temporarily unavailable.",
        })
      : performanceResult.value;

  let todaysFollowUps: DashboardModule<number>;
  let salesActivity: DashboardModule<SalesActivityAnalytics>;
  if (salesActivityResult.status === "rejected") {
    logDashboardQueryFailure("sales activity", salesActivityResult.reason);
    todaysFollowUps = {
      status: "temporary_failure",
      message: "Follow-up and call statistics are temporarily unavailable.",
    };
    salesActivity = {
      status: "temporary_failure",
      message: "Sales activity is temporarily unavailable.",
    };
  } else {
    const data = salesActivityResult.value;
    todaysFollowUps = moduleForCount(data.todaysFollowUps);
    salesActivity = { status: "available", data };
  }

  const closedDeals: DashboardModule<number> =
    clientsCountResult.status === "rejected"
      ? {
          status: "temporary_failure",
          message: "Client conversion count is temporarily unavailable.",
        }
      : moduleForCount(clientsCountResult.value);

  const earnings: DashboardModule<EarningsOverview> =
    earningsResult.status === "rejected"
      ? (logDashboardQueryFailure("earnings", earningsResult.reason),
        {
          status: "temporary_failure",
          message: "Earnings summary is temporarily unavailable.",
        })
      : earningsResult.value;

  const tasks: DashboardModule<DashboardTask[]> =
    tasksResult.status === "rejected"
      ? (logDashboardQueryFailure("follow-up tasks", tasksResult.reason),
        {
          status: "temporary_failure",
          message: "Your follow-up tasks are temporarily unavailable.",
        })
      : tasksResult.value.length
        ? { status: "available", data: tasksResult.value }
        : { status: "empty", data: [] };

  const targets: DashboardModule<MonthlyTargetData> =
    targetResult.status === "rejected"
      ? {
          status: "temporary_failure",
          message: "Monthly target is temporarily unavailable.",
        }
      : targetResult.value;

  const announcements: DashboardModule<DashboardAnnouncement[]> =
    announcementsResult.status === "rejected"
      ? {
          status: "temporary_failure",
          message: "Announcements are temporarily unavailable.",
        }
      : announcementsResult.value.length
        ? {
            status: "available",
            data: announcementsResult.value.map((a) => ({
              id: a.id,
              title: a.title,
              message: a.content,
              priority: a.priority,
              publishedAt: a.publishedAt.toISOString(),
            })),
          }
        : { status: "empty", data: [] };

  const statistics = {
    totalLeads,
    interestedSchools,
    todaysFollowUps,
    closedDeals,
  };

  const dataAvailability: DashboardDataAvailability = {
    partner: partner.status,
    businessTimezone: timezoneStatus,
    earnings: earnings.status,
    statistics: {
      totalLeads: statistics.totalLeads.status,
      interestedSchools: statistics.interestedSchools.status,
      todaysFollowUps: statistics.todaysFollowUps.status,
      closedDeals: statistics.closedDeals.status,
    },
    tasks: tasks.status,
    performance: performance.status,
    pipeline: pipeline.status,
    salesActivity: salesActivity.status,
    targets: targets.status,
    recentActivity: recentActivity.status,
    announcements: announcements.status,
  };

  return {
    partner,
    earnings,
    statistics,
    tasks,
    salesActivity,
    performance,
    pipeline,
    targets,
    recentActivity,
    announcements,
    dataAvailability,
  };
}
