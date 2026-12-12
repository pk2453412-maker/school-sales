import "server-only";
import type { FollowUpStatus, Prisma } from "@prisma/client";
import {
  DEFAULT_BUSINESS_TIMEZONE,
  resolveBusinessTimezone,
} from "@/features/dashboard/dashboard.utils";
import {
  getBusinessDayRange,
  getDateInTimeZone,
  dateTimeInTimeZoneToUtc,
} from "@/features/follow-ups/date.utils";
import { recordLeadActivity } from "@/features/leads/services/activity.service";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/permissions";
import type { FollowUpListRecord } from "@/features/follow-ups/follow-up.types";

const FOLLOW_UP_SELECT = {
  id: true,
  leadId: true,
  title: true,
  followUpType: true,
  scheduledAt: true,
  priority: true,
  status: true,
  notes: true,
  completedAt: true,
  cancelledAt: true,
  cancellationReason: true,
  updatedAt: true,
  lead: {
    select: {
      leadCode: true,
      schoolName: true,
      city: true,
      primaryPhone: true,
      alternatePhone: true,
      contactPersonName: true,
      contactOptOutAt: true,
      phoneNeedsVerification: true,
      email: true,
    },
  },
} satisfies Prisma.FollowUpSelect;

export type FollowUpFilter = "TODAY" | "OVERDUE" | "UPCOMING" | "COMPLETED";

export interface FollowUpSummary {
  dueToday: number;
  overdue: number;
  upcoming: number;
  completedToday: number;
  completed: number;
}

export interface PartnerFollowUpResult {
  followUps: FollowUpListRecord[];
  filter: FollowUpFilter;
  timeZone: string;
  businessDate: string;
  summary: FollowUpSummary;
}

export async function getFollowUpSummaryForPartner(
  partnerId: string,
  timeZone: string,
  now = new Date(),
): Promise<FollowUpSummary> {
  const businessDate = getDateInTimeZone(now, timeZone);
  const { start, end } = getBusinessDayRange(businessDate, timeZone);
  const ownerWhere = {
    partnerId,
    lead: { assignedPartnerId: partnerId },
  } satisfies Prisma.FollowUpWhereInput;
  const [dueToday, overdue, upcoming, completedToday, completed] =
    await Promise.all([
      db.followUp.count({
        where: {
          ...ownerWhere,
          status: "PENDING",
          scheduledAt: { gte: start, lt: end },
        },
      }),
      db.followUp.count({
        where: {
          ...ownerWhere,
          status: "PENDING",
          scheduledAt: { lt: now },
        },
      }),
      db.followUp.count({
        where: {
          ...ownerWhere,
          status: "PENDING",
          scheduledAt: { gte: end },
        },
      }),
      db.followUp.count({
        where: {
          ...ownerWhere,
          status: "COMPLETED",
          completedAt: { gte: start, lt: end },
        },
      }),
      db.followUp.count({
        where: { ...ownerWhere, status: "COMPLETED" },
      }),
    ]);
  return { dueToday, overdue, upcoming, completedToday, completed };
}

export async function getDashboardFollowUpTasks(
  partnerId: string,
  timeZone: string,
  now = new Date(),
): Promise<FollowUpListRecord[]> {
  const businessDate = getDateInTimeZone(now, timeZone);
  const { end } = getBusinessDayRange(businessDate, timeZone);
  const leadScope: Prisma.FollowUpWhereInput = {
    partnerId,
    status: "PENDING",
    lead: { assignedPartnerId: partnerId, archivedAt: null },
  };
  const select = {
    where: leadScope,
    select: FOLLOW_UP_SELECT,
    orderBy: [{ scheduledAt: "asc" }, { id: "asc" }],
    take: 5,
  } satisfies Prisma.FollowUpFindManyArgs;
  const [overdue, todaysCalls, todaysOtherTasks, upcoming] = await Promise.all([
    db.followUp.findMany({
      ...select,
      where: { ...leadScope, scheduledAt: { lt: now } },
    }),
    db.followUp.findMany({
      ...select,
      where: {
        ...leadScope,
        followUpType: "CALL",
        scheduledAt: { gte: now, lt: end },
      },
    }),
    db.followUp.findMany({
      ...select,
      where: {
        ...leadScope,
        followUpType: { not: "CALL" },
        scheduledAt: { gte: now, lt: end },
      },
    }),
    db.followUp.findMany({
      ...select,
      where: {
        ...leadScope,
        scheduledAt: {
          gte: end,
          lte: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
        },
      },
    }),
  ]);
  return [...overdue, ...todaysCalls, ...todaysOtherTasks, ...upcoming].slice(
    0,
    5,
  );
}

export async function getFollowUpLeadOptions() {
  const user = await requireUser("SALES_PARTNER");
  const partnerId = user.salesPartner?.id;
  if (!partnerId) throw new Error("Sales partner profile is missing.");
  return db.schoolLead.findMany({
    where: {
      assignedPartnerId: partnerId,
      archivedAt: null,
      contactOptOutAt: null,
      status: { notIn: ["CLOSED_WON", "CLOSED_LOST"] },
    },
    select: {
      id: true,
      schoolName: true,
      city: true,
      leadCode: true,
      contactOptOutAt: true,
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: 100,
  });
}

export async function getBusinessTimezone(): Promise<string> {
  const setting = await db.systemSetting.findUnique({
    where: { key: "business.timezone" },
    select: { value: true },
  });
  return resolveBusinessTimezone(setting?.value) ?? DEFAULT_BUSINESS_TIMEZONE;
}

export async function getPartnerFollowUps(
  filter: FollowUpFilter,
): Promise<PartnerFollowUpResult> {
  const user = await requireUser("SALES_PARTNER");
  const partnerId = user.salesPartner?.id;
  if (!partnerId) throw new Error("Sales partner profile is missing.");

  const timeZone = await getBusinessTimezone();
  const now = new Date();
  const businessDate = getDateInTimeZone(now, timeZone);
  const { start, end } = getBusinessDayRange(businessDate, timeZone);
  const ownerWhere = {
    partnerId,
    lead: { assignedPartnerId: partnerId },
  } satisfies Prisma.FollowUpWhereInput;

  const summary = await getFollowUpSummaryForPartner(partnerId, timeZone, now);

  const filterWhere: Prisma.FollowUpWhereInput =
    filter === "TODAY"
      ? { status: "PENDING", scheduledAt: { gte: start, lt: end } }
      : filter === "OVERDUE"
        ? { status: "PENDING", scheduledAt: { lt: now } }
        : filter === "UPCOMING"
          ? { status: "PENDING", scheduledAt: { gte: end } }
          : { status: "COMPLETED" };
  const followUps = await db.followUp.findMany({
    where: { ...ownerWhere, ...filterWhere },
    select: FOLLOW_UP_SELECT,
    orderBy:
      filter === "COMPLETED"
        ? [{ completedAt: "desc" }, { id: "desc" }]
        : [{ scheduledAt: "asc" }, { id: "asc" }],
    take: 50,
  });

  return { followUps, filter, timeZone, businessDate, summary };
}

export async function getPartnerFollowUpRecord(
  followUpId: string,
  partnerId: string,
  tx: Prisma.TransactionClient,
) {
  return tx.followUp.findFirst({
    where: {
      id: followUpId,
      partnerId,
      lead: { assignedPartnerId: partnerId },
    },
    select: FOLLOW_UP_SELECT,
  });
}

export async function cancelPendingFollowUps(
  tx: Prisma.TransactionClient,
  input: {
    leadId: string;
    partnerId: string;
    performedById: string;
    reason: string;
    at?: Date;
  },
): Promise<number> {
  const at = input.at ?? new Date();
  const pending = await tx.followUp.findMany({
    where: {
      leadId: input.leadId,
      partnerId: input.partnerId,
      status: "PENDING",
    },
    select: { id: true, title: true, scheduledAt: true },
  });

  let cancelled = 0;
  for (const followUp of pending) {
    const result = await tx.followUp.updateMany({
      where: {
        id: followUp.id,
        partnerId: input.partnerId,
        status: "PENDING",
      },
      data: {
        status: "CANCELLED",
        cancelledAt: at,
        cancellationReason: input.reason,
      },
    });
    if (result.count !== 1) continue;

    await tx.followUpHistory.create({
      data: {
        followUpId: followUp.id,
        performedById: input.performedById,
        action: "CANCELLED",
        previousScheduledAt: followUp.scheduledAt,
        previousStatus: "PENDING",
        newStatus: "CANCELLED",
        reason: input.reason,
        createdAt: at,
      },
    });
    await recordLeadActivity(tx, {
      leadId: input.leadId,
      performedById: input.performedById,
      activityType: "FOLLOW_UP_CANCELLED",
      description: `Cancelled follow-up: ${followUp.title}`,
      metadata: { reason: input.reason },
      at,
    });
    cancelled += 1;
  }
  return cancelled;
}

export type FollowUpMutationResult =
  | { kind: "success"; followUpId: string }
  | { kind: "duplicate_submission"; followUpId?: string }
  | { kind: "not_found" }
  | { kind: "opted_out" }
  | { kind: "invalid_lead_state" }
  | { kind: "invalid_date" }
  | { kind: "conflict" }
  | { kind: "already_completed" }
  | { kind: "already_cancelled" };

export async function createPartnerFollowUp(
  input: {
    leadId: string;
    title: string;
    followUpType: Prisma.FollowUpCreateInput["followUpType"];
    scheduledDate: string;
    scheduledTime: string;
    priority?: Prisma.FollowUpCreateInput["priority"];
    notes?: string;
    idempotencyKey: string;
  },
  userId: string,
  partnerId: string,
): Promise<FollowUpMutationResult> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const existing = await tx.followUp.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      select: { id: true },
    });
    if (existing)
      return { kind: "duplicate_submission", followUpId: existing.id };

    const lead = await tx.schoolLead.findFirst({
      where: {
        id: input.leadId,
        assignedPartnerId: partnerId,
        archivedAt: null,
      },
      select: {
        id: true,
        schoolName: true,
        status: true,
        contactOptOutAt: true,
      },
    });
    if (!lead) return { kind: "not_found" };
    if (lead.contactOptOutAt) return { kind: "opted_out" };
    if (lead.status === "CLOSED_WON" || lead.status === "CLOSED_LOST")
      return { kind: "invalid_lead_state" };

    const setting = await tx.systemSetting.findUnique({
      where: { key: "business.timezone" },
      select: { value: true },
    });
    const timeZone =
      resolveBusinessTimezone(setting?.value) ?? DEFAULT_BUSINESS_TIMEZONE;
    let scheduledAt: Date;
    try {
      scheduledAt = dateTimeInTimeZoneToUtc(
        input.scheduledDate,
        input.scheduledTime,
        timeZone,
      );
    } catch {
      return { kind: "invalid_date" };
    }
    if (scheduledAt <= now) return { kind: "invalid_date" };

    const followUp = await tx.followUp.create({
      data: {
        leadId: lead.id,
        partnerId,
        createdById: userId,
        title: input.title,
        followUpType: input.followUpType,
        scheduledAt,
        priority: input.priority,
        notes: input.notes,
        idempotencyKey: input.idempotencyKey,
        createdAt: now,
      },
      select: { id: true },
    });
    await tx.followUpHistory.create({
      data: {
        followUpId: followUp.id,
        performedById: userId,
        action: "SCHEDULED",
        newScheduledAt: scheduledAt,
        newStatus: "PENDING",
        createdAt: now,
      },
    });
    await recordLeadActivity(tx, {
      leadId: lead.id,
      performedById: userId,
      activityType: "FOLLOW_UP_SCHEDULED",
      description: `Scheduled ${input.followUpType.toLowerCase().replaceAll("_", " ")} follow-up.`,
      metadata: { title: input.title, scheduledAt: scheduledAt.toISOString() },
      at: now,
    });
    return { kind: "success", followUpId: followUp.id };
  });
}

export async function reschedulePartnerFollowUp(
  input: {
    followUpId: string;
    expectedUpdatedAt: Date;
    scheduledDate: string;
    scheduledTime: string;
    reason?: string;
  },
  userId: string,
  partnerId: string,
): Promise<FollowUpMutationResult> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const followUp = await getPartnerFollowUpRecord(
      input.followUpId,
      partnerId,
      tx,
    );
    if (!followUp) return { kind: "not_found" };
    if (followUp.status === "COMPLETED") return { kind: "already_completed" };
    if (followUp.status === "CANCELLED") return { kind: "already_cancelled" };

    const setting = await tx.systemSetting.findUnique({
      where: { key: "business.timezone" },
      select: { value: true },
    });
    const timeZone =
      resolveBusinessTimezone(setting?.value) ?? DEFAULT_BUSINESS_TIMEZONE;
    let scheduledAt: Date;
    try {
      scheduledAt = dateTimeInTimeZoneToUtc(
        input.scheduledDate,
        input.scheduledTime,
        timeZone,
      );
    } catch {
      return { kind: "invalid_date" };
    }
    if (scheduledAt <= now) return { kind: "invalid_date" };

    const updated = await tx.followUp.updateMany({
      where: {
        id: followUp.id,
        partnerId,
        status: "PENDING",
        updatedAt: input.expectedUpdatedAt,
      },
      data: { scheduledAt },
    });
    if (updated.count !== 1) return { kind: "conflict" };

    await tx.followUpHistory.create({
      data: {
        followUpId: followUp.id,
        performedById: userId,
        action: "RESCHEDULED",
        previousScheduledAt: followUp.scheduledAt,
        newScheduledAt: scheduledAt,
        previousStatus: "PENDING",
        newStatus: "PENDING",
        reason: input.reason,
        createdAt: now,
      },
    });
    await recordLeadActivity(tx, {
      leadId: followUp.leadId,
      performedById: userId,
      activityType: "FOLLOW_UP_RESCHEDULED",
      description: `Rescheduled follow-up: ${followUp.title}`,
      metadata: {
        previousScheduledAt: followUp.scheduledAt.toISOString(),
        newScheduledAt: scheduledAt.toISOString(),
      },
      at: now,
    });
    return { kind: "success", followUpId: followUp.id };
  });
}

export async function completePartnerFollowUp(
  input: {
    followUpId: string;
    expectedUpdatedAt: Date;
    notes?: string;
  },
  userId: string,
  partnerId: string,
): Promise<FollowUpMutationResult> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const followUp = await getPartnerFollowUpRecord(
      input.followUpId,
      partnerId,
      tx,
    );
    if (!followUp) return { kind: "not_found" };
    if (followUp.status === "COMPLETED")
      return { kind: "already_completed", followUpId: followUp.id };
    if (followUp.status === "CANCELLED") return { kind: "already_cancelled" };

    const updated = await tx.followUp.updateMany({
      where: {
        id: followUp.id,
        partnerId,
        status: "PENDING",
        updatedAt: input.expectedUpdatedAt,
      },
      data: {
        status: "COMPLETED",
        completedAt: now,
        completedById: userId,
      },
    });
    if (updated.count !== 1) {
      const current = await tx.followUp.findUnique({
        where: { id: followUp.id },
        select: { status: true },
      });
      return current?.status === "COMPLETED"
        ? { kind: "already_completed", followUpId: followUp.id }
        : { kind: "conflict" };
    }

    await tx.followUpHistory.create({
      data: {
        followUpId: followUp.id,
        performedById: userId,
        action: "COMPLETED",
        previousScheduledAt: followUp.scheduledAt,
        previousStatus: "PENDING",
        newStatus: "COMPLETED",
        reason: input.notes,
        createdAt: now,
      },
    });
    await recordLeadActivity(tx, {
      leadId: followUp.leadId,
      performedById: userId,
      activityType: "FOLLOW_UP_COMPLETED",
      description: `Completed follow-up: ${followUp.title}`,
      metadata: input.notes ? { notes: input.notes } : undefined,
      at: now,
    });
    return { kind: "success", followUpId: followUp.id };
  });
}

export async function cancelPartnerFollowUp(
  input: {
    followUpId: string;
    expectedUpdatedAt: Date;
    reason?: string;
  },
  userId: string,
  partnerId: string,
): Promise<FollowUpMutationResult> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const followUp = await getPartnerFollowUpRecord(
      input.followUpId,
      partnerId,
      tx,
    );
    if (!followUp) return { kind: "not_found" };
    if (followUp.status === "COMPLETED") return { kind: "already_completed" };
    if (followUp.status === "CANCELLED")
      return { kind: "already_cancelled", followUpId: followUp.id };

    const updated = await tx.followUp.updateMany({
      where: {
        id: followUp.id,
        partnerId,
        status: "PENDING",
        updatedAt: input.expectedUpdatedAt,
      },
      data: {
        status: "CANCELLED",
        cancelledAt: now,
        cancellationReason: input.reason,
      },
    });
    if (updated.count !== 1) return { kind: "conflict" };

    await tx.followUpHistory.create({
      data: {
        followUpId: followUp.id,
        performedById: userId,
        action: "CANCELLED",
        previousScheduledAt: followUp.scheduledAt,
        previousStatus: "PENDING",
        newStatus: "CANCELLED",
        reason: input.reason,
        createdAt: now,
      },
    });
    await recordLeadActivity(tx, {
      leadId: followUp.leadId,
      performedById: userId,
      activityType: "FOLLOW_UP_CANCELLED",
      description: `Cancelled follow-up: ${followUp.title}`,
      metadata: input.reason ? { reason: input.reason } : undefined,
      at: now,
    });
    return { kind: "success", followUpId: followUp.id };
  });
}

export function isPendingFollowUp(status: FollowUpStatus): boolean {
  return status === "PENDING";
}
