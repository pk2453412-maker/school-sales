import "server-only";

import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { cancelPendingFollowUps } from "@/features/follow-ups/services/follow-up.service";
import { recordLeadActivity } from "@/features/leads/services/activity.service";
import { generateCommissionForPaymentInTx } from "@/features/commissions/commission.service";
import {
  dispatchNotification,
  notifyActiveAdmins,
} from "@/features/notifications/notification.service";

function makeSearchFilter(
  search: string,
): Prisma.SchoolClientWhereInput | undefined {
  const term = search.trim();
  if (!term) return undefined;
  return {
    OR: [
      { schoolName: { contains: term, mode: "insensitive" } },
      { clientCode: { contains: term, mode: "insensitive" } },
      { city: { contains: term, mode: "insensitive" } },
      { contactPersonName: { contains: term, mode: "insensitive" } },
    ],
  };
}

export async function getPartnerClientList(
  partnerId: string,
  options: { search?: string; status?: string } = {},
) {
  const where: Prisma.SchoolClientWhereInput = {
    salesPartnerId: partnerId,
    ...(options.status &&
    ["ONBOARDING", "ACTIVE", "EXPIRED", "SUSPENDED", "CANCELLED"].includes(
      options.status,
    )
      ? {
          status:
            options.status as Prisma.EnumSchoolClientStatusFilter["equals"],
        }
      : {}),
    ...(makeSearchFilter(options.search ?? "") ?? {}),
  };
  const [
    clients,
    totalClients,
    activeClients,
    onboardingClients,
    expiredSubscriptions,
    contractAmount,
    verifiedPayments,
  ] = await Promise.all([
    db.schoolClient.findMany({
      where,
      select: {
        id: true,
        clientCode: true,
        schoolName: true,
        city: true,
        state: true,
        studentCount: true,
        status: true,
        convertedAt: true,
        subscriptions: {
          select: {
            planNameSnapshot: true,
            billingCycle: true,
            contractAmount: true,
            startDate: true,
            endDate: true,
            status: true,
          },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        onboarding: {
          select: {
            onboardingStatus: true,
            tasks: { select: { status: true } },
          },
        },
      },
      orderBy: { convertedAt: "desc" },
      take: 100,
    }),
    db.schoolClient.count({ where: { salesPartnerId: partnerId } }),
    db.schoolClient.count({
      where: { salesPartnerId: partnerId, status: "ACTIVE" },
    }),
    db.schoolClient.count({
      where: { salesPartnerId: partnerId, status: "ONBOARDING" },
    }),
    db.schoolSubscription.count({
      where: { client: { salesPartnerId: partnerId }, status: "EXPIRED" },
    }),
    db.schoolSubscription.aggregate({
      where: { client: { salesPartnerId: partnerId } },
      _sum: { contractAmount: true },
    }),
    db.clientPayment.aggregate({
      where: {
        client: { salesPartnerId: partnerId },
        verificationStatus: "VERIFIED",
        reversesPaymentId: null,
        reversal: null,
      },
      _sum: { amount: true },
    }),
  ]);
  return {
    clients,
    metrics: {
      totalClients,
      activeClients,
      onboardingClients,
      expiredSubscriptions,
      contractAmount:
        contractAmount._sum.contractAmount ?? new Prisma.Decimal(0),
      verifiedPayments: verifiedPayments._sum.amount ?? new Prisma.Decimal(0),
    },
  };
}

export async function getPartnerClientDetail(
  clientId: string,
  partnerId: string,
) {
  return db.schoolClient.findFirst({
    where: { id: clientId, salesPartnerId: partnerId },
    select: {
      id: true,
      clientCode: true,
      schoolName: true,
      legalSchoolName: true,
      udiseCode: true,
      studentCount: true,
      contactPersonName: true,
      contactPersonRole: true,
      primaryPhone: true,
      email: true,
      address: true,
      city: true,
      district: true,
      state: true,
      pinCode: true,
      clientSource: true,
      status: true,
      convertedAt: true,
      salesPartner: {
        select: {
          partnerCode: true,
          user: { select: { fullName: true } },
        },
      },
      subscriptions: {
        select: {
          planNameSnapshot: true,
          studentCount: true,
          billingCycle: true,
          currency: true,
          contractAmount: true,
          taxAmount: true,
          startDate: true,
          endDate: true,
          status: true,
        },
        orderBy: { createdAt: "desc" },
      },
      payments: {
        where: {
          verificationStatus: { in: ["VERIFIED", "REVERSED"] },
        },
        select: {
          paymentCode: true,
          amount: true,
          currency: true,
          paymentDate: true,
          verificationStatus: true,
        },
        orderBy: { paymentDate: "desc" },
      },
      onboarding: {
        select: {
          onboardingStatus: true,
          externalSchoolId: true,
          schoolPortalUrl: true,
          schoolWebsiteUrl: true,
          tasks: {
            select: {
              id: true,
              title: true,
              description: true,
              status: true,
              sortOrder: true,
              completedAt: true,
            },
            orderBy: { sortOrder: "asc" },
          },
        },
      },
      activities: {
        select: {
          activityType: true,
          description: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      },
    },
  });
}

export async function getAdminClientList() {
  return db.schoolClient.findMany({
    select: {
      id: true,
      clientCode: true,
      schoolName: true,
      city: true,
      state: true,
      studentCount: true,
      status: true,
      convertedAt: true,
      salesPartner: {
        select: { partnerCode: true, user: { select: { fullName: true } } },
      },
      subscriptions: {
        select: {
          planNameSnapshot: true,
          contractAmount: true,
          currency: true,
          status: true,
          endDate: true,
        },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
    orderBy: { convertedAt: "desc" },
    take: 100,
  });
}

export async function getAdminClientDetail(clientId: string) {
  return db.schoolClient.findUnique({
    where: { id: clientId },
    select: {
      id: true,
      clientCode: true,
      schoolName: true,
      legalSchoolName: true,
      udiseCode: true,
      studentCount: true,
      contactPersonName: true,
      contactPersonRole: true,
      primaryPhone: true,
      email: true,
      address: true,
      city: true,
      district: true,
      state: true,
      pinCode: true,
      clientSource: true,
      status: true,
      convertedAt: true,
      salesPartner: {
        select: { partnerCode: true, user: { select: { fullName: true } } },
      },
      subscriptions: {
        select: {
          id: true,
          planNameSnapshot: true,
          studentCount: true,
          billingCycle: true,
          currency: true,
          contractAmount: true,
          taxAmount: true,
          startDate: true,
          endDate: true,
          status: true,
        },
        orderBy: { createdAt: "desc" },
      },
      payments: {
        select: {
          id: true,
          paymentCode: true,
          amount: true,
          currency: true,
          paymentDate: true,
          verificationStatus: true,
          transactionReference: true,
          paymentMethod: true,
          reversesPaymentId: true,
          reversal: { select: { id: true } },
          evidence: {
            where: { deletedAt: null },
            select: { id: true, originalFileName: true },
          },
        },
        orderBy: { createdAt: "desc" },
      },
      onboarding: {
        select: {
          id: true,
          onboardingStatus: true,
          externalSchoolId: true,
          schoolPortalUrl: true,
          schoolWebsiteUrl: true,
          tasks: {
            select: {
              id: true,
              title: true,
              description: true,
              status: true,
              sortOrder: true,
            },
            orderBy: { sortOrder: "asc" },
          },
        },
      },
      activities: {
        select: { activityType: true, description: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        take: 100,
      },
    },
  });
}

export async function getAdminConversionQueue() {
  return db.schoolRegistration.findMany({
    where: {
      status: "APPROVED",
      client: null,
    },
    select: {
      id: true,
      registrationCode: true,
      schoolName: true,
      city: true,
      status: true,
      lead: {
        select: {
          id: true,
          status: true,
          source: true,
          assignedPartner: {
            select: { partnerCode: true, user: { select: { fullName: true } } },
          },
        },
      },
      quotation: {
        select: {
          quotationNumber: true,
          status: true,
          totalAmount: true,
          currency: true,
        },
      },
      payments: {
        where: {
          verificationStatus: "VERIFIED",
          reversesPaymentId: null,
          reversal: null,
        },
        select: { amount: true },
      },
      allowPartialPayment: true,
      minimumPaymentAmount: true,
    },
    orderBy: { reviewedAt: "asc" },
    take: 100,
  });
}

export async function getAdminOnboardingQueue() {
  return db.clientOnboarding.findMany({
    where: { onboardingStatus: { in: ["PENDING", "IN_PROGRESS", "BLOCKED"] } },
    select: {
      id: true,
      onboardingStatus: true,
      externalSchoolId: true,
      schoolPortalUrl: true,
      client: {
        select: {
          id: true,
          clientCode: true,
          schoolName: true,
          city: true,
          status: true,
          salesPartner: {
            select: { partnerCode: true, user: { select: { fullName: true } } },
          },
          subscriptions: {
            select: {
              planNameSnapshot: true,
              status: true,
              contractAmount: true,
              currency: true,
            },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      },
      tasks: {
        select: {
          id: true,
          title: true,
          description: true,
          status: true,
          sortOrder: true,
        },
        orderBy: { sortOrder: "asc" },
      },
    },
    orderBy: { updatedAt: "asc" },
    take: 100,
  });
}

export async function convertApprovedRegistration(
  registrationId: string,
  adminId: string,
) {
  return db.$transaction(async (tx) => {
    const registration = await tx.schoolRegistration.findUnique({
      where: { id: registrationId },
      select: {
        id: true,
        registrationCode: true,
        leadId: true,
        attributedPartnerId: true,
        quotationId: true,
        schoolName: true,
        contactPersonName: true,
        primaryPhone: true,
        email: true,
        website: true,
        udiseCode: true,
        studentCount: true,
        address: true,
        city: true,
        district: true,
        state: true,
        pinCode: true,
        status: true,
        allowPartialPayment: true,
        minimumPaymentAmount: true,
        attributions: {
          where: { attributionStatus: "CONFLICT" },
          select: { id: true },
        },
        lead: {
          select: {
            id: true,
            source: true,
            status: true,
            schoolType: true,
            assignedPartnerId: true,
          },
        },
        quotation: {
          select: {
            id: true,
            status: true,
            studentCount: true,
            billingCycle: true,
            currency: true,
            totalAmount: true,
            taxAmount: true,
            pricingPlanVersionId: true,
            pricingPlanVersion: {
              select: {
                plan: { select: { name: true } },
                features: {
                  where: { isIncluded: true },
                  select: { featureName: true },
                },
              },
            },
          },
        },
      },
    });
    if (!registration) return { kind: "not_found" as const };
    if (
      registration.status !== "APPROVED" ||
      !registration.leadId ||
      !registration.quotationId ||
      !registration.lead ||
      !registration.quotation ||
      registration.attributions.length > 0
    ) {
      return { kind: "not_eligible" as const };
    }
    const { lead, quotation } = registration;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lead.id}))`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${quotation.id}))`;
    const existing = await tx.schoolClient.findUnique({
      where: { registrationId },
      select: { id: true, clientCode: true },
    });
    if (existing) {
      return {
        kind: "already_converted" as const,
        clientId: existing.id,
        clientCode: existing.clientCode,
      };
    }
    if (
      lead.status === "CLOSED_LOST" ||
      lead.status === "CLOSED_WON" ||
      !lead.assignedPartnerId ||
      registration.attributedPartnerId !== lead.assignedPartnerId ||
      quotation.status !== "ACCEPTED"
    ) {
      return { kind: "ownership_or_quotation_invalid" as const };
    }
    const verified = await tx.clientPayment.aggregate({
      where: {
        registrationId: registration.id,
        quotationId: quotation.id,
        verificationStatus: "VERIFIED",
        reversesPaymentId: null,
        reversal: null,
      },
      _sum: { amount: true },
    });
    const verifiedAmount = verified._sum.amount ?? new Prisma.Decimal(0);
    const requiredAmount =
      registration.allowPartialPayment && registration.minimumPaymentAmount
        ? registration.minimumPaymentAmount
        : quotation.totalAmount;
    if (verifiedAmount.lessThan(requiredAmount)) {
      return { kind: "verified_payment_required" as const };
    }

    const leadUpdate = await tx.schoolLead.updateMany({
      where: {
        id: lead.id,
        assignedPartnerId: lead.assignedPartnerId,
        status: { notIn: ["CLOSED_LOST", "CLOSED_WON"] },
        client: null,
      },
      data: { status: "CLOSED_WON", updatedAt: new Date() },
    });
    if (leadUpdate.count !== 1) return { kind: "lead_conflict" as const };

    const codeRows = await tx.$queryRaw<{ value: bigint }[]>`
      SELECT nextval('school_client_code_seq') AS value
    `;
    const codeNumber = codeRows[0]?.value;
    if (codeNumber === undefined)
      throw new Error("Client code sequence returned no value.");
    const now = new Date();
    const clientCode = `CLI-${now.getUTCFullYear()}-${codeNumber.toString().padStart(6, "0")}`;
    const client = await tx.schoolClient.create({
      data: {
        clientCode,
        leadId: lead.id,
        salesPartnerId: lead.assignedPartnerId,
        registrationId: registration.id,
        quotationId: quotation.id,
        schoolName: registration.schoolName,
        schoolType: lead.schoolType,
        udiseCode: registration.udiseCode,
        studentCount: registration.studentCount ?? quotation.studentCount,
        contactPersonName: registration.contactPersonName,
        primaryPhone: registration.primaryPhone,
        email: registration.email,
        website: registration.website,
        address: registration.address,
        city: registration.city,
        district: registration.district,
        state: registration.state,
        pinCode: registration.pinCode,
        clientSource: lead.source,
        status: "ONBOARDING",
        convertedAt: now,
        verifiedById: adminId,
        subscriptions: {
          create: {
            quotationId: quotation.id,
            pricingPlanVersionId: quotation.pricingPlanVersionId,
            planNameSnapshot: quotation.pricingPlanVersion.plan.name,
            studentCount: quotation.studentCount,
            billingCycle: quotation.billingCycle,
            currency: quotation.currency,
            contractAmount: quotation.totalAmount,
            taxAmount: quotation.taxAmount,
            status: "PENDING_ACTIVATION",
          },
        },
        onboarding: {
          create: {
            assignedAdminId: adminId,
            onboardingStatus: "IN_PROGRESS",
            startedAt: now,
            tasks: {
              create: [
                {
                  title: "School details verified",
                  status: "COMPLETED",
                  completedById: adminId,
                  completedAt: now,
                  sortOrder: 1,
                },
                {
                  title: "Commercial agreement confirmed",
                  status: "COMPLETED",
                  completedById: adminId,
                  completedAt: now,
                  sortOrder: 2,
                },
                {
                  title: "Payment verified",
                  status: "COMPLETED",
                  completedById: adminId,
                  completedAt: now,
                  sortOrder: 3,
                },
                {
                  title: "School ERP account created",
                  description:
                    "Manual provisioning is required until the School ERP integration is available.",
                  sortOrder: 4,
                },
                ...(quotation.pricingPlanVersion.features.some((feature) =>
                  /website/i.test(feature.featureName),
                )
                  ? [{ title: "School website configured", sortOrder: 5 }]
                  : []),
                { title: "Administrator account configured", sortOrder: 6 },
                { title: "School branding configured", sortOrder: 7 },
                ...(quotation.pricingPlanVersion.features.some((feature) =>
                  /training/i.test(feature.featureName),
                )
                  ? [{ title: "Staff training completed", sortOrder: 8 }]
                  : []),
                { title: "School ERP activated", sortOrder: 9 },
              ],
            },
          },
        },
        activities: {
          create: {
            performedById: adminId,
            activityType: "CLIENT_CONVERTED",
            description: `Registration ${registration.registrationCode} converted to a school client.`,
            metadata: {
              leadSource: lead.source,
              quotationId: quotation.id,
              verifiedPaymentAmount: verifiedAmount.toFixed(2),
            },
          },
        },
      },
      select: { id: true, clientCode: true },
    });
    await tx.clientPayment.updateMany({
      where: { registrationId: registration.id, clientId: null },
      data: {
        clientId: client.id,
        subscriptionId: (
          await tx.schoolSubscription.findFirstOrThrow({
            where: { clientId: client.id },
            select: { id: true },
          })
        ).id,
      },
    });
    await cancelPendingFollowUps(tx, {
      leadId: lead.id,
      partnerId: lead.assignedPartnerId,
      performedById: adminId,
      reason: "School converted to a client.",
      at: now,
    });
    await recordLeadActivity(tx, {
      leadId: lead.id,
      performedById: adminId,
      activityType: "CLIENT_CONVERTED",
      description: `School converted to client ${client.clientCode}.`,
      metadata: {
        clientId: client.id,
        clientCode: client.clientCode,
        registrationId: registration.id,
        quotationId: quotation.id,
      },
      at: now,
    });
    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: "SCHOOL_CLIENT_CONVERTED",
        entityType: "SchoolClient",
        entityId: client.id,
        metadata: {
          registrationId: registration.id,
          leadId: lead.id,
          quotationId: quotation.id,
          clientCode: client.clientCode,
        },
        createdAt: now,
      },
    });
    const partnerRow = await tx.salesPartner.findUnique({
      where: { id: lead.assignedPartnerId },
      select: { userId: true },
    });
    if (partnerRow?.userId) {
      await dispatchNotification(
        {
          recipientUserId: partnerRow.userId,
          notificationType: "CLIENT_CONVERSION_APPROVED",
          title: "School client conversion approved",
          message: `${registration.schoolName} was converted to verified client ${client.clientCode}. Onboarding has started.`,
          entityType: "SchoolClient",
          entityId: client.id,
          actionUrl: `/partner/leads/clients/${client.id}`,
          priority: "HIGH",
          dedupeKey: `client-converted:${client.id}`,
          lockScreenSafeSummary: "A school conversion has been approved.",
        },
        tx,
      );
    }
    await notifyActiveAdmins(
      {
        notificationType: "ADMIN_SCHOOL_ONBOARDING_PENDING",
        title: "School onboarding pending",
        message: `${registration.schoolName} (${client.clientCode}) is ready for ERP provisioning and onboarding tasks.`,
        entityType: "SchoolClient",
        entityId: client.id,
        actionUrl: "/admin/clients/onboarding",
        priority: "NORMAL",
        dedupeKey: `onboarding-pending:${client.id}`,
      },
      tx,
    );
    const verifiedPaymentsForReg = await tx.clientPayment.findMany({
      where: {
        registrationId: registration.id,
        verificationStatus: "VERIFIED",
        reversesPaymentId: null,
        reversal: null,
      },
      select: { id: true, currency: true },
    });
    for (const pay of verifiedPaymentsForReg) {
      const commResult = await generateCommissionForPaymentInTx(
        tx,
        pay.id,
        adminId,
      );
      if (commResult.kind === "created") {
        await dispatchNotification(
          {
            recipientUserId: commResult.partnerUserId,
            notificationType:
              commResult.status === "APPROVED"
                ? "COMMISSION_APPROVED"
                : "COMMISSION_GENERATED",
            title:
              commResult.status === "APPROVED"
                ? "Commission approved"
                : "Commission generated",
            message:
              commResult.status === "APPROVED"
                ? `Commission ${commResult.commissionCode} (${commResult.amount} ${pay.currency}) has been generated and approved.`
                : `Commission ${commResult.commissionCode} (${commResult.amount} ${pay.currency}) was generated and awaits administrator approval.`,
            entityType: "CommissionTransaction",
            entityId: commResult.commissionId,
            actionUrl: "/partner/earnings/commissions",
            priority: "HIGH",
            dedupeKey: `commission-created:${commResult.commissionId}`,
            lockScreenSafeSummary:
              "New commission update in ArclivoLabs Sales.",
          },
          tx,
        );
        if (commResult.status === "PENDING_APPROVAL") {
          await notifyActiveAdmins(
            {
              notificationType: "ADMIN_COMMISSION_APPROVAL_REQUIRED",
              title: "Commission approval required",
              message: `Commission ${commResult.commissionCode} (${commResult.amount} ${pay.currency}) awaits review.`,
              entityType: "CommissionTransaction",
              entityId: commResult.commissionId,
              actionUrl: "/admin/payments?tab=approvals",
              priority: "NORMAL",
              dedupeKey: `admin-comm-approval:${commResult.commissionId}`,
            },
            tx,
          );
        }
      }
    }
    return {
      kind: "success" as const,
      clientId: client.id,
      clientCode: client.clientCode,
    };
  });
}

export async function updateOnboardingTask(
  taskId: string,
  status: "TODO" | "IN_PROGRESS" | "COMPLETED" | "SKIPPED",
  adminId: string,
) {
  return db.$transaction(async (tx) => {
    const task = await tx.onboardingTask.findUnique({
      where: { id: taskId },
      select: { id: true, onboardingId: true, title: true, status: true },
    });
    if (!task) return { kind: "not_found" as const };
    if (task.title === "School ERP activated") {
      return { kind: "activation_requires_confirmation" as const };
    }
    const now = new Date();
    await tx.onboardingTask.update({
      where: { id: task.id },
      data: {
        status,
        completedById: status === "COMPLETED" ? adminId : null,
        completedAt: status === "COMPLETED" ? now : null,
      },
    });
    const tasks = await tx.onboardingTask.findMany({
      where: { onboardingId: task.onboardingId },
      select: { status: true },
    });
    const completed = tasks.filter(
      (item) => item.status === "COMPLETED" || item.status === "SKIPPED",
    ).length;
    const allComplete = tasks.length > 0 && completed === tasks.length;
    const onboarding = await tx.clientOnboarding.update({
      where: { id: task.onboardingId },
      data: {
        onboardingStatus: allComplete ? "COMPLETED" : "IN_PROGRESS",
        completedAt: allComplete ? now : null,
      },
      select: { clientId: true },
    });
    await tx.clientActivity.create({
      data: {
        clientId: onboarding.clientId,
        performedById: adminId,
        activityType: "ONBOARDING_UPDATED",
        description: `Onboarding task "${task.title}" marked ${status.toLowerCase()}.`,
        metadata: { taskId, status },
        createdAt: now,
      },
    });
    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: "CLIENT_ONBOARDING_TASK_UPDATED",
        entityType: "OnboardingTask",
        entityId: task.id,
        metadata: { onboardingId: task.onboardingId, status },
        createdAt: now,
      },
    });
    return { kind: "success" as const, onboardingId: task.onboardingId };
  });
}

export async function recordManualProvisioning(
  clientId: string,
  data: {
    externalSchoolId: string;
    schoolPortalUrl: string;
    schoolWebsiteUrl?: string;
  },
  adminId: string,
) {
  const portal = new URL(data.schoolPortalUrl);
  if (portal.protocol !== "https:") return { kind: "invalid_url" as const };
  if (data.schoolWebsiteUrl) {
    const website = new URL(data.schoolWebsiteUrl);
    if (website.protocol !== "https:") return { kind: "invalid_url" as const };
  }
  return db.$transaction(async (tx) => {
    const onboarding = await tx.clientOnboarding.findFirst({
      where: { clientId },
      select: { id: true, client: { select: { id: true, status: true } } },
    });
    if (!onboarding) return { kind: "not_found" as const };
    const now = new Date();
    await tx.clientOnboarding.update({
      where: { id: onboarding.id },
      data: {
        externalSchoolId: data.externalSchoolId.trim(),
        schoolPortalUrl: portal.href,
        schoolWebsiteUrl: data.schoolWebsiteUrl
          ? new URL(data.schoolWebsiteUrl).href
          : null,
      },
    });
    await tx.onboardingTask.updateMany({
      where: {
        onboardingId: onboarding.id,
        title: "School ERP account created",
      },
      data: {
        status: "COMPLETED",
        completedById: adminId,
        completedAt: now,
      },
    });
    const tasks = await tx.onboardingTask.findMany({
      where: { onboardingId: onboarding.id },
      select: { status: true },
    });
    const completed = tasks.filter(
      (task) => task.status === "COMPLETED" || task.status === "SKIPPED",
    ).length;
    await tx.clientOnboarding.update({
      where: { id: onboarding.id },
      data: {
        onboardingStatus:
          tasks.length > 0 && completed === tasks.length
            ? "COMPLETED"
            : "IN_PROGRESS",
        completedAt:
          tasks.length > 0 && completed === tasks.length ? now : null,
      },
    });
    await tx.clientActivity.create({
      data: {
        clientId,
        performedById: adminId,
        activityType: "ERP_PROVISIONED",
        description:
          "School ERP tenant details were recorded after manual provisioning.",
        metadata: { externalSchoolId: data.externalSchoolId.trim() },
        createdAt: now,
      },
    });
    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: "SCHOOL_ERP_MANUALLY_PROVISIONED",
        entityType: "ClientOnboarding",
        entityId: onboarding.id,
        metadata: { clientId },
        createdAt: now,
      },
    });
    return { kind: "success" as const, onboardingId: onboarding.id };
  });
}

export async function activateSchoolClient(clientId: string, adminId: string) {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${clientId}))`;
    const onboarding = await tx.clientOnboarding.findFirst({
      where: { clientId },
      select: {
        id: true,
        externalSchoolId: true,
        schoolPortalUrl: true,
        tasks: { select: { id: true, title: true, status: true } },
        client: {
          select: {
            id: true,
            status: true,
            subscriptions: {
              where: { status: "PENDING_ACTIVATION" },
              select: { id: true, billingCycle: true },
              take: 1,
            },
          },
        },
      },
    });
    if (!onboarding || !onboarding.client.subscriptions[0]) {
      return { kind: "not_found_or_already_activated" as const };
    }
    if (
      onboarding.client.status !== "ONBOARDING" ||
      !onboarding.externalSchoolId?.trim() ||
      !onboarding.schoolPortalUrl ||
      onboarding.tasks.some(
        (task) =>
          task.title !== "School ERP activated" &&
          task.status !== "COMPLETED" &&
          task.status !== "SKIPPED",
      )
    ) {
      return { kind: "onboarding_incomplete" as const };
    }
    const portal = new URL(onboarding.schoolPortalUrl);
    if (portal.protocol !== "https:")
      return { kind: "invalid_portal_url" as const };
    const now = new Date();
    const endDate = new Date(now);
    if (onboarding.client.subscriptions[0].billingCycle === "ANNUAL") {
      endDate.setUTCFullYear(endDate.getUTCFullYear() + 1);
    } else {
      const originalDay = endDate.getUTCDate();
      endDate.setUTCDate(1);
      endDate.setUTCMonth(endDate.getUTCMonth() + 1);
      const lastDay = new Date(
        Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth() + 1, 0),
      ).getUTCDate();
      endDate.setUTCDate(Math.min(originalDay, lastDay));
    }
    await tx.schoolSubscription.update({
      where: { id: onboarding.client.subscriptions[0].id },
      data: {
        status: "ACTIVE",
        startDate: now,
        endDate,
        activatedAt: now,
      },
    });
    await tx.onboardingTask.updateMany({
      where: { onboardingId: onboarding.id, title: "School ERP activated" },
      data: { status: "COMPLETED", completedById: adminId, completedAt: now },
    });
    await tx.clientOnboarding.update({
      where: { id: onboarding.id },
      data: { onboardingStatus: "COMPLETED", completedAt: now },
    });
    await tx.schoolClient.update({
      where: { id: clientId },
      data: { status: "ACTIVE", updatedAt: now },
    });
    await tx.clientActivity.create({
      data: {
        clientId,
        performedById: adminId,
        activityType: "SUBSCRIPTION_ACTIVATED",
        description: "School ERP and subscription activation were verified.",
        metadata: {
          schoolPortalUrl: portal.href,
          startDate: now.toISOString(),
          endDate: endDate.toISOString(),
        },
        createdAt: now,
      },
    });
    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: "SCHOOL_CLIENT_ACTIVATED",
        entityType: "SchoolClient",
        entityId: clientId,
        metadata: {
          startDate: now.toISOString(),
          endDate: endDate.toISOString(),
        },
        createdAt: now,
      },
    });
    const activatedClient = await tx.schoolClient.findUnique({
      where: { id: clientId },
      select: {
        schoolName: true,
        clientCode: true,
        salesPartner: { select: { userId: true } },
      },
    });
    if (activatedClient?.salesPartner.userId) {
      await dispatchNotification(
        {
          recipientUserId: activatedClient.salesPartner.userId,
          notificationType: "SCHOOL_ACTIVATED",
          title: "School ERP activated",
          message: `${activatedClient.schoolName} (${activatedClient.clientCode}) has been verified and activated.`,
          entityType: "SchoolClient",
          entityId: clientId,
          actionUrl: `/partner/leads/clients/${clientId}`,
          priority: "HIGH",
          dedupeKey: `school-activated:${clientId}`,
          lockScreenSafeSummary: "A school client is now active.",
        },
        tx,
      );
    }
    return { kind: "success" as const };
  });
}

export async function updateClientLifecycle(
  clientId: string,
  status: "SUSPENDED" | "EXPIRED" | "CANCELLED",
  reason: string,
  adminId: string,
) {
  return db.$transaction(async (tx) => {
    const client = await tx.schoolClient.findUnique({
      where: { id: clientId },
      select: { id: true, status: true },
    });
    if (!client) return { kind: "not_found" as const };
    if (client.status === "CANCELLED")
      return { kind: "invalid_status" as const };
    const now = new Date();
    await tx.schoolClient.update({
      where: { id: clientId },
      data: { status, updatedAt: now },
    });
    await tx.schoolSubscription.updateMany({
      where: {
        clientId,
        status: { in: ["PENDING_ACTIVATION", "TRIAL", "ACTIVE"] },
      },
      data: {
        status,
      },
    });
    await tx.clientActivity.create({
      data: {
        clientId,
        performedById: adminId,
        activityType: "CLIENT_STATUS_CHANGED",
        description: `Client status changed to ${status.toLowerCase()}.`,
        metadata: { previousStatus: client.status, status, reason },
        createdAt: now,
      },
    });
    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: "SCHOOL_CLIENT_STATUS_CHANGED",
        entityType: "SchoolClient",
        entityId: clientId,
        metadata: { previousStatus: client.status, status, reason },
        createdAt: now,
      },
    });
    return { kind: "success" as const };
  });
}
