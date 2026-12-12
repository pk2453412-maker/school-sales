import "server-only";
import type { Prisma } from "@prisma/client";
import {
  getBusinessDayRange,
  getDateInTimeZone,
  addCalendarDays,
} from "@/features/follow-ups/date.utils";
import { getBusinessTimezone } from "@/features/follow-ups/services/follow-up.service";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/permissions";

export async function getAdminSalesActivity(params: {
  partnerId?: string;
  range?: string;
}) {
  await requireAdmin();
  const timeZone = await getBusinessTimezone();
  const now = new Date();
  const range =
    params.range === "7d" || params.range === "30d" ? params.range : "today";
  const dayCount = range === "today" ? 1 : range === "7d" ? 7 : 30;
  const today = getDateInTimeZone(now, timeZone);
  const { start } = getBusinessDayRange(
    addCalendarDays(today, -(dayCount - 1)),
    timeZone,
  );
  const partnerId =
    params.partnerId && /^[a-z0-9]{20,30}$/i.test(params.partnerId)
      ? params.partnerId
      : undefined;
  const partnerWhere = partnerId ? { partnerId } : {};
  const [partners, callLogs, followUps, activities] = await Promise.all([
    db.salesPartner.findMany({
      select: {
        id: true,
        partnerCode: true,
        user: { select: { fullName: true } },
      },
      orderBy: { user: { fullName: "asc" } },
      take: 200,
    }),
    db.callLog.findMany({
      where: {
        ...partnerWhere,
        occurredAt: { gte: start, lte: now },
      } satisfies Prisma.CallLogWhereInput,
      select: {
        id: true,
        callOutcome: true,
        callDirection: true,
        occurredAt: true,
        partner: {
          select: {
            user: { select: { fullName: true } },
          },
        },
        lead: {
          select: {
            id: true,
            schoolName: true,
          },
        },
      },
      orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
      take: 50,
    }),
    db.followUp.findMany({
      where: {
        ...partnerWhere,
        OR: [
          {
            status: "PENDING",
            scheduledAt: { lte: new Date(Date.now() + 7 * 86400000) },
          },
          { status: "COMPLETED", completedAt: { gte: start, lte: now } },
        ],
      },
      select: {
        id: true,
        title: true,
        followUpType: true,
        status: true,
        scheduledAt: true,
        completedAt: true,
        partner: {
          select: {
            user: { select: { fullName: true } },
          },
        },
        lead: { select: { id: true, schoolName: true } },
      },
      orderBy: [{ status: "desc" }, { scheduledAt: "asc" }],
      take: 100,
    }),
    db.leadActivity.findMany({
      where: {
        createdAt: { gte: start, lte: now },
        performedBy: {
          role: "SALES_PARTNER",
          ...(partnerId ? { salesPartner: { is: { id: partnerId } } } : {}),
        },
      },
      select: {
        id: true,
        activityType: true,
        description: true,
        previousStatus: true,
        newStatus: true,
        createdAt: true,
        performedBy: { select: { fullName: true } },
        lead: {
          select: {
            id: true,
            leadCode: true,
            schoolName: true,
          },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 50,
    }),
  ]);
  return {
    partners,
    selectedPartnerId: partnerId ?? "",
    range,
    timeZone,
    callLogs,
    followUps,
    activities,
  };
}
