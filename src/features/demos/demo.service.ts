import "server-only";

import {
  DemoBookingHistoryAction,
  DemoBookingStatus,
  DemoEnvironmentType,
  DemoOutcome,
  DemoType,
  FollowUpType,
  LeadStatus,
  Prisma,
} from "@prisma/client";
import {
  DEFAULT_BUSINESS_TIMEZONE,
  resolveBusinessTimezone,
} from "@/features/dashboard/dashboard.utils";
import {
  dateTimeInTimeZoneToUtc,
  getBusinessDayRange,
  getDateInTimeZone,
} from "@/features/follow-ups/date.utils";
import {
  getLeadStatusAfterDemoCancellation,
  getLeadStatusAfterDemoCompletion,
  getLeadStatusAfterDemoSchedule,
} from "@/features/pipeline/pipeline.rules";
import { recordLeadActivity } from "@/features/leads/services/activity.service";
import { dispatchNotification } from "@/features/notifications/notification.service";
import { db } from "@/lib/db";
import { requireAdmin, requireUser } from "@/lib/permissions";
import type {
  cancelDemoSchema,
  completeDemoSchema,
  demoBookingSchema,
  demoEnvironmentSchema,
  demoEnvironmentStatusSchema,
  rescheduleDemoSchema,
} from "./demo.validation";
import { demoDurationOptionsSchema } from "./demo.validation";
import type { DemoFilter } from "./demo.types";
import { z } from "zod";

const DEFAULT_DEMO_DURATIONS = [15, 30, 45, 60];
const MAX_DEMO_DURATION_MINUTES = 120;
const DEMO_DURATION_SETTING_KEY = "demo.durationOptions";
const DEMO_ISOLATION_SETTING_KEY = "demo.isolationAcknowledged";

type DemoBookingInput = z.infer<typeof demoBookingSchema>;
type DemoRescheduleInput = z.infer<typeof rescheduleDemoSchema>;
type DemoCancelInput = z.infer<typeof cancelDemoSchema>;
type DemoCompleteInput = z.infer<typeof completeDemoSchema>;

export type DemoMutationResult =
  | { kind: "success"; bookingId: string }
  | { kind: "duplicate_submission"; bookingId: string }
  | {
      kind:
        | "not_found"
        | "invalid_lead_state"
        | "opted_out"
        | "invalid_date"
        | "invalid_duration"
        | "overlap"
        | "conflict"
        | "already_completed"
        | "already_cancelled"
        | "missing_isolation_acknowledgement";
    };

export type DemoEnvironmentResult =
  | { kind: "success"; id: string }
  | { kind: "invalid" }
  | { kind: "not_found" }
  | { kind: "missing_isolation_acknowledgement" };

class DemoMutationConflictError extends Error {
  constructor() {
    super("A related record changed during this demo operation.");
    this.name = "DemoMutationConflictError";
  }
}

async function runDemoTransaction<T>(
  operation: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T | { kind: "conflict" }> {
  try {
    return await db.$transaction(operation);
  } catch (error) {
    if (error instanceof DemoMutationConflictError) {
      return { kind: "conflict" };
    }
    throw error;
  }
}

export function getDemoDurationsFromSetting(value: unknown): number[] {
  const parsed = Array.isArray(value)
    ? z
        .array(
          z
            .number()
            .int()
            .min(15)
            .max(MAX_DEMO_DURATION_MINUTES)
            .multipleOf(15),
        )
        .min(1)
        .max(8)
        .safeParse(value)
    : null;
  return parsed?.success && new Set(parsed.data).size === parsed.data.length
    ? [...parsed.data].sort((a, b) => a - b)
    : DEFAULT_DEMO_DURATIONS;
}

async function getBusinessTimezone(
  client: typeof db | Prisma.TransactionClient = db,
) {
  const setting = await client.systemSetting.findUnique({
    where: { key: "business.timezone" },
    select: { value: true },
  });
  return resolveBusinessTimezone(setting?.value) ?? DEFAULT_BUSINESS_TIMEZONE;
}

export async function getDemoDurationOptions() {
  const setting = await db.systemSetting.findUnique({
    where: { key: DEMO_DURATION_SETTING_KEY },
    select: { value: true },
  });
  return getDemoDurationsFromSetting(setting?.value);
}

export async function getActiveDemoEnvironments() {
  await requireUser("SALES_PARTNER");
  return db.demoEnvironment.findMany({
    where: { isActive: true },
    select: {
      id: true,
      name: true,
      description: true,
      demoUrl: true,
      demoType: true,
      instructions: true,
    },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
}

export async function getAdminDemoEnvironments() {
  await requireAdmin();
  const [environments, durationSetting, isolationSetting] = await Promise.all([
    db.demoEnvironment.findMany({
      select: {
        id: true,
        name: true,
        description: true,
        demoUrl: true,
        demoType: true,
        instructions: true,
        isActive: true,
        sortOrder: true,
        updatedAt: true,
        createdBy: { select: { fullName: true } },
      },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    db.systemSetting.findUnique({
      where: { key: DEMO_DURATION_SETTING_KEY },
      select: { value: true },
    }),
    db.systemSetting.findUnique({
      where: { key: DEMO_ISOLATION_SETTING_KEY },
      select: { value: true },
    }),
  ]);
  return {
    environments,
    durations: getDemoDurationsFromSetting(durationSetting?.value),
    isolationAcknowledged: isolationSetting?.value === true,
  };
}

export async function createDemoEnvironment(
  input: z.infer<typeof demoEnvironmentSchema>,
  createdById: string,
): Promise<DemoEnvironmentResult> {
  const isolationSetting = await db.systemSetting.findUnique({
    where: { key: DEMO_ISOLATION_SETTING_KEY },
    select: { value: true },
  });
  if (isolationSetting?.value !== true) {
    return { kind: "missing_isolation_acknowledgement" };
  }
  const environment = await db.$transaction(async (tx) => {
    const created = await tx.demoEnvironment.create({
      data: {
        name: input.name,
        description: input.description,
        demoUrl: input.demoUrl,
        demoType: input.demoType as DemoEnvironmentType,
        instructions: input.instructions,
        sortOrder: input.sortOrder,
        createdById,
      },
      select: { id: true },
    });
    await tx.activityLog.create({
      data: {
        userId: createdById,
        action: "DEMO_ENVIRONMENT_CREATED",
        entityType: "DemoEnvironment",
        entityId: created.id,
        metadata: { name: input.name, demoType: input.demoType },
      },
    });
    return created;
  });
  return { kind: "success", id: environment.id };
}

export async function updateDemoEnvironmentStatus(
  input: z.infer<typeof demoEnvironmentStatusSchema>,
  updatedById: string,
): Promise<DemoEnvironmentResult> {
  const isolationSetting = await db.systemSetting.findUnique({
    where: { key: DEMO_ISOLATION_SETTING_KEY },
    select: { value: true },
  });
  if (isolationSetting?.value !== true) {
    return { kind: "missing_isolation_acknowledgement" };
  }
  const result = await db.$transaction(async (tx) => {
    const updated = await tx.demoEnvironment.updateMany({
      where: { id: input.id },
      data: { isActive: input.isActive },
    });
    if (updated.count !== 1) return false;
    await tx.activityLog.create({
      data: {
        userId: updatedById,
        action: input.isActive
          ? "DEMO_ENVIRONMENT_ACTIVATED"
          : "DEMO_ENVIRONMENT_DEACTIVATED",
        entityType: "DemoEnvironment",
        entityId: input.id,
      },
    });
    return true;
  });
  return result ? { kind: "success", id: input.id } : { kind: "not_found" };
}

export async function saveDemoDurationOptions(
  input: z.infer<typeof demoDurationOptionsSchema>,
  updatedById: string,
): Promise<{ kind: "success" | "invalid" }> {
  const { durations } = input;
  const valid = demoDurationOptionsSchema.safeParse({ durations });
  if (!valid.success) return { kind: "invalid" };
  await db.$transaction(async (tx) => {
    await tx.systemSetting.upsert({
      where: { key: DEMO_DURATION_SETTING_KEY },
      create: { key: DEMO_DURATION_SETTING_KEY, value: durations },
      update: { value: durations },
    });
    await tx.activityLog.create({
      data: {
        userId: updatedById,
        action: "DEMO_DURATION_OPTIONS_UPDATED",
        entityType: "SystemSetting",
        entityId: DEMO_DURATION_SETTING_KEY,
        metadata: { durations },
      },
    });
  });
  return { kind: "success" };
}

export async function acknowledgeDemoIsolation(updatedById: string) {
  await db.$transaction(async (tx) => {
    await tx.systemSetting.upsert({
      where: { key: DEMO_ISOLATION_SETTING_KEY },
      create: { key: DEMO_ISOLATION_SETTING_KEY, value: true },
      update: { value: true },
    });
    await tx.activityLog.create({
      data: {
        userId: updatedById,
        action: "DEMO_ISOLATION_ACKNOWLEDGED",
        entityType: "SystemSetting",
        entityId: DEMO_ISOLATION_SETTING_KEY,
      },
    });
  });
}

export async function getPartnerDemoLeadOptions() {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return [];
  return db.schoolLead.findMany({
    where: {
      assignedPartnerId: user.salesPartner.id,
      archivedAt: null,
      contactOptOutAt: null,
      status: { notIn: ["CLOSED_WON", "CLOSED_LOST"] },
    },
    select: {
      id: true,
      schoolName: true,
      city: true,
      status: true,
      contactPersonName: true,
      studentCount: true,
    },
    orderBy: [{ lastActivityAt: "desc" }, { schoolName: "asc" }],
    take: 200,
  });
}

const DEMO_SELECT = {
  id: true,
  bookingCode: true,
  leadId: true,
  demoType: true,
  scheduledAt: true,
  durationMinutes: true,
  contactPerson: true,
  meetingUrl: true,
  meetingLocation: true,
  notes: true,
  status: true,
  outcome: true,
  completedAt: true,
  cancelledAt: true,
  cancellationReason: true,
  updatedAt: true,
  lead: {
    select: {
      schoolName: true,
      city: true,
      contactPersonName: true,
      contactOptOutAt: true,
      archivedAt: true,
      assignedPartnerId: true,
    },
  },
  history: {
    select: {
      action: true,
      previousScheduledAt: true,
      newScheduledAt: true,
      previousStatus: true,
      newStatus: true,
      notes: true,
      createdAt: true,
      performedBy: { select: { fullName: true } },
    },
    orderBy: { createdAt: "desc" },
  },
} satisfies Prisma.DemoBookingSelect;

export async function getPartnerDemos(filter: DemoFilter): Promise<{
  bookings: Prisma.DemoBookingGetPayload<{ select: typeof DEMO_SELECT }>[];
  filter: DemoFilter;
  timeZone: string;
  businessDate: string;
  summary: {
    today: number;
    upcoming: number;
    completed: number;
    cancelled: number;
  };
}> {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) {
    return {
      bookings: [],
      filter,
      timeZone: DEFAULT_BUSINESS_TIMEZONE,
      businessDate: getDateInTimeZone(new Date(), DEFAULT_BUSINESS_TIMEZONE),
      summary: { today: 0, upcoming: 0, completed: 0, cancelled: 0 },
    };
  }
  const now = new Date();
  const timeZone = await getBusinessTimezone();
  const businessDate = getDateInTimeZone(now, timeZone);
  const { start, end } = getBusinessDayRange(businessDate, timeZone);
  const ownerWhere: Prisma.DemoBookingWhereInput = {
    partnerId: user.salesPartner.id,
    lead: {
      assignedPartnerId: user.salesPartner.id,
      archivedAt: null,
    },
  };
  const [today, upcoming, completed, cancelled, bookings] = await Promise.all([
    db.demoBooking.count({
      where: {
        ...ownerWhere,
        status: "SCHEDULED",
        scheduledAt: { gte: start, lt: end },
      },
    }),
    db.demoBooking.count({
      where: {
        ...ownerWhere,
        status: "SCHEDULED",
        scheduledAt: { gte: end },
      },
    }),
    db.demoBooking.count({
      where: {
        ...ownerWhere,
        status: { in: ["COMPLETED", "NO_SHOW"] },
      },
    }),
    db.demoBooking.count({
      where: { ...ownerWhere, status: "CANCELLED" },
    }),
    db.demoBooking.findMany({
      where: {
        ...ownerWhere,
        ...(filter === "TODAY"
          ? { status: "SCHEDULED", scheduledAt: { gte: start, lt: end } }
          : filter === "UPCOMING"
            ? { status: "SCHEDULED", scheduledAt: { gte: now } }
            : filter === "COMPLETED"
              ? { status: { in: ["COMPLETED", "NO_SHOW"] } }
              : { status: "CANCELLED" }),
      },
      select: DEMO_SELECT,
      orderBy: [{ scheduledAt: filter === "COMPLETED" ? "desc" : "asc" }],
      take: 100,
    }),
  ]);
  return {
    bookings,
    filter,
    timeZone,
    businessDate,
    summary: { today, upcoming, completed, cancelled },
  };
}

export async function getPartnerDemoForLead(leadId: string) {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return null;
  const lead = await db.schoolLead.findFirst({
    where: {
      id: leadId,
      assignedPartnerId: user.salesPartner.id,
      archivedAt: null,
    },
    select: {
      id: true,
      schoolName: true,
      city: true,
      address: true,
      contactPersonName: true,
      studentCount: true,
      status: true,
      contactOptOutAt: true,
      archivedAt: true,
      demoBookings: {
        select: DEMO_SELECT,
        orderBy: { scheduledAt: "desc" },
        take: 50,
      },
    },
  });
  return lead;
}

async function validateSchedule(
  client: Prisma.TransactionClient,
  partnerId: string,
  scheduledAt: Date,
  durationMinutes: number,
  excludeBookingId?: string,
) {
  const durationSetting = await client.systemSetting.findUnique({
    where: { key: DEMO_DURATION_SETTING_KEY },
    select: { value: true },
  });
  if (
    !getDemoDurationsFromSetting(durationSetting?.value).includes(
      durationMinutes,
    )
  ) {
    return "invalid_duration" as const;
  }
  if (scheduledAt <= new Date()) return "invalid_date" as const;
  const searchStart = new Date(
    scheduledAt.getTime() - MAX_DEMO_DURATION_MINUTES * 60_000,
  );
  const searchEnd = new Date(scheduledAt.getTime() + durationMinutes * 60_000);
  const existing = await client.demoBooking.findMany({
    where: {
      partnerId,
      status: "SCHEDULED",
      scheduledAt: { gte: searchStart, lt: searchEnd },
      ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
      lead: { assignedPartnerId: partnerId },
    },
    select: { id: true, scheduledAt: true, durationMinutes: true },
  });
  const scheduledEnd = scheduledAt.getTime() + durationMinutes * 60_000;
  const overlaps = existing.some((booking) => {
    const existingStart = booking.scheduledAt.getTime();
    const existingEnd = existingStart + booking.durationMinutes * 60_000;
    return scheduledAt.getTime() < existingEnd && existingStart < scheduledEnd;
  });
  return overlaps ? ("overlap" as const) : null;
}

async function updateLeadStatus(
  tx: Prisma.TransactionClient,
  leadId: string,
  partnerId: string,
  userId: string,
  current: LeadStatus,
  next: LeadStatus | null,
  now: Date,
  description: string,
  activityType:
    | "DEMO_BOOKING_SCHEDULED"
    | "DEMO_BOOKING_COMPLETED"
    | "DEMO_BOOKING_CANCELLED"
    | "DEMO_BOOKING_RESCHEDULED",
  metadata: Prisma.InputJsonValue,
) {
  const update = await tx.schoolLead.updateMany({
    where: {
      id: leadId,
      assignedPartnerId: partnerId,
      status: current,
      archivedAt: null,
    },
    data: { status: next ?? current, updatedAt: now, lastActivityAt: now },
  });
  if (update.count !== 1) throw new DemoMutationConflictError();
  await recordLeadActivity(tx, {
    leadId,
    performedById: userId,
    activityType,
    description,
    previousStatus: next && next !== current ? current : null,
    newStatus: next && next !== current ? next : null,
    metadata,
    at: now,
  });
}

export async function createPartnerDemo(
  input: DemoBookingInput,
  userId: string,
  partnerId: string,
): Promise<DemoMutationResult> {
  const now = new Date();
  return runDemoTransaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${partnerId}))`;
    const existing = await tx.demoBooking.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      select: { id: true },
    });
    if (existing)
      return { kind: "duplicate_submission", bookingId: existing.id };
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
    const nextStatus = getLeadStatusAfterDemoSchedule(lead.status);
    if (!nextStatus) return { kind: "invalid_lead_state" };
    const timeZone = await getBusinessTimezone(tx);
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
    const validation = await validateSchedule(
      tx,
      partnerId,
      scheduledAt,
      input.durationMinutes,
    );
    if (validation) return { kind: validation };
    const sequence = await tx.$queryRaw<{ value: bigint }[]>`
      SELECT nextval('demo_booking_code_seq') AS value
    `;
    const bookingCode = `DEMO-${now.getUTCFullYear()}-${sequence[0].value
      .toString()
      .padStart(6, "0")}`;
    const booking = await tx.demoBooking.create({
      data: {
        bookingCode,
        leadId: lead.id,
        partnerId,
        createdById: userId,
        demoType: input.demoType as DemoType,
        scheduledAt,
        durationMinutes: input.durationMinutes,
        contactPerson: input.contactPerson,
        meetingUrl: input.meetingUrl || null,
        meetingLocation: input.meetingLocation,
        notes: input.notes,
        idempotencyKey: input.idempotencyKey,
        createdAt: now,
      },
      select: { id: true },
    });
    await tx.demoBookingHistory.create({
      data: {
        bookingId: booking.id,
        performedById: userId,
        action: "SCHEDULED",
        newScheduledAt: scheduledAt,
        newStatus: "SCHEDULED",
        notes: input.notes,
        createdAt: now,
      },
    });
    await tx.followUp.create({
      data: {
        leadId: lead.id,
        partnerId,
        createdById: userId,
        demoBookingId: booking.id,
        title: `Demo with ${lead.schoolName}`,
        followUpType: "DEMO_DISCUSSION",
        scheduledAt,
        notes: input.notes,
        idempotencyKey: `demo-booking-${booking.id}`,
        createdAt: now,
      },
    });
    await tx.followUpHistory.create({
      data: {
        followUpId: (
          await tx.followUp.findUniqueOrThrow({
            where: { demoBookingId: booking.id },
            select: { id: true },
          })
        ).id,
        performedById: userId,
        action: "SCHEDULED",
        newScheduledAt: scheduledAt,
        newStatus: "PENDING",
        createdAt: now,
      },
    });
    await updateLeadStatus(
      tx,
      lead.id,
      partnerId,
      userId,
      lead.status,
      nextStatus,
      now,
      `Scheduled a ${input.demoType.toLowerCase().replaceAll("_", " ")} for ${input.scheduledDate} ${input.scheduledTime} (${timeZone}).`,
      "DEMO_BOOKING_SCHEDULED",
      {
        bookingId: booking.id,
        bookingCode,
        scheduledAt: scheduledAt.toISOString(),
      },
    );
    await dispatchNotification(
      {
        recipientUserId: userId,
        notificationType: "DEMO_SCHEDULED",
        title: "Demo scheduled",
        message: `Product demonstration for ${lead.schoolName} scheduled for ${input.scheduledDate} ${input.scheduledTime} (${timeZone}).`,
        entityType: "DemoBooking",
        entityId: booking.id,
        actionUrl: "/partner/leads/demos",
        priority: "NORMAL",
        dedupeKey: `demo-scheduled:${booking.id}`,
      },
      tx,
    );
    return { kind: "success", bookingId: booking.id };
  });
}

export async function reschedulePartnerDemo(
  input: DemoRescheduleInput,
  userId: string,
  partnerId: string,
): Promise<DemoMutationResult> {
  const now = new Date();
  return runDemoTransaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${partnerId}))`;
    const booking = await tx.demoBooking.findFirst({
      where: {
        id: input.bookingId,
        partnerId,
        lead: { assignedPartnerId: partnerId, archivedAt: null },
      },
      select: {
        id: true,
        leadId: true,
        scheduledAt: true,
        durationMinutes: true,
        status: true,
        updatedAt: true,
        lead: { select: { schoolName: true, status: true } },
      },
    });
    if (!booking) return { kind: "not_found" };
    if (booking.status !== "SCHEDULED")
      return booking.status === "CANCELLED"
        ? { kind: "already_cancelled" }
        : { kind: "already_completed" };
    if (booking.updatedAt.toISOString() !== input.expectedUpdatedAt)
      return { kind: "conflict" };
    const timeZone = await getBusinessTimezone(tx);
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
    const validation = await validateSchedule(
      tx,
      partnerId,
      scheduledAt,
      input.durationMinutes,
      booking.id,
    );
    if (validation) return { kind: validation };
    const update = await tx.demoBooking.updateMany({
      where: {
        id: booking.id,
        status: "SCHEDULED",
        updatedAt: booking.updatedAt,
      },
      data: {
        scheduledAt,
        durationMinutes: input.durationMinutes,
        updatedAt: now,
      },
    });
    if (update.count !== 1) return { kind: "conflict" };
    await tx.demoBookingHistory.create({
      data: {
        bookingId: booking.id,
        performedById: userId,
        action: "RESCHEDULED",
        previousScheduledAt: booking.scheduledAt,
        newScheduledAt: scheduledAt,
        previousStatus: "SCHEDULED",
        newStatus: "SCHEDULED",
        notes: input.notes,
        createdAt: now,
      },
    });
    const followUp = await tx.followUp.findUnique({
      where: { demoBookingId: booking.id },
      select: { id: true, scheduledAt: true, status: true, updatedAt: true },
    });
    if (followUp && followUp.status !== "CANCELLED") {
      await tx.followUp.update({
        where: { id: followUp.id },
        data: {
          scheduledAt,
          notes: input.notes,
          status: "PENDING",
          completedAt: null,
          completedById: null,
          cancelledAt: null,
          cancellationReason: null,
          updatedAt: now,
        },
      });
      await tx.followUpHistory.create({
        data: {
          followUpId: followUp.id,
          performedById: userId,
          action: "RESCHEDULED",
          previousScheduledAt: followUp.scheduledAt,
          newScheduledAt: scheduledAt,
          previousStatus: followUp.status,
          newStatus: "PENDING",
          reason: input.notes,
          createdAt: now,
        },
      });
    }
    await updateLeadStatus(
      tx,
      booking.leadId,
      partnerId,
      userId,
      booking.lead.status,
      booking.lead.status,
      now,
      `Rescheduled demo ${booking.id} to ${input.scheduledDate} ${input.scheduledTime} (${timeZone}).`,
      "DEMO_BOOKING_RESCHEDULED",
      {
        bookingId: booking.id,
        previousScheduledAt: booking.scheduledAt.toISOString(),
        scheduledAt: scheduledAt.toISOString(),
      },
    );
    return { kind: "success", bookingId: booking.id };
  });
}

export async function cancelPartnerDemo(
  input: DemoCancelInput,
  userId: string,
  partnerId: string,
): Promise<DemoMutationResult> {
  const now = new Date();
  return runDemoTransaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${partnerId}))`;
    const booking = await tx.demoBooking.findFirst({
      where: {
        id: input.bookingId,
        partnerId,
        lead: { assignedPartnerId: partnerId, archivedAt: null },
      },
      select: {
        id: true,
        leadId: true,
        scheduledAt: true,
        status: true,
        updatedAt: true,
        lead: { select: { status: true, schoolName: true } },
      },
    });
    if (!booking) return { kind: "not_found" };
    if (booking.status !== "SCHEDULED")
      return booking.status === "CANCELLED"
        ? { kind: "already_cancelled" }
        : { kind: "already_completed" };
    if (booking.updatedAt.toISOString() !== input.expectedUpdatedAt)
      return { kind: "conflict" };
    const update = await tx.demoBooking.updateMany({
      where: {
        id: booking.id,
        status: "SCHEDULED",
        updatedAt: booking.updatedAt,
      },
      data: {
        status: "CANCELLED",
        cancelledAt: now,
        cancellationReason: input.reason,
        updatedAt: now,
      },
    });
    if (update.count !== 1) return { kind: "conflict" };
    await tx.demoBookingHistory.create({
      data: {
        bookingId: booking.id,
        performedById: userId,
        action: "CANCELLED",
        previousScheduledAt: booking.scheduledAt,
        previousStatus: "SCHEDULED",
        newStatus: "CANCELLED",
        notes: input.reason,
        createdAt: now,
      },
    });
    const followUp = await tx.followUp.findUnique({
      where: { demoBookingId: booking.id },
      select: { id: true, scheduledAt: true, status: true },
    });
    if (followUp?.status === "PENDING") {
      await tx.followUp.update({
        where: { id: followUp.id },
        data: {
          status: "CANCELLED",
          cancelledAt: now,
          cancellationReason: input.reason ?? "Associated demo was cancelled.",
          updatedAt: now,
        },
      });
      await tx.followUpHistory.create({
        data: {
          followUpId: followUp.id,
          performedById: userId,
          action: "CANCELLED",
          previousScheduledAt: followUp.scheduledAt,
          previousStatus: "PENDING",
          newStatus: "CANCELLED",
          reason: input.reason ?? "Associated demo was cancelled.",
          createdAt: now,
        },
      });
    }
    const hasAnotherScheduledDemo = Boolean(
      await tx.demoBooking.findFirst({
        where: {
          leadId: booking.leadId,
          partnerId,
          status: "SCHEDULED",
          id: { not: booking.id },
        },
        select: { id: true },
      }),
    );
    const nextStatus = getLeadStatusAfterDemoCancellation(
      booking.lead.status,
      hasAnotherScheduledDemo,
    );
    await updateLeadStatus(
      tx,
      booking.leadId,
      partnerId,
      userId,
      booking.lead.status,
      nextStatus,
      now,
      `Cancelled demo for ${booking.lead.schoolName}.`,
      "DEMO_BOOKING_CANCELLED",
      { bookingId: booking.id, reason: input.reason ?? null },
    );
    return { kind: "success", bookingId: booking.id };
  });
}

export async function completePartnerDemo(
  input: DemoCompleteInput,
  userId: string,
  partnerId: string,
): Promise<DemoMutationResult> {
  const now = new Date();
  return runDemoTransaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${partnerId}))`;
    const booking = await tx.demoBooking.findFirst({
      where: {
        id: input.bookingId,
        partnerId,
        lead: { assignedPartnerId: partnerId, archivedAt: null },
      },
      select: {
        id: true,
        leadId: true,
        scheduledAt: true,
        status: true,
        updatedAt: true,
        lead: {
          select: { schoolName: true, status: true, contactOptOutAt: true },
        },
      },
    });
    if (!booking) return { kind: "not_found" };
    if (booking.status !== "SCHEDULED")
      return booking.status === "CANCELLED"
        ? { kind: "already_cancelled" }
        : { kind: "already_completed" };
    if (booking.updatedAt.toISOString() !== input.expectedUpdatedAt)
      return { kind: "conflict" };
    let followUpAt: Date | null = null;
    if (input.scheduleFollowUp) {
      const timeZone = await getBusinessTimezone(tx);
      try {
        followUpAt = dateTimeInTimeZoneToUtc(
          input.followUpDate!,
          input.followUpTime!,
          timeZone,
        );
      } catch {
        return { kind: "invalid_date" };
      }
      if (followUpAt <= now) return { kind: "invalid_date" };
      if (booking.lead.contactOptOutAt) return { kind: "opted_out" };
    }
    const status: DemoBookingStatus =
      input.outcome === "NO_SHOW" ? "NO_SHOW" : "COMPLETED";
    const update = await tx.demoBooking.updateMany({
      where: {
        id: booking.id,
        status: "SCHEDULED",
        updatedAt: booking.updatedAt,
      },
      data: {
        status,
        completedAt: now,
        outcome: input.outcome as DemoOutcome,
        updatedAt: now,
      },
    });
    if (update.count !== 1) return { kind: "conflict" };
    await tx.demoBookingHistory.create({
      data: {
        bookingId: booking.id,
        performedById: userId,
        action:
          input.outcome === "NO_SHOW"
            ? DemoBookingHistoryAction.NO_SHOW
            : DemoBookingHistoryAction.COMPLETED,
        previousScheduledAt: booking.scheduledAt,
        previousStatus: "SCHEDULED",
        newStatus: status,
        notes: input.notes,
        createdAt: now,
      },
    });
    const linkedFollowUp = await tx.followUp.findUnique({
      where: { demoBookingId: booking.id },
      select: { id: true, scheduledAt: true, status: true },
    });
    if (linkedFollowUp?.status === "PENDING") {
      await tx.followUp.update({
        where: { id: linkedFollowUp.id },
        data: {
          status: "COMPLETED",
          completedAt: now,
          completedById: userId,
          updatedAt: now,
        },
      });
      await tx.followUpHistory.create({
        data: {
          followUpId: linkedFollowUp.id,
          performedById: userId,
          action: "COMPLETED",
          previousScheduledAt: linkedFollowUp.scheduledAt,
          previousStatus: "PENDING",
          newStatus: "COMPLETED",
          reason: input.notes,
          createdAt: now,
        },
      });
    }
    const hasAnotherScheduledDemo = Boolean(
      await tx.demoBooking.findFirst({
        where: {
          leadId: booking.leadId,
          partnerId,
          status: "SCHEDULED",
          id: { not: booking.id },
        },
        select: { id: true },
      }),
    );
    const nextStatus = getLeadStatusAfterDemoCompletion(
      booking.lead.status,
      input.outcome,
      hasAnotherScheduledDemo,
      input.confirmNotInterested,
    );
    await updateLeadStatus(
      tx,
      booking.leadId,
      partnerId,
      userId,
      booking.lead.status,
      nextStatus,
      now,
      `Recorded demo outcome: ${input.outcome.toLowerCase().replaceAll("_", " ")}.`,
      "DEMO_BOOKING_COMPLETED",
      {
        bookingId: booking.id,
        outcome: input.outcome,
        notes: input.notes ?? null,
      },
    );
    if (followUpAt) {
      const followUpType = input.followUpType as FollowUpType;
      const followUp = await tx.followUp.create({
        data: {
          leadId: booking.leadId,
          partnerId,
          createdById: userId,
          title: `${followUpType.toLowerCase().replaceAll("_", " ")} follow-up with ${booking.lead.schoolName}`,
          followUpType,
          scheduledAt: followUpAt,
          notes: input.followUpNotes,
          idempotencyKey: `demo-outcome-${booking.id}`,
          createdAt: now,
        },
        select: { id: true },
      });
      await tx.followUpHistory.create({
        data: {
          followUpId: followUp.id,
          performedById: userId,
          action: "SCHEDULED",
          newScheduledAt: followUpAt,
          newStatus: "PENDING",
          createdAt: now,
        },
      });
      await recordLeadActivity(tx, {
        leadId: booking.leadId,
        performedById: userId,
        activityType: "FOLLOW_UP_SCHEDULED",
        description: `Scheduled a follow-up after demo: ${followUpType.toLowerCase().replaceAll("_", " ")}.`,
        metadata: {
          followUpId: followUp.id,
          scheduledAt: followUpAt.toISOString(),
          sourceDemoId: booking.id,
        },
        at: now,
      });
    }
    return { kind: "success", bookingId: booking.id };
  });
}

export async function getPartnerDemoForCalendar(bookingId: string) {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return null;
  return db.demoBooking.findFirst({
    where: {
      id: bookingId,
      partnerId: user.salesPartner.id,
      lead: { assignedPartnerId: user.salesPartner.id, archivedAt: null },
    },
    select: {
      id: true,
      bookingCode: true,
      demoType: true,
      scheduledAt: true,
      durationMinutes: true,
      meetingUrl: true,
      meetingLocation: true,
      status: true,
      lead: { select: { schoolName: true, city: true } },
    },
  });
}

export async function updateDemoDurationOptions(
  input: z.infer<typeof demoDurationOptionsSchema>,
  updatedById: string,
) {
  return saveDemoDurationOptions(input, updatedById);
}
