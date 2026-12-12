import {
  AccountStatus,
  AnnouncementAudience,
  AnnouncementPriority,
  PartnerTargetType,
  Prisma,
} from "@prisma/client";
import { db } from "@/lib/db";
import {
  deletePrivateFile,
  inspectUploadedFile,
  readPrivateFile,
  savePrivateFile,
} from "@/lib/storage";
import {
  dispatchNotification,
  notifyActiveAdmins,
} from "@/features/notifications/notification.service";

export async function updatePartnerProfileInfo(
  input: {
    fullName: string;
    phone?: string;
    city?: string;
    district?: string;
    state?: string;
    marketingOptIn?: boolean;
  },
  userId: string,
  partnerId: string,
) {
  const now = new Date();
  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: {
        fullName: input.fullName.trim(),
        phone: input.phone?.trim() || null,
        updatedAt: now,
      },
    });
    await tx.salesPartner.update({
      where: { id: partnerId },
      data: {
        city: input.city?.trim() || null,
        district: input.district?.trim() || null,
        state: input.state?.trim() || null,
        ...(typeof input.marketingOptIn === "boolean"
          ? {
              marketingOptIn: input.marketingOptIn,
              marketingOptInUpdatedAt: now,
            }
          : {}),
        updatedAt: now,
      },
    });
    await tx.activityLog.create({
      data: {
        userId,
        action: "PARTNER_PROFILE_UPDATED",
        entityType: "SalesPartner",
        entityId: partnerId,
        createdAt: now,
      },
    });
  });
}

export async function updatePartnerProfilePhoto(
  file: { bytes: Uint8Array; mimeType: string },
  userId: string,
  partnerId: string,
) {
  const inspected = inspectUploadedFile({
    bytes: file.bytes,
    declaredMimeType: file.mimeType,
    maxBytes: 2 * 1024 * 1024,
    allowedTypes: ["image/jpeg", "image/png", "image/webp"],
  });
  if (!inspected) return { kind: "invalid_image" as const };

  const existing = await db.salesPartner.findUnique({
    where: { id: partnerId },
    select: { profileImage: true },
  });
  const saved = await savePrivateFile({
    bucket: "profile-images",
    bytes: file.bytes,
    extension: inspected.extension,
  });

  await db.salesPartner.update({
    where: { id: partnerId },
    data: { profileImage: saved.storageKey },
  });
  if (existing?.profileImage) {
    await deletePrivateFile("profile-images", existing.profileImage).catch(
      () => undefined,
    );
  }
  await db.activityLog.create({
    data: {
      userId,
      action: "PARTNER_PHOTO_UPDATED",
      entityType: "SalesPartner",
      entityId: partnerId,
    },
  });
  return { kind: "success" as const, storageKey: saved.storageKey };
}

export async function getAuthorizedProfilePhoto(
  partnerId: string,
  actor: { role: "ADMIN" | "SALES_PARTNER"; partnerId?: string },
) {
  if (actor.role !== "ADMIN" && actor.partnerId !== partnerId) return null;
  const partner = await db.salesPartner.findUnique({
    where: { id: partnerId },
    select: { profileImage: true },
  });
  if (!partner?.profileImage) return null;
  const bytes = await readPrivateFile("profile-images", partner.profileImage);
  const ext = partner.profileImage.split(".").pop()?.toLowerCase();
  const mimeType =
    ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  return { bytes, mimeType };
}

export async function getActiveAnnouncementsForPartner(partnerId: string) {
  const now = new Date();
  return db.announcement.findMany({
    where: {
      isPublished: true,
      publishedAt: { lte: now },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      AND: [
        {
          OR: [
            { audience: { in: ["ALL_PARTNERS", "ALL"] } },
            {
              audience: "SELECTED_PARTNERS",
              recipients: { some: { partnerId } },
            },
          ],
        },
      ],
    },
    select: {
      id: true,
      title: true,
      content: true,
      priority: true,
      publishedAt: true,
    },
    orderBy: [{ priority: "desc" }, { publishedAt: "desc" }],
    take: 10,
  });
}

export async function createAnnouncement(
  input: {
    title: string;
    content: string;
    audience: AnnouncementAudience;
    priority: AnnouncementPriority;
    publishedAt: Date;
    expiresAt: Date | null;
    isPublished: boolean;
    recipientPartnerIds: string[];
  },
  adminId: string,
) {
  const announcement = await db.$transaction(async (tx) => {
    const created = await tx.announcement.create({
      data: {
        title: input.title.trim(),
        content: input.content.trim(),
        audience: input.audience,
        priority: input.priority,
        publishedAt: input.publishedAt,
        expiresAt: input.expiresAt,
        isPublished: input.isPublished,
        createdById: adminId,
        recipients:
          input.audience === "SELECTED_PARTNERS" &&
          input.recipientPartnerIds.length
            ? {
                create: input.recipientPartnerIds.map((partnerId) => ({
                  partnerId,
                })),
              }
            : undefined,
      },
      select: { id: true, title: true, content: true, isPublished: true },
    });

    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: "ANNOUNCEMENT_CREATED",
        entityType: "Announcement",
        entityId: created.id,
        metadata: {
          audience: input.audience,
          priority: input.priority,
          isPublished: input.isPublished,
        },
      },
    });

    if (created.isPublished && input.publishedAt <= new Date()) {
      await notifyAnnouncementRecipients(
        tx,
        created.id,
        created.title,
        created.content,
        input.audience,
        input.priority,
        input.recipientPartnerIds,
      );
    }

    return created;
  });
  return announcement.id;
}

async function notifyAnnouncementRecipients(
  tx: Prisma.TransactionClient,
  announcementId: string,
  title: string,
  content: string,
  audience: AnnouncementAudience,
  priority: AnnouncementPriority,
  selectedPartnerIds: string[],
) {
  const notifPriority =
    priority === "URGENT"
      ? "URGENT"
      : priority === "IMPORTANT"
        ? "HIGH"
        : "NORMAL";
  if (audience === "ADMINS" || audience === "ALL") {
    await notifyActiveAdmins(
      {
        notificationType: "NEW_ANNOUNCEMENT",
        title: `Announcement: ${title}`,
        message: content.slice(0, 300),
        entityType: "Announcement",
        entityId: announcementId,
        actionUrl: "/admin/announcements",
        priority: notifPriority,
        dedupeKey: `announcement:${announcementId}`,
      },
      tx,
    );
  }
  if (audience !== "ADMINS") {
    const partners = await tx.salesPartner.findMany({
      where: {
        user: { status: "ACTIVE" },
        ...(audience === "SELECTED_PARTNERS"
          ? { id: { in: selectedPartnerIds } }
          : {}),
      },
      select: { userId: true },
    });
    for (const p of partners) {
      await dispatchNotification(
        {
          recipientUserId: p.userId,
          notificationType: "NEW_ANNOUNCEMENT",
          title: `Announcement: ${title}`,
          message: content.slice(0, 300),
          entityType: "Announcement",
          entityId: announcementId,
          actionUrl: "/partner/dashboard",
          priority: notifPriority,
          dedupeKey: `announcement:${announcementId}:user:${p.userId}`,
          lockScreenSafeSummary: `Announcement: ${title}`,
        },
        tx,
      );
    }
  }
}

export async function updatePartnerAccountStatus(
  partnerId: string,
  nextStatus: AccountStatus,
  reason: string,
  adminId: string,
) {
  const partner = await db.salesPartner.findUnique({
    where: { id: partnerId },
    select: {
      id: true,
      userId: true,
      partnerCode: true,
      user: { select: { status: true } },
    },
  });
  if (!partner) return { kind: "not_found" as const };

  const now = new Date();
  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: partner.userId },
      data: {
        status: nextStatus,
        ...(nextStatus === "SUSPENDED" || nextStatus === "INACTIVE"
          ? { passwordChangedAt: now }
          : {}),
        updatedAt: now,
      },
    });
    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: `PARTNER_ACCOUNT_${nextStatus}`,
        entityType: "SalesPartner",
        entityId: partner.id,
        metadata: {
          partnerCode: partner.partnerCode,
          previousStatus: partner.user.status,
          reason,
        },
        createdAt: now,
      },
    });
  });

  if (nextStatus === "ACTIVE") {
    await dispatchNotification({
      recipientUserId: partner.userId,
      notificationType: "ACCOUNT_SECURITY_NOTICE",
      title: "Account activated",
      message: "Your sales partner account is active.",
      entityType: "SalesPartner",
      entityId: partner.id,
      actionUrl: "/partner/dashboard",
      priority: "HIGH",
      dedupeKey: `partner-activated:${partner.id}:${now.toISOString().slice(0, 16)}`,
    });
  }
  return { kind: "success" as const };
}

export async function assignPartnerTarget(
  input: {
    partnerId: string;
    targetType: PartnerTargetType;
    targetValue: string;
    periodStart: Date;
    periodEnd: Date;
  },
  adminId: string,
) {
  if (input.periodEnd <= input.periodStart) {
    return { kind: "invalid_period" as const };
  }
  const target = await db.partnerTarget.create({
    data: {
      partnerId: input.partnerId,
      targetType: input.targetType,
      targetValue: new Prisma.Decimal(input.targetValue),
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      createdById: adminId,
    },
    select: { id: true },
  });
  await db.activityLog.create({
    data: {
      userId: adminId,
      action: "PARTNER_TARGET_ASSIGNED",
      entityType: "PartnerTarget",
      entityId: target.id,
      metadata: {
        partnerId: input.partnerId,
        targetType: input.targetType,
        targetValue: input.targetValue,
      },
    },
  });
  return { kind: "success" as const, id: target.id };
}

export async function getAdminPartnerDirectory(options: {
  search?: string;
  status?: string;
  territory?: string;
}) {
  const search = options.search?.trim();
  const territory = options.territory?.trim();
  const where: Prisma.SalesPartnerWhereInput = {
    ...(options.status &&
    ["PENDING", "ACTIVE", "SUSPENDED", "INACTIVE"].includes(options.status)
      ? { user: { status: options.status as AccountStatus } }
      : {}),
    ...(territory
      ? {
          OR: [
            { city: { contains: territory, mode: "insensitive" } },
            { district: { contains: territory, mode: "insensitive" } },
            { state: { contains: territory, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(search
      ? {
          OR: [
            { partnerCode: { contains: search, mode: "insensitive" } },
            { user: { fullName: { contains: search, mode: "insensitive" } } },
            { user: { email: { contains: search, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  return db.salesPartner.findMany({
    where,
    select: {
      id: true,
      partnerCode: true,
      city: true,
      district: true,
      state: true,
      joiningDate: true,
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          status: true,
          lastLoginAt: true,
        },
      },
      _count: {
        select: {
          assignedLeads: { where: { archivedAt: null } },
          schoolClients: true,
          commissionTransactions: true,
          supportTickets: {
            where: { status: { in: ["OPEN", "IN_PROGRESS"] } },
          },
        },
      },
    },
    orderBy: { joiningDate: "desc" },
    take: 200,
  });
}

export async function getAdminPartnerPerformanceDetail(partnerId: string) {
  const partner = await db.salesPartner.findUnique({
    where: { id: partnerId },
    select: {
      id: true,
      partnerCode: true,
      city: true,
      district: true,
      state: true,
      joiningDate: true,
      onboardingCompletedAt: true,
      termsAcceptedAt: true,
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          status: true,
          lastLoginAt: true,
        },
      },
      targets: {
        orderBy: { periodEnd: "desc" },
        take: 10,
      },
      trainingProgress: {
        select: {
          status: true,
          completedAt: true,
          trainingModule: { select: { title: true } },
        },
      },
      payoutAccounts: {
        select: {
          id: true,
          bankName: true,
          maskedAccountNumber: true,
          ifscCode: true,
          verificationStatus: true,
          isDefault: true,
        },
      },
      supportTickets: {
        select: {
          id: true,
          ticketCode: true,
          subject: true,
          status: true,
          createdAt: true,
        },
        orderBy: { updatedAt: "desc" },
        take: 10,
      },
    },
  });
  if (!partner) return null;

  const [
    leadsAdded,
    uniqueContactedRows,
    interestedSchools,
    demosCompleted,
    quotationsIssued,
    verifiedClients,
    collectedRevenueAgg,
    commissionEarnedAgg,
    followUpsTotal,
    followUpsCompleted,
    totalPublishedTraining,
  ] = await Promise.all([
    db.schoolLead.count({
      where: { assignedPartnerId: partnerId, archivedAt: null },
    }),
    db.$queryRaw<{ count: number }[]>`
      SELECT COUNT(DISTINCT "leadId")::int AS count
      FROM "CallLog"
      WHERE "partnerId" = ${partnerId}
    `,
    db.schoolLead.count({
      where: {
        assignedPartnerId: partnerId,
        archivedAt: null,
        status: {
          in: ["INTERESTED", "DEMO_SCHEDULED", "NEGOTIATION", "CLOSED_WON"],
        },
      },
    }),
    db.demoBooking.count({
      where: { partnerId, status: "COMPLETED" },
    }),
    db.quotation.count({
      where: {
        partnerId,
        status: { in: ["ISSUED", "ACCEPTANCE_REPORTED", "ACCEPTED"] },
      },
    }),
    db.schoolClient.count({ where: { salesPartnerId: partnerId } }),
    db.clientPayment.aggregate({
      where: {
        client: { salesPartnerId: partnerId },
        verificationStatus: "VERIFIED",
        reversesPaymentId: null,
        reversal: null,
      },
      _sum: { amount: true },
    }),
    db.commissionTransaction.aggregate({
      where: {
        partnerId,
        status: { in: ["APPROVED", "PARTIALLY_PAID", "PAID"] },
      },
      _sum: { commissionAmount: true },
    }),
    db.followUp.count({ where: { partnerId } }),
    db.followUp.count({ where: { partnerId, status: "COMPLETED" } }),
    db.trainingModule.count({ where: { isPublished: true } }),
  ]);

  return {
    partner,
    metrics: {
      leadsAdded,
      uniqueSchoolsContacted: uniqueContactedRows[0]?.count ?? 0,
      interestedSchools,
      demosCompleted,
      quotationsIssued,
      verifiedClients,
      collectedRevenue:
        collectedRevenueAgg._sum.amount ?? new Prisma.Decimal(0),
      commissionEarned:
        commissionEarnedAgg._sum.commissionAmount ?? new Prisma.Decimal(0),
      followUpsTotal,
      followUpsCompleted,
      totalPublishedTraining,
      completedTraining: partner.trainingProgress.filter(
        (t) => t.status === "COMPLETED",
      ).length,
    },
  };
}
