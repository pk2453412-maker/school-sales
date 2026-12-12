import "server-only";
import type { CallOutcome, Prisma } from "@prisma/client";
import { CALL_OUTCOME_LABELS } from "@/features/calling/call.constants";
import {
  addCalendarDays,
  dateTimeInTimeZoneToUtc,
  getBusinessDayRange,
  getDateInTimeZone,
} from "@/features/follow-ups/date.utils";
import { recordLeadActivity } from "@/features/leads/services/activity.service";
import {
  cancelPendingFollowUps,
  getBusinessTimezone,
} from "@/features/follow-ups/services/follow-up.service";
import { getCallOutcomeLeadStatus } from "@/features/pipeline/pipeline.rules";
import {
  DEFAULT_BUSINESS_TIMEZONE,
  resolveBusinessTimezone,
} from "@/features/dashboard/dashboard.utils";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/permissions";

export class CallTransactionConflict extends Error {}

type CallResultInput = {
  leadId: string;
  outcome: CallOutcome;
  callDirection: "INBOUND" | "OUTBOUND";
  contactNumber: "primary" | "alternate";
  notes?: string;
  scheduleFollowUp: boolean;
  followUpDate?: string;
  followUpTime?: string;
  followUpType: Prisma.FollowUpCreateInput["followUpType"];
  followUpNotes?: string;
  confirmNotInterested: boolean;
  markDoNotContact: boolean;
  followUpId?: string;
  idempotencyKey: string;
};

export type CallMutationResult =
  | { kind: "success"; callId: string; followUpId?: string }
  | { kind: "duplicate_submission" }
  | { kind: "not_found" }
  | { kind: "opted_out" }
  | { kind: "invalid_contact_number" }
  | { kind: "invalid_lead_state" }
  | { kind: "invalid_date" }
  | { kind: "conflict" }
  | { kind: "invalid_follow_up" };

export async function logPartnerCallResult(
  input: CallResultInput,
  userId: string,
  partnerId: string,
): Promise<CallMutationResult> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const existing = await tx.callLog.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      select: { id: true },
    });
    if (existing) return { kind: "duplicate_submission" };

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
        updatedAt: true,
        primaryPhone: true,
        alternatePhone: true,
        phoneNeedsVerification: true,
        contactOptOutAt: true,
      },
    });
    if (!lead) return { kind: "not_found" };
    if (lead.status === "CLOSED_WON") return { kind: "invalid_lead_state" };
    if (lead.contactOptOutAt && input.callDirection === "OUTBOUND") {
      return { kind: "opted_out" };
    }
    if (input.contactNumber === "alternate" && !lead.alternatePhone) {
      return { kind: "invalid_contact_number" };
    }
    if (input.markDoNotContact && input.scheduleFollowUp) {
      return { kind: "invalid_lead_state" };
    }

    const targetFollowUp = input.followUpId
      ? await tx.followUp.findFirst({
          where: {
            id: input.followUpId,
            leadId: lead.id,
            partnerId,
            status: "PENDING",
            followUpType: "CALL",
          },
          select: {
            id: true,
            title: true,
            scheduledAt: true,
            updatedAt: true,
          },
        })
      : null;
    if (input.followUpId && !targetFollowUp)
      return { kind: "invalid_follow_up" };

    let scheduledAt: Date | undefined;
    if (input.scheduleFollowUp) {
      if (!input.followUpDate || !input.followUpTime)
        return { kind: "invalid_date" };
      if (
        input.markDoNotContact ||
        input.confirmNotInterested ||
        lead.contactOptOutAt ||
        lead.status === "CLOSED_LOST"
      )
        return { kind: "invalid_lead_state" };
      const setting = await tx.systemSetting.findUnique({
        where: { key: "business.timezone" },
        select: { value: true },
      });
      const timeZone =
        resolveBusinessTimezone(setting?.value) ?? DEFAULT_BUSINESS_TIMEZONE;
      try {
        scheduledAt = dateTimeInTimeZoneToUtc(
          input.followUpDate,
          input.followUpTime,
          timeZone,
        );
      } catch {
        return { kind: "invalid_date" };
      }
      if (scheduledAt <= now) return { kind: "invalid_date" };
    }

    const nextStatus = getCallOutcomeLeadStatus(
      lead.status,
      input.outcome,
      input.confirmNotInterested,
    );
    const contactNumber =
      input.contactNumber === "alternate" && lead.alternatePhone
        ? lead.alternatePhone
        : lead.primaryPhone;
    const updatedLead = await tx.schoolLead.updateMany({
      where: {
        id: lead.id,
        assignedPartnerId: partnerId,
        archivedAt: null,
        updatedAt: lead.updatedAt,
      },
      data: {
        lastActivityAt: now,
        ...(nextStatus ? { status: nextStatus } : {}),
        ...(input.outcome === "WRONG_NUMBER"
          ? { phoneNeedsVerification: true }
          : {}),
        ...(input.markDoNotContact ? { contactOptOutAt: now } : {}),
      },
    });
    if (updatedLead.count !== 1) return { kind: "conflict" };

    const call = await tx.callLog.create({
      data: {
        leadId: lead.id,
        partnerId,
        performedById: userId,
        callOutcome: input.outcome,
        callDirection: input.callDirection,
        contactNumber,
        notes: input.notes,
        idempotencyKey: input.idempotencyKey,
        occurredAt: now,
        createdAt: now,
      },
      select: { id: true },
    });

    if (nextStatus) {
      await recordLeadActivity(tx, {
        leadId: lead.id,
        performedById: userId,
        activityType: "STATUS_CHANGED",
        description: `Call outcome moved this lead to ${nextStatus.toLowerCase().replaceAll("_", " ")}.`,
        previousStatus: lead.status,
        newStatus: nextStatus,
        at: now,
      });
    }

    const optedOut = input.markDoNotContact;
    const description =
      input.outcome === "DEMO_REQUESTED"
        ? "Reported a demo request during a call."
        : `${input.callDirection === "INBOUND" ? "Reported an inbound call" : "Reported an outbound call"}: ${CALL_OUTCOME_LABELS[input.outcome]}.`;
    await recordLeadActivity(tx, {
      leadId: lead.id,
      performedById: userId,
      activityType:
        input.outcome === "DEMO_REQUESTED" ? "DEMO_REQUESTED" : "CALL_LOGGED",
      description: optedOut
        ? `${description} School requested no further contact.`
        : input.outcome === "WRONG_NUMBER"
          ? `${description} Number needs verification.`
          : description,
      metadata: {
        callId: call.id,
        outcome: input.outcome,
        callDirection: input.callDirection,
        notes: input.notes ?? null,
        optedOut,
        phoneNeedsVerification:
          input.outcome === "WRONG_NUMBER" || lead.phoneNeedsVerification,
      },
      at: now,
    });

    let completedFollowUpId: string | undefined;
    if (targetFollowUp) {
      const completed = await tx.followUp.updateMany({
        where: {
          id: targetFollowUp.id,
          partnerId,
          status: "PENDING",
          updatedAt: targetFollowUp.updatedAt,
        },
        data: {
          status: "COMPLETED",
          completedAt: now,
          completedById: userId,
        },
      });
      if (completed.count !== 1) throw new CallTransactionConflict();
      await tx.followUpHistory.create({
        data: {
          followUpId: targetFollowUp.id,
          performedById: userId,
          action: "COMPLETED",
          previousScheduledAt: targetFollowUp.scheduledAt,
          previousStatus: "PENDING",
          newStatus: "COMPLETED",
          reason: input.notes,
          createdAt: now,
        },
      });
      await recordLeadActivity(tx, {
        leadId: lead.id,
        performedById: userId,
        activityType: "FOLLOW_UP_COMPLETED",
        description: `Completed calling follow-up: ${targetFollowUp.title}`,
        at: now,
      });
      completedFollowUpId = targetFollowUp.id;
    }

    let createdFollowUpId: string | undefined;
    if (scheduledAt) {
      const followUp = await tx.followUp.create({
        data: {
          leadId: lead.id,
          partnerId,
          createdById: userId,
          title: `Call back: ${lead.schoolName}`,
          followUpType: input.followUpType,
          scheduledAt,
          notes: input.followUpNotes,
          idempotencyKey: `call-${input.idempotencyKey}`,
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
        metadata: { title: `Call back: ${lead.schoolName}` },
        at: now,
      });
      createdFollowUpId = followUp.id;
    }

    if (nextStatus === "CLOSED_LOST") {
      await cancelPendingFollowUps(tx, {
        leadId: lead.id,
        partnerId,
        performedById: userId,
        reason: "Lead marked not interested after a reported call.",
        at: now,
      });
    } else if (optedOut) {
      await cancelPendingFollowUps(tx, {
        leadId: lead.id,
        partnerId,
        performedById: userId,
        reason: "School requested no further contact.",
        at: now,
      });
    }

    return {
      kind: "success",
      callId: call.id,
      followUpId: createdFollowUpId ?? completedFollowUpId,
    };
  });
}

const CALL_HISTORY_PAGE_SIZE = 20;

export async function getPartnerCallHistory(params: {
  page?: string | string[];
  range?: string | string[];
  outcome?: string | string[];
  q?: string | string[];
}) {
  const user = await requireUser("SALES_PARTNER");
  const partnerId = user.salesPartner?.id;
  if (!partnerId) throw new Error("Sales partner profile is missing.");

  const first = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value[0] : value;
  const rawPage = Number(first(params.page));
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const rangeValue = first(params.range);
  const range =
    rangeValue === "7d" || rangeValue === "30d" ? rangeValue : "today";
  const outcomeValue = first(params.outcome);
  const outcomes = [
    "INTERESTED",
    "NOT_INTERESTED",
    "NO_ANSWER",
    "CALL_BACK_LATER",
    "DEMO_REQUESTED",
    "WRONG_NUMBER",
    "BUSY",
    "CONNECTED",
    "OTHER",
  ] as const;
  const outcome = outcomes.find((candidate) => candidate === outcomeValue);
  const query = (first(params.q) ?? "").trim().slice(0, 100);
  const timeZone = await getBusinessTimezone();
  const now = new Date();
  const today = getDateInTimeZone(now, timeZone);
  const rangeDays = range === "today" ? 0 : range === "7d" ? 7 : 30;
  const firstDate =
    rangeDays > 0 ? addCalendarDays(today, -(rangeDays - 1)) : today;
  const { start: effectiveStart } = getBusinessDayRange(firstDate, timeZone);

  const where: Prisma.CallLogWhereInput = {
    partnerId,
    occurredAt: { gte: effectiveStart, lte: now },
    ...(outcome ? { callOutcome: outcome } : {}),
    ...(query
      ? {
          lead: {
            assignedPartnerId: partnerId,
            OR: [
              { schoolName: { contains: query, mode: "insensitive" } },
              { leadCode: { contains: query, mode: "insensitive" } },
              { city: { contains: query, mode: "insensitive" } },
            ],
          },
        }
      : { lead: { assignedPartnerId: partnerId } }),
  };
  const total = await db.callLog.count({ where });
  const pageCount = Math.max(Math.ceil(total / CALL_HISTORY_PAGE_SIZE), 1);
  const currentPage = Math.min(page, pageCount);
  const callLogs = await db.callLog.findMany({
    where,
    select: {
      id: true,
      callOutcome: true,
      callDirection: true,
      contactNumber: true,
      notes: true,
      occurredAt: true,
      lead: {
        select: {
          id: true,
          leadCode: true,
          schoolName: true,
          city: true,
          contactOptOutAt: true,
        },
      },
    },
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
    skip: (currentPage - 1) * CALL_HISTORY_PAGE_SIZE,
    take: CALL_HISTORY_PAGE_SIZE,
  });
  return {
    callLogs,
    filter: { range, outcome, query },
    page: currentPage,
    pageCount,
    total,
    timeZone,
  };
}

export async function logPartnerCommunication(
  input: {
    leadId: string;
    communicationType: "WHATSAPP" | "EMAIL" | "IN_PERSON";
    communicationOutcome:
      | "CONVERSATION_REPORTED"
      | "NO_RESPONSE"
      | "MESSAGE_SENT"
      | "OPTED_OUT"
      | "OTHER";
    notes?: string;
    idempotencyKey: string;
  },
  userId: string,
  partnerId: string,
) {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const existing = await tx.communicationLog.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      select: { id: true },
    });
    if (existing) return { kind: "duplicate_submission" as const };

    const lead = await tx.schoolLead.findFirst({
      where: {
        id: input.leadId,
        assignedPartnerId: partnerId,
        archivedAt: null,
      },
      select: {
        id: true,
        schoolName: true,
        updatedAt: true,
        contactOptOutAt: true,
      },
    });
    if (!lead) return { kind: "not_found" as const };

    const optedOut = input.communicationOutcome === "OPTED_OUT";
    if (lead.contactOptOutAt && !optedOut) {
      return { kind: "opted_out" as const };
    }
    const updated = await tx.schoolLead.updateMany({
      where: {
        id: lead.id,
        assignedPartnerId: partnerId,
        archivedAt: null,
        updatedAt: lead.updatedAt,
      },
      data: {
        lastActivityAt: now,
        ...(optedOut ? { contactOptOutAt: now } : {}),
      },
    });
    if (updated.count !== 1) return { kind: "conflict" as const };

    const communication = await tx.communicationLog.create({
      data: {
        leadId: lead.id,
        partnerId,
        performedById: userId,
        communicationType: input.communicationType,
        communicationOutcome: input.communicationOutcome,
        notes: input.notes,
        idempotencyKey: input.idempotencyKey,
        occurredAt: now,
        createdAt: now,
      },
      select: { id: true },
    });
    await recordLeadActivity(tx, {
      leadId: lead.id,
      performedById: userId,
      activityType: "COMMUNICATION_REPORTED",
      description: optedOut
        ? `Reported ${input.communicationType.toLowerCase()} contact: school requested no further contact.`
        : `Reported ${input.communicationType.toLowerCase()} contact: ${input.communicationOutcome.toLowerCase().replaceAll("_", " ")}.`,
      metadata: {
        communicationId: communication.id,
        communicationType: input.communicationType,
        communicationOutcome: input.communicationOutcome,
        notes: input.notes ?? null,
      },
      at: now,
    });
    if (optedOut) {
      await cancelPendingFollowUps(tx, {
        leadId: lead.id,
        partnerId,
        performedById: userId,
        reason: "School requested no further contact.",
        at: now,
      });
    }
    return { kind: "success" as const, communicationId: communication.id };
  });
}
