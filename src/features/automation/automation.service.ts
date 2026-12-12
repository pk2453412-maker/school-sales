import { Prisma } from "@prisma/client";
import { hostname } from "node:os";
import { db } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import { logEvent } from "@/lib/logger";
import {
  DEFAULT_BUSINESS_TIMEZONE,
  resolveBusinessTimezone,
} from "@/features/dashboard/dashboard.utils";
import {
  getBusinessDayRange,
  getDateInTimeZone,
} from "@/features/follow-ups/date.utils";
import { reconcileCommissions } from "@/features/commissions/commission.service";
import {
  deliverExternalChannelsForNotification,
  dispatchNotification,
  notifyActiveAdmins,
} from "@/features/notifications/notification.service";
import {
  AUTOMATION_CONFIG_KEY,
  automationConfigSchema,
  DEFAULT_AUTOMATION_CONFIG,
  WORKER_HEARTBEAT_KEY,
  type AutomationConfig,
} from "./automation.config";

export async function getAutomationConfig(): Promise<AutomationConfig> {
  const setting = await db.systemSetting.findUnique({
    where: { key: AUTOMATION_CONFIG_KEY },
    select: { value: true },
  });
  if (!setting) return DEFAULT_AUTOMATION_CONFIG;
  const parsed = automationConfigSchema.safeParse(setting.value);
  return parsed.success ? parsed.data : DEFAULT_AUTOMATION_CONFIG;
}

export async function saveAutomationConfig(
  input: unknown,
  adminId: string,
): Promise<
  | { kind: "success"; config: AutomationConfig }
  | { kind: "invalid"; error: string }
> {
  const parsed = automationConfigSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "invalid",
      error: parsed.error.issues[0]?.message ?? "Invalid automation settings.",
    };
  }
  await db.$transaction(async (tx) => {
    await tx.systemSetting.upsert({
      where: { key: AUTOMATION_CONFIG_KEY },
      create: { key: AUTOMATION_CONFIG_KEY, value: parsed.data },
      update: { value: parsed.data },
    });
    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: "AUTOMATION_CONFIG_UPDATED",
        entityType: "SystemSetting",
        entityId: AUTOMATION_CONFIG_KEY,
        metadata: parsed.data,
      },
    });
  });
  return { kind: "success", config: parsed.data };
}

async function getBusinessTimezone(): Promise<string> {
  const setting = await db.systemSetting.findUnique({
    where: { key: "business.timezone" },
    select: { value: true },
  });
  return resolveBusinessTimezone(setting?.value) ?? DEFAULT_BUSINESS_TIMEZONE;
}

function getTimeZoneHourAndWeekday(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const weekdayShort = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return { hour, weekday: weekdayMap[weekdayShort] ?? 1 };
}

export async function recordWorkerHeartbeat(workerId: string) {
  const payload = {
    workerId,
    hostname: hostname(),
    pid: process.pid,
    lastSeenAt: new Date().toISOString(),
  };
  await db.systemSetting.upsert({
    where: { key: WORKER_HEARTBEAT_KEY },
    create: { key: WORKER_HEARTBEAT_KEY, value: payload },
    update: { value: payload },
  });
}

export async function runFollowUpAutomation(config: AutomationConfig) {
  if (!config.followUpRemindersEnabled) return { skipped: "disabled" };
  const now = new Date();
  const leadWindowEnd = new Date(
    now.getTime() + config.followUpLeadMinutes * 60_000,
  );
  let dueNotified = 0;
  let overdueNotified = 0;

  // Due soon or at scheduled time (only PENDING, non-opted-out leads, active partner)
  const dueFollowUps = await db.followUp.findMany({
    where: {
      status: "PENDING",
      reminderSentAt: null,
      scheduledAt: {
        gte: new Date(now.getTime() - 15 * 60_000),
        lte: leadWindowEnd,
      },
      lead: { archivedAt: null, contactOptOutAt: null },
      partner: { user: { status: "ACTIVE" } },
    },
    select: {
      id: true,
      title: true,
      scheduledAt: true,
      lead: { select: { schoolName: true } },
      partner: { select: { userId: true } },
    },
    take: 100,
  });

  for (const fu of dueFollowUps) {
    const claimed = await db.followUp.updateMany({
      where: { id: fu.id, status: "PENDING", reminderSentAt: null },
      data: { reminderSentAt: now },
    });
    if (claimed.count !== 1) continue;
    await dispatchNotification({
      recipientUserId: fu.partner.userId,
      notificationType: "FOLLOW_UP_DUE",
      title: "Follow-up due soon",
      message: `${fu.title} for ${fu.lead.schoolName} is scheduled shortly.`,
      entityType: "FollowUp",
      entityId: fu.id,
      actionUrl: "/partner/leads/follow-ups",
      priority: "HIGH",
      dedupeKey: `followup-due:${fu.id}:${fu.scheduledAt.toISOString()}`,
      lockScreenSafeSummary: "You have a scheduled school follow-up.",
    });
    dueNotified += 1;
  }

  // Overdue reminders (once per follow-up per day)
  if (config.followUpOverdueEnabled) {
    const timeZone = await getBusinessTimezone();
    const todayKey = getDateInTimeZone(now, timeZone);
    const overdueList = await db.followUp.findMany({
      where: {
        status: "PENDING",
        scheduledAt: { lt: new Date(now.getTime() - 30 * 60_000) },
        lead: { archivedAt: null },
        partner: { user: { status: "ACTIVE" } },
      },
      select: {
        id: true,
        title: true,
        lead: { select: { schoolName: true } },
        partner: { select: { userId: true } },
      },
      take: 100,
    });
    for (const fu of overdueList) {
      const res = await dispatchNotification({
        recipientUserId: fu.partner.userId,
        notificationType: "FOLLOW_UP_OVERDUE",
        title: "Overdue follow-up reminder",
        message: `"${fu.title}" for ${fu.lead.schoolName} is overdue. Update or reschedule when completed.`,
        entityType: "FollowUp",
        entityId: fu.id,
        actionUrl: "/partner/leads/follow-ups?filter=OVERDUE",
        priority: "HIGH",
        dedupeKey: `followup-overdue:${fu.id}:${todayKey}`,
        lockScreenSafeSummary: "You have an overdue follow-up task.",
      });
      if (res.kind === "created") overdueNotified += 1;
    }
  }

  return { dueNotified, overdueNotified };
}

export async function runDemoReminderAutomation(config: AutomationConfig) {
  if (!config.demoRemindersEnabled) return { skipped: "disabled" };
  const now = new Date();
  let reminded24h = 0;
  let reminded1h = 0;

  // 24h window: between 23h and 24.5h ahead
  if (config.demoReminderHoursBefore.includes(24)) {
    const from24 = new Date(now.getTime() + 23 * 3600_000);
    const to24 = new Date(now.getTime() + 24.5 * 3600_000);
    const demos24 = await db.demoBooking.findMany({
      where: {
        status: "SCHEDULED",
        reminder24hSentAt: null,
        scheduledAt: { gte: from24, lte: to24 },
        lead: { archivedAt: null },
        partner: { user: { status: "ACTIVE" } },
      },
      select: {
        id: true,
        bookingCode: true,
        scheduledAt: true,
        lead: { select: { schoolName: true } },
        partner: { select: { userId: true } },
      },
      take: 100,
    });
    for (const demo of demos24) {
      const claimed = await db.demoBooking.updateMany({
        where: { id: demo.id, status: "SCHEDULED", reminder24hSentAt: null },
        data: { reminder24hSentAt: now },
      });
      if (claimed.count !== 1) continue;
      await dispatchNotification({
        recipientUserId: demo.partner.userId,
        notificationType: "DEMO_REMINDER",
        title: "Demo tomorrow (24h reminder)",
        message: `Demo ${demo.bookingCode} with ${demo.lead.schoolName} is scheduled in about 24 hours.`,
        entityType: "DemoBooking",
        entityId: demo.id,
        actionUrl: "/partner/leads/demos",
        priority: "HIGH",
        dedupeKey: `demo-24h:${demo.id}:${demo.scheduledAt.toISOString()}`,
        lockScreenSafeSummary: "Upcoming product demo tomorrow.",
      });
      reminded24h += 1;
    }
  }

  // 1h window: between 15m and 75m ahead
  if (config.demoReminderHoursBefore.includes(1)) {
    const from1 = new Date(now.getTime() + 15 * 60_000);
    const to1 = new Date(now.getTime() + 75 * 60_000);
    const demos1 = await db.demoBooking.findMany({
      where: {
        status: "SCHEDULED",
        reminder1hSentAt: null,
        scheduledAt: { gte: from1, lte: to1 },
        lead: { archivedAt: null },
        partner: { user: { status: "ACTIVE" } },
      },
      select: {
        id: true,
        bookingCode: true,
        scheduledAt: true,
        lead: { select: { schoolName: true } },
        partner: { select: { userId: true } },
      },
      take: 100,
    });
    for (const demo of demos1) {
      const claimed = await db.demoBooking.updateMany({
        where: { id: demo.id, status: "SCHEDULED", reminder1hSentAt: null },
        data: { reminder1hSentAt: now },
      });
      if (claimed.count !== 1) continue;
      await dispatchNotification({
        recipientUserId: demo.partner.userId,
        notificationType: "DEMO_REMINDER",
        title: "Demo starting in 1 hour",
        message: `Demo ${demo.bookingCode} with ${demo.lead.schoolName} starts in about 1 hour.`,
        entityType: "DemoBooking",
        entityId: demo.id,
        actionUrl: "/partner/leads/demos",
        priority: "URGENT",
        dedupeKey: `demo-1h:${demo.id}:${demo.scheduledAt.toISOString()}`,
        lockScreenSafeSummary: "Your school demo starts in about 1 hour.",
      });
      reminded1h += 1;
    }
  }

  return { reminded24h, reminded1h };
}

export async function runLeadOwnershipAutomation(config: AutomationConfig) {
  if (!config.leadOwnershipExpiryEnabled) return { skipped: "disabled" };
  const now = new Date();
  const warnUntil = new Date(
    now.getTime() + config.leadExpiryWarningDays * 24 * 3600_000,
  );
  let expiringWarnings = 0;
  let expiredFlagged = 0;

  // 1. Expiring soon warning (exclude CLOSED_WON / CLOSED_LOST / converted clients)
  const expiringLeads = await db.schoolLead.findMany({
    where: {
      archivedAt: null,
      assignedPartnerId: { not: null },
      status: { notIn: ["CLOSED_WON", "CLOSED_LOST"] },
      client: null,
      ownershipExpiresAt: { gt: now, lte: warnUntil },
      assignedPartner: { user: { status: "ACTIVE" } },
    },
    select: {
      id: true,
      leadCode: true,
      schoolName: true,
      ownershipExpiresAt: true,
      assignedPartner: { select: { userId: true } },
    },
    take: 100,
  });

  for (const lead of expiringLeads) {
    if (!lead.assignedPartner?.userId || !lead.ownershipExpiresAt) continue;
    const res = await dispatchNotification({
      recipientUserId: lead.assignedPartner.userId,
      notificationType: "LEAD_OWNERSHIP_EXPIRING",
      title: "Lead reservation expiring soon",
      message: `Your reservation on ${lead.schoolName} (${lead.leadCode}) expires on ${lead.ownershipExpiresAt.toISOString().slice(0, 10)}.`,
      entityType: "SchoolLead",
      entityId: lead.id,
      actionUrl: `/partner/leads/${lead.id}`,
      priority: "HIGH",
      dedupeKey: `lead-expiring:${lead.id}:${lead.ownershipExpiresAt.toISOString().slice(0, 10)}`,
    });
    if (res.kind === "created") expiringWarnings += 1;
  }

  // 2. Expired reservations -> flag for admin review (NEVER release verified clients or silently reassign)
  const expiredLeads = await db.schoolLead.findMany({
    where: {
      archivedAt: null,
      assignedPartnerId: { not: null },
      status: { notIn: ["CLOSED_WON", "CLOSED_LOST"] },
      client: null,
      ownershipExpiresAt: { lte: now },
      ownershipReviewFlaggedAt: null,
    },
    select: {
      id: true,
      leadCode: true,
      schoolName: true,
      ownershipExpiresAt: true,
      assignedPartner: {
        select: { userId: true, user: { select: { fullName: true } } },
      },
    },
    take: 100,
  });

  for (const lead of expiredLeads) {
    const adminActor = await db.user.findFirst({
      where: { role: "ADMIN", status: "ACTIVE" },
      select: { id: true },
    });
    if (!adminActor) break;

    const claimed = await db.schoolLead.updateMany({
      where: { id: lead.id, ownershipReviewFlaggedAt: null },
      data: { ownershipReviewFlaggedAt: now },
    });
    if (claimed.count !== 1) continue;

    await db.leadActivity.create({
      data: {
        leadId: lead.id,
        performedById: adminActor.id,
        activityType: "OWNERSHIP_EXPIRED_FLAGGED",
        description:
          "Lead reservation expired and was flagged for administrator review. Ownership history preserved.",
        createdAt: now,
      },
    });

    if (lead.assignedPartner?.userId) {
      await dispatchNotification({
        recipientUserId: lead.assignedPartner.userId,
        notificationType: "LEAD_OWNERSHIP_EXPIRING",
        title: "Lead reservation expired",
        message: `Reservation for ${lead.schoolName} (${lead.leadCode}) has expired and is queued for administrator review.`,
        entityType: "SchoolLead",
        entityId: lead.id,
        actionUrl: `/partner/leads/${lead.id}`,
        priority: "NORMAL",
        dedupeKey: `lead-expired-partner:${lead.id}:${lead.ownershipExpiresAt?.toISOString().slice(0, 10)}`,
      });
    }

    await notifyActiveAdmins({
      notificationType: "ADMIN_LEAD_OWNERSHIP_EXPIRED",
      title: "Expired lead reservation for review",
      message: `${lead.schoolName} (${lead.leadCode}) assigned to ${lead.assignedPartner?.user.fullName ?? "Partner"} expired and needs ownership review.`,
      entityType: "SchoolLead",
      entityId: lead.id,
      actionUrl: `/admin/leads/${lead.id}`,
      priority: "NORMAL",
      dedupeKey: `lead-expired-admin:${lead.id}:${lead.ownershipExpiresAt?.toISOString().slice(0, 10)}`,
    });
    expiredFlagged += 1;
  }

  return { expiringWarnings, expiredFlagged };
}

export async function runSubscriptionExpiryAutomation(
  config: AutomationConfig,
) {
  if (!config.subscriptionRemindersEnabled) return { skipped: "disabled" };
  const now = new Date();
  let notificationsCreated = 0;
  const thresholds = [...config.subscriptionReminderDays].sort((a, b) => a - b);

  const activeSubs = await db.schoolSubscription.findMany({
    where: {
      status: "ACTIVE",
      endDate: {
        not: null,
        gt: now,
        lte: new Date(now.getTime() + 31 * 24 * 3600_000),
      },
    },
    select: {
      id: true,
      endDate: true,
      lastRenewalReminderDays: true,
      planNameSnapshot: true,
      client: {
        select: {
          id: true,
          clientCode: true,
          schoolName: true,
          salesPartner: { select: { userId: true } },
        },
      },
    },
    take: 200,
  });

  for (const sub of activeSubs) {
    if (!sub.endDate) continue;
    const daysLeft = Math.ceil(
      (sub.endDate.getTime() - now.getTime()) / (24 * 3600_000),
    );
    const matchingThreshold = thresholds.find((t) => daysLeft <= t);
    if (!matchingThreshold) continue;
    if (
      sub.lastRenewalReminderDays !== null &&
      sub.lastRenewalReminderDays <= matchingThreshold
    ) {
      continue;
    }

    await db.schoolSubscription.update({
      where: { id: sub.id },
      data: { lastRenewalReminderDays: matchingThreshold },
    });

    await db.clientActivity.create({
      data: {
        clientId: sub.client.id,
        activityType: "SUBSCRIPTION_RENEWAL_REMINDER",
        description: `Subscription renewal reminder triggered (${daysLeft} day(s) remaining).`,
        metadata: {
          thresholdDays: matchingThreshold,
          endDate: sub.endDate.toISOString(),
        },
      },
    });

    await dispatchNotification({
      recipientUserId: sub.client.salesPartner.userId,
      notificationType: "SUBSCRIPTION_EXPIRING",
      title: `Subscription renewing in ${daysLeft} day(s)`,
      message: `${sub.client.schoolName} (${sub.client.clientCode}) ${sub.planNameSnapshot} subscription expires on ${sub.endDate.toISOString().slice(0, 10)}.`,
      entityType: "SchoolClient",
      entityId: sub.client.id,
      actionUrl: `/partner/leads/clients/${sub.client.id}`,
      priority: matchingThreshold <= 7 ? "HIGH" : "NORMAL",
      dedupeKey: `sub-expiry-partner:${sub.id}:${matchingThreshold}`,
    });

    await notifyActiveAdmins({
      notificationType: "ADMIN_SUBSCRIPTION_EXPIRING",
      title: `School subscription expiring (${daysLeft}d)`,
      message: `${sub.client.schoolName} (${sub.client.clientCode}) expires ${sub.endDate.toISOString().slice(0, 10)}. Follow up manually or via ERP coordination.`,
      entityType: "SchoolClient",
      entityId: sub.client.id,
      actionUrl: `/admin/clients/${sub.client.id}`,
      priority: matchingThreshold <= 7 ? "HIGH" : "NORMAL",
      dedupeKey: `sub-expiry-admin:${sub.id}:${matchingThreshold}`,
    });

    notificationsCreated += 1;
  }

  return { notificationsCreated };
}

export async function runScheduledReportsAutomation(config: AutomationConfig) {
  const now = new Date();
  const timeZone = await getBusinessTimezone();
  const todayKey = getDateInTimeZone(now, timeZone);
  const { hour, weekday } = getTimeZoneHourAndWeekday(now, timeZone);
  const { start: todayStart, end: todayEnd } = getBusinessDayRange(
    todayKey,
    timeZone,
  );
  let dailySent = 0;
  let weeklySent = 0;

  if (config.dailySummaryEnabled && hour >= config.dailyReportHourIst) {
    const partners = await db.salesPartner.findMany({
      where: { user: { status: "ACTIVE" } },
      select: { id: true, userId: true },
    });

    for (const p of partners) {
      const dedupeKey = `daily-partner-summary:${p.id}:${todayKey}`;
      const exists = await db.notification.findUnique({
        where: { dedupeKey },
        select: { id: true },
      });
      if (exists) continue;

      const [
        newLeads,
        todaysTasks,
        pendingFollowUps,
        scheduledDemos,
        newClients,
        pendingComm,
      ] = await Promise.all([
        db.schoolLead.count({
          where: {
            assignedPartnerId: p.id,
            archivedAt: null,
            createdAt: { gte: todayStart, lt: todayEnd },
          },
        }),
        db.followUp.count({
          where: {
            partnerId: p.id,
            status: "PENDING",
            scheduledAt: { gte: todayStart, lt: todayEnd },
          },
        }),
        db.followUp.count({
          where: { partnerId: p.id, status: "PENDING" },
        }),
        db.demoBooking.count({
          where: {
            partnerId: p.id,
            status: "SCHEDULED",
            scheduledAt: { gte: now },
          },
        }),
        db.schoolClient.count({
          where: {
            salesPartnerId: p.id,
            convertedAt: { gte: new Date(now.getTime() - 7 * 86400_000) },
          },
        }),
        db.commissionTransaction.count({
          where: { partnerId: p.id, status: "PENDING_APPROVAL" },
        }),
      ]);

      await dispatchNotification({
        recipientUserId: p.userId,
        notificationType: "DAILY_PARTNER_SUMMARY",
        title: `Daily sales summary (${todayKey})`,
        message: `Today's tasks: ${todaysTasks} | Pending follow-ups: ${pendingFollowUps} | Scheduled demos: ${scheduledDemos} | New leads today: ${newLeads} | 7d verified clients: ${newClients} | Pending commissions: ${pendingComm}`,
        actionUrl: "/partner/dashboard",
        priority: "NORMAL",
        dedupeKey,
      });
      dailySent += 1;
    }

    // Admin daily summary
    const adminDedupe = `daily-admin-summary:${todayKey}`;
    const [
      newLeadsAll,
      activePartners,
      newClientsAll,
      verifiedRevAgg,
      pendingPay,
      pendingCommAll,
      payoutReqs,
      pendingOnboarding,
      openTickets,
    ] = await Promise.all([
      db.schoolLead.count({
        where: {
          archivedAt: null,
          createdAt: { gte: new Date(now.getTime() - 86400_000) },
        },
      }),
      db.salesPartner.count({ where: { user: { status: "ACTIVE" } } }),
      db.schoolClient.count({
        where: {
          convertedAt: { gte: new Date(now.getTime() - 7 * 86400_000) },
        },
      }),
      db.clientPayment.aggregate({
        where: {
          verificationStatus: "VERIFIED",
          reversesPaymentId: null,
          reversal: null,
        },
        _sum: { amount: true },
      }),
      db.clientPayment.count({
        where: { verificationStatus: { in: ["REPORTED", "UNDER_REVIEW"] } },
      }),
      db.commissionTransaction.count({ where: { status: "PENDING_APPROVAL" } }),
      db.payoutRequest.count({
        where: {
          status: {
            in: ["REQUESTED", "UNDER_REVIEW", "APPROVED", "PROCESSING"],
          },
        },
      }),
      db.clientOnboarding.count({
        where: {
          onboardingStatus: { in: ["PENDING", "IN_PROGRESS", "BLOCKED"] },
        },
      }),
      db.supportTicket.count({
        where: { status: { in: ["OPEN", "IN_PROGRESS"] } },
      }),
    ]);

    await notifyActiveAdmins({
      notificationType: "ADMIN_DAILY_SUMMARY",
      title: `Daily admin summary (${todayKey})`,
      message: `Partners: ${activePartners} | 24h Leads: ${newLeadsAll} | 7d Clients: ${newClientsAll} | Verified Rev: ₹${(verifiedRevAgg._sum.amount ?? new Prisma.Decimal(0)).toFixed(2)} | Pending Payments: ${pendingPay} | Pending Commissions: ${pendingCommAll} | Payout Requests: ${payoutReqs} | Onboarding: ${pendingOnboarding} | Open Tickets: ${openTickets}`,
      actionUrl: "/admin/dashboard",
      priority: "NORMAL",
      dedupeKey: adminDedupe,
    });
  }

  if (
    config.weeklySummaryEnabled &&
    weekday === config.weeklyReportDayIst &&
    hour >= config.dailyReportHourIst
  ) {
    const weekStart = new Date(now.getTime() - 7 * 86400_000);
    const partners = await db.salesPartner.findMany({
      where: { user: { status: "ACTIVE" } },
      select: { id: true, userId: true },
    });
    for (const p of partners) {
      const dedupeKey = `weekly-partner-summary:${p.id}:${todayKey}`;
      const [leads7d, demos7d, clients7d] = await Promise.all([
        db.schoolLead.count({
          where: {
            assignedPartnerId: p.id,
            archivedAt: null,
            createdAt: { gte: weekStart },
          },
        }),
        db.demoBooking.count({
          where: {
            partnerId: p.id,
            status: "COMPLETED",
            completedAt: { gte: weekStart },
          },
        }),
        db.schoolClient.count({
          where: { salesPartnerId: p.id, convertedAt: { gte: weekStart } },
        }),
      ]);
      const res = await dispatchNotification({
        recipientUserId: p.userId,
        notificationType: "WEEKLY_PARTNER_SUMMARY",
        title: `Weekly performance report (${todayKey})`,
        message: `Last 7 days: ${leads7d} leads added, ${demos7d} demos completed, ${clients7d} verified school clients converted.`,
        actionUrl: "/partner/dashboard",
        priority: "NORMAL",
        dedupeKey,
      });
      if (res.kind === "created") weeklySent += 1;
    }
  }

  return { dailySent, weeklySent };
}

export async function runScheduledAutomationSweep(actorUserId?: string) {
  const config = await getAutomationConfig();
  const followUps = await runFollowUpAutomation(config);
  const demos = await runDemoReminderAutomation(config);
  const ownership = await runLeadOwnershipAutomation(config);
  const subscriptions = await runSubscriptionExpiryAutomation(config);
  const summaries = await runScheduledReportsAutomation(config);

  let reconciliation: Record<string, unknown> = { skipped: "disabled" };
  if (config.commissionReconciliationEnabled) {
    const adminId =
      actorUserId ??
      (
        await db.user.findFirst({
          where: { role: "ADMIN", status: "ACTIVE" },
          select: { id: true },
        })
      )?.id;
    if (adminId) {
      reconciliation = await reconcileCommissions(adminId);
    }
  }

  return {
    followUps,
    demos,
    ownership,
    subscriptions,
    summaries,
    reconciliation,
  };
}

export async function processQueuedAutomationJobs(
  workerId: string,
  batchSize = 10,
) {
  const config = await getAutomationConfig();
  const staleThreshold = new Date(
    Date.now() - config.staleLockTimeoutSeconds * 1000,
  );
  let processed = 0;

  // Claim up to batchSize jobs safely with PostgreSQL row lock FOR UPDATE SKIP LOCKED
  for (let i = 0; i < batchSize; i += 1) {
    const claimedJob = await db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "AutomationJob"
        WHERE (
          "status" = 'PENDING'::"AutomationJobStatus"
          AND "scheduledAt" <= NOW()
        ) OR (
          "status" = 'RUNNING'::"AutomationJobStatus"
          AND "lockedAt" < ${staleThreshold}
        )
        ORDER BY "scheduledAt" ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      `;
      const row = rows[0];
      if (!row) return null;

      return tx.automationJob.update({
        where: { id: row.id },
        data: {
          status: "RUNNING",
          lockedBy: workerId,
          lockedAt: new Date(),
          attemptCount: { increment: 1 },
        },
        select: {
          id: true,
          jobType: true,
          payload: true,
          attemptCount: true,
          maxAttempts: true,
        },
      });
    });

    if (!claimedJob) break;
    processed += 1;

    const run = await db.automationRun.create({
      data: { jobId: claimedJob.id, status: "RUNNING" },
      select: { id: true, startedAt: true },
    });

    try {
      let resultSummary: Prisma.InputJsonValue = {};
      if (claimedJob.jobType === "DELIVER_NOTIFICATION_CHANNELS") {
        const p = claimedJob.payload as {
          notificationId: string;
          deliverEmail: boolean;
          deliverPush: boolean;
          lockScreenSafeSummary?: string;
        };
        resultSummary = (await deliverExternalChannelsForNotification(
          p,
        )) as Prisma.InputJsonValue;
      } else if (claimedJob.jobType === "RECONCILE_COMMISSIONS") {
        const p = claimedJob.payload as { adminId?: string };
        const adminId =
          p.adminId ??
          (
            await db.user.findFirst({
              where: { role: "ADMIN", status: "ACTIVE" },
              select: { id: true },
            })
          )?.id;
        if (!adminId) throw new Error("No active administrator available.");
        resultSummary = (await reconcileCommissions(
          adminId,
        )) as Prisma.InputJsonValue;
      } else if (claimedJob.jobType === "SCHEDULED_SWEEP") {
        resultSummary =
          (await runScheduledAutomationSweep()) as Prisma.InputJsonValue;
      } else {
        throw new Error(
          `Unsupported automation job type: ${claimedJob.jobType}`,
        );
      }

      const finishedAt = new Date();
      await db.$transaction([
        db.automationJob.update({
          where: { id: claimedJob.id },
          data: {
            status: "COMPLETED",
            completedAt: finishedAt,
            lockedBy: null,
            lockedAt: null,
            lastError: null,
          },
        }),
        db.automationRun.update({
          where: { id: run.id },
          data: {
            status: "SUCCEEDED",
            completedAt: finishedAt,
            durationMs: Math.max(
              0,
              finishedAt.getTime() - run.startedAt.getTime(),
            ),
            resultSummary,
          },
        }),
      ]);
    } catch (error) {
      const finishedAt = new Date();
      const errMsg =
        error instanceof Error
          ? error.message.slice(0, 1000)
          : "Unknown worker job failure.";
      const canRetry = claimedJob.attemptCount < claimedJob.maxAttempts;
      const backoffMs = Math.min(
        300_000,
        15_000 * 2 ** claimedJob.attemptCount,
      );

      await db.$transaction([
        db.automationJob.update({
          where: { id: claimedJob.id },
          data: {
            status: canRetry ? "PENDING" : "FAILED",
            scheduledAt: canRetry
              ? new Date(finishedAt.getTime() + backoffMs)
              : undefined,
            lockedBy: null,
            lockedAt: null,
            lastError: errMsg,
          },
        }),
        db.automationRun.update({
          where: { id: run.id },
          data: {
            status: "FAILED",
            completedAt: finishedAt,
            durationMs: Math.max(
              0,
              finishedAt.getTime() - run.startedAt.getTime(),
            ),
            errorSummary: errMsg,
          },
        }),
      ]);

      logEvent("error", "automation.job_failed", {
        jobId: claimedJob.id,
        jobType: claimedJob.jobType,
        attempt: claimedJob.attemptCount,
        willRetry: canRetry,
        error: errMsg,
      });

      if (!canRetry) {
        await notifyActiveAdmins({
          notificationType: "ADMIN_FAILED_AUTOMATION_JOB",
          title: `Automation job failed (${claimedJob.jobType})`,
          message: `Job ${claimedJob.id} failed after ${claimedJob.attemptCount} attempts: ${errMsg.slice(0, 200)}`,
          entityType: "AutomationJob",
          entityId: claimedJob.id,
          actionUrl: "/admin/automation",
          priority: "URGENT",
          dedupeKey: `failed-job:${claimedJob.id}`,
        });
      }
    }
  }

  return processed;
}

export async function retryFailedAutomationJob(jobId: string, adminId: string) {
  const job = await db.automationJob.findUnique({
    where: { id: jobId },
    select: { id: true, status: true, jobType: true },
  });
  if (!job) return { kind: "not_found" as const };
  if (job.status !== "FAILED") return { kind: "not_failed" as const };

  await db.$transaction([
    db.automationJob.update({
      where: { id: job.id },
      data: {
        status: "PENDING",
        scheduledAt: new Date(),
        attemptCount: 0,
        lastError: null,
        lockedBy: null,
        lockedAt: null,
      },
    }),
    db.activityLog.create({
      data: {
        userId: adminId,
        action: "AUTOMATION_JOB_RETRIED",
        entityType: "AutomationJob",
        entityId: job.id,
        metadata: { jobType: job.jobType },
      },
    }),
  ]);
  return { kind: "success" as const };
}

export async function getWorkerHealthSummary() {
  const env = getServerEnv();
  const heartbeatSetting = await db.systemSetting.findUnique({
    where: { key: WORKER_HEARTBEAT_KEY },
    select: { value: true },
  });
  const hb = heartbeatSetting?.value as
    { workerId?: string; lastSeenAt?: string; hostname?: string } | undefined;
  const lastSeenAt = hb?.lastSeenAt ? new Date(hb.lastSeenAt) : null;
  const staleThresholdMs = Math.max(env.WORKER_POLL_INTERVAL_MS * 4, 90_000);
  const healthy =
    lastSeenAt !== null &&
    Date.now() - lastSeenAt.getTime() <= staleThresholdMs;

  return {
    status: healthy
      ? ("running" as const)
      : lastSeenAt
        ? ("stale" as const)
        : ("not_started" as const),
    lastSeenAt: lastSeenAt?.toISOString() ?? null,
    workerId: hb?.workerId ?? null,
  };
}
