import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

export type AdminRangeKey = "30d" | "90d" | "365d" | "all";

export type AttentionItem = {
  key: string;
  label: string;
  count: number;
  urgency: "CRITICAL" | "HIGH" | "NORMAL";
  href: string;
  description: string;
};

function startDateForRange(range: AdminRangeKey, now: Date): Date | null {
  if (range === "all") return null;
  const days = range === "30d" ? 30 : range === "90d" ? 90 : 365;
  return new Date(now.getTime() - days * 86_400_000);
}

function monthBucket(date: Date): string {
  return date.toISOString().slice(0, 7);
}

function dayBucket(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function toDec(val: Prisma.Decimal | number | string | null | undefined) {
  return new Prisma.Decimal(val ?? 0);
}

export async function getAdminDashboardData(range: AdminRangeKey = "90d") {
  const now = new Date();
  const cutoff = startDateForRange(range, now);
  const thirtyDaysFromNow = new Date(now.getTime() + 30 * 86_400_000);
  const useDaily = range === "30d";
  const bucketKey = useDaily ? dayBucket : monthBucket;

  const [
    totalPartners,
    activePartners,
    leadGroups,
    scheduledDemos,
    convertedSchools,
    activeSubscriptions,
    schoolsUnderOnboarding,
    subscriptionsForContract,
    verifiedPositivePayments,
    reversedOrNegativePayments,
    commissionGroups,
    pendingPayoutAgg,
    openSupportTickets,
    pendingPaymentVerifications,
    pendingRegistrations,
    attributionConflicts,
    duplicateDisputes,
    pendingCommissionApprovals,
    pendingPayoutRequests,
    pendingOnboarding,
    expiringSubscriptionsCount,
    expiredOwnershipLeads,
    failedAutomationJobs,
    paymentTimelineRows,
    clientTimelineRows,
    commissionTimelineRows,
    payoutTimelineRows,
    upcomingRenewals,
    activeAnnouncements,
  ] = await Promise.all([
    db.salesPartner.count(),
    db.salesPartner.count({ where: { user: { status: "ACTIVE" } } }),
    db.schoolLead.groupBy({
      by: ["status"],
      where: { archivedAt: null },
      _count: { _all: true },
    }),
    db.demoBooking.count({
      where: { status: "SCHEDULED" },
    }),
    db.schoolClient.count(),
    db.schoolSubscription.count({ where: { status: "ACTIVE" } }),
    db.clientOnboarding.count({
      where: {
        onboardingStatus: { in: ["PENDING", "IN_PROGRESS", "BLOCKED"] },
      },
    }),
    db.schoolSubscription.findMany({
      where: { status: { not: "CANCELLED" } },
      select: {
        id: true,
        contractAmount: true,
        payments: {
          where: { verificationStatus: "VERIFIED" },
          select: { amount: true },
        },
      },
    }),
    db.clientPayment.aggregate({
      where: { verificationStatus: "VERIFIED", amount: { gt: 0 } },
      _sum: { amount: true },
    }),
    db.clientPayment.aggregate({
      where: {
        OR: [{ verificationStatus: "REVERSED" }, { amount: { lt: 0 } }],
      },
      _sum: { amount: true },
    }),
    db.commissionTransaction.groupBy({
      by: ["status"],
      _sum: { commissionAmount: true },
      _count: { _all: true },
    }),
    db.payoutRequest.aggregate({
      where: {
        status: { in: ["REQUESTED", "UNDER_REVIEW", "APPROVED", "PROCESSING"] },
      },
      _count: { _all: true },
      _sum: { requestedAmount: true },
    }),
    db.supportTicket.count({
      where: { status: { in: ["OPEN", "IN_PROGRESS", "WAITING_FOR_PARTNER"] } },
    }),
    db.clientPayment.count({
      where: { verificationStatus: { in: ["REPORTED", "UNDER_REVIEW"] } },
    }),
    db.schoolRegistration.count({
      where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } },
    }),
    db.referralAttribution.count({
      where: { attributionStatus: "CONFLICT" },
    }),
    db.leadDuplicateReview.count({
      where: { status: "OPEN" },
    }),
    db.commissionTransaction.count({
      where: { status: "PENDING_APPROVAL" },
    }),
    db.payoutRequest.count({
      where: { status: { in: ["REQUESTED", "UNDER_REVIEW"] } },
    }),
    db.clientOnboarding.count({
      where: {
        onboardingStatus: { in: ["PENDING", "IN_PROGRESS", "BLOCKED"] },
      },
    }),
    db.schoolSubscription.count({
      where: {
        status: "ACTIVE",
        endDate: { lte: thirtyDaysFromNow },
      },
    }),
    db.schoolLead.count({
      where: {
        archivedAt: null,
        ownershipReviewFlaggedAt: { not: null },
        assignedPartnerId: { not: null },
      },
    }),
    db.automationJob.count({
      where: { status: "FAILED" },
    }),
    db.clientPayment.findMany({
      where: {
        verificationStatus: "VERIFIED",
        amount: { gt: 0 },
        ...(cutoff ? { verifiedAt: { gte: cutoff } } : {}),
      },
      select: { amount: true, verifiedAt: true, paymentDate: true },
      orderBy: { paymentDate: "asc" },
    }),
    db.schoolClient.findMany({
      where: cutoff ? { convertedAt: { gte: cutoff } } : undefined,
      select: { convertedAt: true },
      orderBy: { convertedAt: "asc" },
    }),
    db.commissionTransaction.findMany({
      where: {
        status: { in: ["APPROVED", "PARTIALLY_PAID", "PAID"] },
        ...(cutoff ? { approvedAt: { gte: cutoff } } : {}),
      },
      select: { commissionAmount: true, approvedAt: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
    db.payoutTransaction.findMany({
      where: cutoff ? { paidAt: { gte: cutoff } } : undefined,
      select: { amount: true, paidAt: true },
      orderBy: { paidAt: "asc" },
    }),
    db.schoolSubscription.findMany({
      where: {
        status: "ACTIVE",
        endDate: { lte: thirtyDaysFromNow },
      },
      orderBy: { endDate: "asc" },
      take: 6,
      select: {
        id: true,
        planNameSnapshot: true,
        endDate: true,
        client: {
          select: {
            id: true,
            clientCode: true,
            schoolName: true,
            salesPartner: {
              select: {
                partnerCode: true,
                user: { select: { fullName: true } },
              },
            },
          },
        },
      },
    }),
    db.announcement.findMany({
      where: {
        isPublished: true,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      take: 4,
      select: {
        id: true,
        title: true,
        content: true,
        priority: true,
        audience: true,
        publishedAt: true,
      },
    }),
  ]);

  let totalLeads = 0;
  let interestedLeads = 0;
  const stageOrder = [
    "NEW",
    "CONTACTED",
    "INTERESTED",
    "DEMO_SCHEDULED",
    "NEGOTIATION",
    "CLOSED_WON",
    "CLOSED_LOST",
  ] as const;
  const stageMap = new Map<string, number>();
  for (const row of leadGroups) {
    totalLeads += row._count._all;
    stageMap.set(row.status, row._count._all);
    if (
      row.status === "INTERESTED" ||
      row.status === "DEMO_SCHEDULED" ||
      row.status === "NEGOTIATION"
    ) {
      interestedLeads += row._count._all;
    }
  }
  const salesPipeline = stageOrder.map((stage) => ({
    stage: stage.replaceAll("_", " "),
    count: stageMap.get(stage) ?? 0,
  }));

  let totalContractValue = new Prisma.Decimal(0);
  let outstandingClientPayments = new Prisma.Decimal(0);
  for (const sub of subscriptionsForContract) {
    totalContractValue = totalContractValue.plus(sub.contractAmount);
    const verifiedSubPaid = sub.payments.reduce(
      (sum, p) => sum.plus(p.amount),
      new Prisma.Decimal(0),
    );
    const remaining = sub.contractAmount.minus(verifiedSubPaid);
    if (remaining.greaterThan(0)) {
      outstandingClientPayments = outstandingClientPayments.plus(remaining);
    }
  }

  const collectedRevenue = toDec(verifiedPositivePayments._sum.amount);
  const refundsAndReversals = toDec(
    reversedOrNegativePayments._sum.amount,
  ).abs();

  let pendingCommission = new Prisma.Decimal(0);
  let approvedUnpaidCommission = new Prisma.Decimal(0);
  let totalPaidCommission = new Prisma.Decimal(0);
  for (const grp of commissionGroups) {
    const amt = toDec(grp._sum.commissionAmount);
    if (grp.status === "PENDING_APPROVAL") {
      pendingCommission = pendingCommission.plus(amt);
    } else if (grp.status === "APPROVED" || grp.status === "PARTIALLY_PAID") {
      approvedUnpaidCommission = approvedUnpaidCommission.plus(amt);
    } else if (grp.status === "PAID") {
      totalPaidCommission = totalPaidCommission.plus(amt);
    }
  }

  const revenueMap = new Map<string, number>();
  for (const p of paymentTimelineRows) {
    const dt = p.verifiedAt ?? p.paymentDate;
    const key = bucketKey(dt);
    revenueMap.set(key, (revenueMap.get(key) ?? 0) + Number(p.amount));
  }
  const revenuePerformance = Array.from(revenueMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, amount]) => ({
      period,
      collectedRevenue: Number(amount.toFixed(2)),
    }));

  const acquisitionMap = new Map<string, number>();
  for (const c of clientTimelineRows) {
    const key = bucketKey(c.convertedAt);
    acquisitionMap.set(key, (acquisitionMap.get(key) ?? 0) + 1);
  }
  const schoolAcquisition = Array.from(acquisitionMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, newSchools]) => ({ period, newSchools }));

  const commPayoutPeriods = new Set<string>();
  const approvedByPeriod = new Map<string, number>();
  for (const c of commissionTimelineRows) {
    const key = bucketKey(c.approvedAt ?? c.createdAt);
    commPayoutPeriods.add(key);
    approvedByPeriod.set(
      key,
      (approvedByPeriod.get(key) ?? 0) + Number(c.commissionAmount),
    );
  }
  const paidByPeriod = new Map<string, number>();
  for (const p of payoutTimelineRows) {
    const key = bucketKey(p.paidAt);
    commPayoutPeriods.add(key);
    paidByPeriod.set(key, (paidByPeriod.get(key) ?? 0) + Number(p.amount));
  }
  const commissionAndPayouts = Array.from(commPayoutPeriods)
    .sort((a, b) => a.localeCompare(b))
    .map((period) => ({
      period,
      approvedCommissions: Number(
        (approvedByPeriod.get(period) ?? 0).toFixed(2),
      ),
      paidPayouts: Number((paidByPeriod.get(period) ?? 0).toFixed(2)),
    }));

  const attentionCandidates: AttentionItem[] = [
    {
      key: "failed_jobs",
      label: "Failed automation jobs",
      count: failedAutomationJobs,
      urgency: "CRITICAL",
      href: "/admin/automation",
      description: "Inspect failure logs and safely retry eligible jobs.",
    },
    {
      key: "payment_verification",
      label: "Payments awaiting verification",
      count: pendingPaymentVerifications,
      urgency: "CRITICAL",
      href: "/admin/clients/verification",
      description:
        "Verify reported school payments before conversion or commission.",
    },
    {
      key: "registrations",
      label: "School registrations for review",
      count: pendingRegistrations,
      urgency: "HIGH",
      href: "/admin/clients/registrations",
      description: "Review newly submitted school onboarding registrations.",
    },
    {
      key: "attribution_conflicts",
      label: "Referral attribution conflicts",
      count: attributionConflicts,
      urgency: "HIGH",
      href: "/admin/clients/referrals",
      description:
        "Confirm rightful partner attribution on conflicting submissions.",
    },
    {
      key: "duplicate_disputes",
      label: "Duplicate lead disputes",
      count: duplicateDisputes,
      urgency: "HIGH",
      href: "/admin/leads",
      description: "Resolve open duplicate ownership flags across leads.",
    },
    {
      key: "payout_requests",
      label: "Partner payout requests",
      count: pendingPayoutRequests,
      urgency: "HIGH",
      href: "/admin/payments?tab=payouts",
      description:
        "Review partner payout accounts, approve requests, and record transfers.",
    },
    {
      key: "commission_approvals",
      label: "Commissions awaiting approval",
      count: pendingCommissionApprovals,
      urgency: "NORMAL",
      href: "/admin/payments?tab=approvals",
      description: "Approve or review pending commission entries.",
    },
    {
      key: "pending_onboarding",
      label: "Schools pending onboarding",
      count: pendingOnboarding,
      urgency: "NORMAL",
      href: "/admin/clients/onboarding",
      description:
        "Track setup checklists and manual School ERP activation details.",
    },
    {
      key: "support_tickets",
      label: "Open partner support tickets",
      count: openSupportTickets,
      urgency: "NORMAL",
      href: "/admin/support",
      description:
        "Respond to active questions and issue escalations from partners.",
    },
    {
      key: "expiring_subscriptions",
      label: "Subscriptions expiring within 30 days",
      count: expiringSubscriptionsCount,
      urgency: "NORMAL",
      href: "/admin/clients",
      description: "Follow up on upcoming renewals with assigned partners.",
    },
    {
      key: "expired_ownership",
      label: "Expired lead ownership reviews",
      count: expiredOwnershipLeads,
      urgency: "NORMAL",
      href: "/admin/leads",
      description: "Review leads whose reservation period has expired.",
    },
  ];

  const attentionItems = attentionCandidates.filter((item) => item.count > 0);

  return {
    range,
    kpis: {
      totalPartners,
      activePartners,
      totalLeads,
      interestedLeads,
      scheduledDemos,
      convertedSchools,
      activeSubscriptions,
      schoolsUnderOnboarding,
      totalContractValue: totalContractValue.toFixed(2),
      collectedRevenue: collectedRevenue.toFixed(2),
      outstandingClientPayments: outstandingClientPayments.toFixed(2),
      refundsAndReversals: refundsAndReversals.toFixed(2),
      pendingCommission: pendingCommission.toFixed(2),
      approvedUnpaidCommission: approvedUnpaidCommission.toFixed(2),
      totalPaidCommission: totalPaidCommission.toFixed(2),
      pendingPayoutRequests: pendingPayoutAgg._count._all,
      pendingPayoutAmount: toDec(pendingPayoutAgg._sum.requestedAmount).toFixed(
        2,
      ),
      openSupportTickets,
    },
    attentionItems,
    charts: {
      revenuePerformance,
      schoolAcquisition,
      salesPipeline,
      commissionAndPayouts,
    },
    upcomingRenewals: upcomingRenewals.map((r) => ({
      id: r.id,
      planName: r.planNameSnapshot,
      endDate: r.endDate ? r.endDate.toISOString() : null,
      clientId: r.client.id,
      clientCode: r.client.clientCode,
      schoolName: r.client.schoolName,
      partnerName: r.client.salesPartner.user.fullName,
      partnerCode: r.client.salesPartner.partnerCode,
    })),
    activeAnnouncements: activeAnnouncements.map((a) => ({
      id: a.id,
      title: a.title,
      content: a.content,
      priority: a.priority,
      audience: a.audience,
      publishedAt: a.publishedAt ? a.publishedAt.toISOString() : null,
    })),
  };
}
