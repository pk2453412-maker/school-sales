import {
  CommissionAdjustmentType,
  CommissionPaymentType,
  CommissionStatus,
  LeadSource,
  Prisma,
} from "@prisma/client";
import { db } from "@/lib/db";
import { logEvent } from "@/lib/logger";
import { recordLeadActivity } from "@/features/leads/services/activity.service";
import {
  calculateCommissionAmount,
  calculateEligibleCommissionBase,
  computePartnerCommissionSummary,
  roundHalfUp2,
  selectApplicableCommissionRule,
} from "./commission.calculator";
import { commissionPolicySchema } from "./commission.validation";
import { z } from "zod";

export const COMMISSION_POLICY_KEY = "commissions.policy.v1";

export type CommissionPolicy = z.infer<typeof commissionPolicySchema>;

export const DEFAULT_COMMISSION_POLICY: CommissionPolicy = {
  renewalCommissionEnabled: false,
  excludeTaxesFromCommission: true,
  autoApproveCommissions: false,
  minimumPayoutAmount: "1000.00",
  payoutScheduleNote:
    "Payout requests are reviewed and processed manually by administration after bank account verification.",
  supportedPayoutMethods: ["BANK_TRANSFER", "UPI", "NEFT", "IMPS"],
  requireVerifiedPayoutAccount: true,
};

export async function getCommissionPolicy(
  client: typeof db | Prisma.TransactionClient = db,
): Promise<CommissionPolicy> {
  const setting = await client.systemSetting.findUnique({
    where: { key: COMMISSION_POLICY_KEY },
    select: { value: true },
  });
  if (!setting) return DEFAULT_COMMISSION_POLICY;
  const parsed = commissionPolicySchema.safeParse(setting.value);
  return parsed.success ? parsed.data : DEFAULT_COMMISSION_POLICY;
}

export async function saveCommissionPolicy(
  input: unknown,
  adminId: string,
): Promise<
  | { kind: "success"; policy: CommissionPolicy }
  | { kind: "invalid"; error: string }
> {
  const parsed = commissionPolicySchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "invalid",
      error: parsed.error.issues[0]?.message ?? "Invalid commission policy.",
    };
  }
  await db.$transaction(async (tx) => {
    await tx.systemSetting.upsert({
      where: { key: COMMISSION_POLICY_KEY },
      create: { key: COMMISSION_POLICY_KEY, value: parsed.data },
      update: { value: parsed.data },
    });
    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: "COMMISSION_POLICY_UPDATED",
        entityType: "SystemSetting",
        entityId: COMMISSION_POLICY_KEY,
        metadata: parsed.data,
      },
    });
  });
  logEvent("info", "commission.policy_updated", { adminId });
  return { kind: "success", policy: parsed.data };
}

export async function initializeSuggestedCommissionRules(adminId: string) {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const existingCount = await tx.commissionRule.count();
    if (existingCount > 0) {
      return { kind: "already_exists" as const, created: 0 };
    }
    const defaults: {
      name: string;
      leadSource: LeadSource;
      rate: string;
      priority: number;
    }[] = [
      {
        name: "Default Self-Generated Lead Commission (30%)",
        leadSource: "SELF_GENERATED",
        rate: "30.00",
        priority: 100,
      },
      {
        name: "Default Company-Assigned Lead Commission (15%)",
        leadSource: "COMPANY_ASSIGNED",
        rate: "15.00",
        priority: 100,
      },
      {
        name: "Default Referral Acquisition Commission (5%)",
        leadSource: "REFERRAL",
        rate: "5.00",
        priority: 100,
      },
      {
        name: "Default Website Enquiry Commission (5%)",
        leadSource: "WEBSITE_ENQUIRY",
        rate: "5.00",
        priority: 100,
      },
    ];
    await tx.commissionRule.createMany({
      data: defaults.map((item) => ({
        name: item.name,
        leadSource: item.leadSource,
        rate: new Prisma.Decimal(item.rate),
        priority: item.priority,
        applicablePaymentType: "INITIAL",
        version: 1,
        isActive: true,
        effectiveFrom: now,
        createdById: adminId,
      })),
    });
    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: "COMMISSION_DEFAULT_RULES_INITIALIZED",
        entityType: "CommissionRule",
        metadata: { count: defaults.length },
      },
    });
    return { kind: "success" as const, created: defaults.length };
  });
}

function datesOverlap(
  aStart: Date,
  aEnd: Date | null,
  bStart: Date,
  bEnd: Date | null,
): boolean {
  const aEndMs = aEnd ? aEnd.getTime() : Number.POSITIVE_INFINITY;
  const bEndMs = bEnd ? bEnd.getTime() : Number.POSITIVE_INFINITY;
  return aStart.getTime() < bEndMs && bStart.getTime() < aEndMs;
}

export async function createCommissionRule(
  input: {
    name: string;
    leadSource?: LeadSource | null;
    partnerId?: string | null;
    pricingPlanId?: string | null;
    rate: string;
    priority: number;
    applicablePaymentType: CommissionPaymentType;
    effectiveFrom: Date;
    effectiveUntil?: Date | null;
  },
  adminId: string,
) {
  if (input.effectiveUntil && input.effectiveUntil <= input.effectiveFrom) {
    return { kind: "invalid_dates" as const };
  }
  return db.$transaction(async (tx) => {
    const scopeLockKey = `commission-rule:${input.partnerId ?? "*"}:${input.leadSource ?? "*"}:${input.pricingPlanId ?? "*"}:${input.applicablePaymentType}`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${scopeLockKey}))`;

    const existingSameScope = await tx.commissionRule.findMany({
      where: {
        isActive: true,
        partnerId: input.partnerId ?? null,
        leadSource: input.leadSource ?? null,
        pricingPlanId: input.pricingPlanId ?? null,
        applicablePaymentType: input.applicablePaymentType,
      },
      select: {
        id: true,
        name: true,
        effectiveFrom: true,
        effectiveUntil: true,
        version: true,
      },
    });

    const overlap = existingSameScope.find((rule) =>
      datesOverlap(
        input.effectiveFrom,
        input.effectiveUntil ?? null,
        rule.effectiveFrom,
        rule.effectiveUntil,
      ),
    );
    if (overlap) {
      return {
        kind: "overlapping_rule" as const,
        conflictingRuleName: overlap.name,
      };
    }

    const maxVersion = existingSameScope.reduce(
      (max, rule) => Math.max(max, rule.version),
      0,
    );

    const rule = await tx.commissionRule.create({
      data: {
        name: input.name,
        leadSource: input.leadSource ?? null,
        partnerId: input.partnerId ?? null,
        pricingPlanId: input.pricingPlanId ?? null,
        rate: new Prisma.Decimal(input.rate),
        priority: input.priority,
        applicablePaymentType: input.applicablePaymentType,
        version: maxVersion + 1,
        isActive: true,
        effectiveFrom: input.effectiveFrom,
        effectiveUntil: input.effectiveUntil ?? null,
        createdById: adminId,
      },
      select: { id: true },
    });

    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: "COMMISSION_RULE_CREATED",
        entityType: "CommissionRule",
        entityId: rule.id,
        metadata: {
          name: input.name,
          rate: input.rate,
          leadSource: input.leadSource ?? null,
          partnerId: input.partnerId ?? null,
          pricingPlanId: input.pricingPlanId ?? null,
          applicablePaymentType: input.applicablePaymentType,
        },
      },
    });
    return { kind: "success" as const, ruleId: rule.id };
  });
}

export async function toggleCommissionRuleActive(
  ruleId: string,
  isActive: boolean,
  adminId: string,
) {
  return db.$transaction(async (tx) => {
    const rule = await tx.commissionRule.findUnique({
      where: { id: ruleId },
      select: {
        id: true,
        name: true,
        isActive: true,
        partnerId: true,
        leadSource: true,
        pricingPlanId: true,
        applicablePaymentType: true,
        effectiveFrom: true,
        effectiveUntil: true,
      },
    });
    if (!rule) return { kind: "not_found" as const };
    if (rule.isActive === isActive) return { kind: "unchanged" as const };

    if (isActive) {
      const candidates = await tx.commissionRule.findMany({
        where: {
          id: { not: rule.id },
          isActive: true,
          partnerId: rule.partnerId,
          leadSource: rule.leadSource,
          pricingPlanId: rule.pricingPlanId,
          applicablePaymentType: rule.applicablePaymentType,
        },
        select: { name: true, effectiveFrom: true, effectiveUntil: true },
      });
      const conflict = candidates.find((other) =>
        datesOverlap(
          rule.effectiveFrom,
          rule.effectiveUntil,
          other.effectiveFrom,
          other.effectiveUntil,
        ),
      );
      if (conflict) {
        return {
          kind: "overlapping_rule" as const,
          conflictingRuleName: conflict.name,
        };
      }
    }

    await tx.commissionRule.update({
      where: { id: rule.id },
      data: { isActive },
    });
    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: isActive
          ? "COMMISSION_RULE_ACTIVATED"
          : "COMMISSION_RULE_DEACTIVATED",
        entityType: "CommissionRule",
        entityId: rule.id,
        metadata: { name: rule.name },
      },
    });
    return { kind: "success" as const };
  });
}

export async function generateCommissionForPaymentInTx(
  tx: Prisma.TransactionClient,
  paymentId: string,
  actorUserId: string,
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`commission:${paymentId}`}))`;

  const existing = await tx.commissionTransaction.findUnique({
    where: { clientPaymentId: paymentId },
    select: { id: true, commissionCode: true },
  });
  if (existing) {
    return { kind: "already_exists" as const, commissionId: existing.id };
  }

  const payment = await tx.clientPayment.findUnique({
    where: { id: paymentId },
    select: {
      id: true,
      paymentCode: true,
      registrationId: true,
      clientId: true,
      quotationId: true,
      subscriptionId: true,
      amount: true,
      currency: true,
      verificationStatus: true,
      reversesPaymentId: true,
      verifiedAt: true,
      reversal: { select: { id: true } },
      quotation: {
        select: {
          id: true,
          totalAmount: true,
          taxAmount: true,
          pricingPlanVersion: { select: { planId: true } },
        },
      },
      client: {
        select: {
          id: true,
          leadId: true,
          salesPartnerId: true,
          clientSource: true,
          salesPartner: { select: { userId: true } },
          subscriptions: {
            select: { id: true },
            orderBy: { createdAt: "asc" },
            take: 1,
          },
        },
      },
    },
  });

  if (!payment) return { kind: "not_found" as const };
  if (
    payment.verificationStatus !== "VERIFIED" ||
    payment.reversesPaymentId !== null ||
    payment.reversal !== null
  ) {
    return { kind: "not_eligible_payment" as const };
  }

  // Resolve client via registration if payment happened prior to client conversion
  let client = payment.client;
  if (!client) {
    const linkedClient = await tx.schoolClient.findUnique({
      where: { registrationId: payment.registrationId },
      select: {
        id: true,
        leadId: true,
        salesPartnerId: true,
        clientSource: true,
        salesPartner: { select: { userId: true } },
        subscriptions: {
          select: { id: true },
          orderBy: { createdAt: "asc" },
          take: 1,
        },
      },
    });
    if (!linkedClient) {
      return { kind: "awaiting_client_conversion" as const };
    }
    await tx.clientPayment.update({
      where: { id: payment.id },
      data: {
        clientId: linkedClient.id,
        subscriptionId:
          payment.subscriptionId ?? linkedClient.subscriptions[0]?.id ?? null,
      },
    });
    client = linkedClient;
  }

  const policy = await getCommissionPolicy(tx);
  const firstSubId = client.subscriptions[0]?.id;
  const isRenewal = Boolean(
    payment.subscriptionId &&
    firstSubId &&
    payment.subscriptionId !== firstSubId,
  );
  const paymentType: "INITIAL" | "RENEWAL" = isRenewal ? "RENEWAL" : "INITIAL";

  if (isRenewal && !policy.renewalCommissionEnabled) {
    return { kind: "renewal_disabled" as const };
  }

  const at = payment.verifiedAt ?? new Date();
  const rules = await tx.commissionRule.findMany({
    where: {
      isActive: true,
      effectiveFrom: { lte: at },
      OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: at } }],
    },
    select: {
      id: true,
      name: true,
      leadSource: true,
      partnerId: true,
      pricingPlanId: true,
      rate: true,
      priority: true,
      applicablePaymentType: true,
      version: true,
      isActive: true,
      effectiveFrom: true,
      effectiveUntil: true,
      createdAt: true,
    },
  });

  const applicableRule = selectApplicableCommissionRule(rules, {
    partnerId: client.salesPartnerId,
    leadSource: client.clientSource,
    pricingPlanId: payment.quotation.pricingPlanVersion.planId,
    paymentType,
    at,
  });

  if (!applicableRule) {
    return { kind: "no_matching_rule" as const };
  }

  const previousCommissioned = await tx.commissionTransaction.aggregate({
    where: {
      clientPayment: {
        quotationId: payment.quotationId,
        verificationStatus: "VERIFIED",
        reversesPaymentId: null,
        reversal: null,
      },
      status: { notIn: ["REJECTED", "REVERSED"] },
    },
    _sum: { eligibleAmount: true },
  });

  const eligibleAmount = calculateEligibleCommissionBase({
    paymentAmount: payment.amount,
    quotationTotal: payment.quotation.totalAmount,
    quotationTax: payment.quotation.taxAmount,
    excludeTax: policy.excludeTaxesFromCommission,
    previouslyCommissionedEligible:
      previousCommissioned._sum.eligibleAmount ?? new Prisma.Decimal(0),
  });

  const commissionAmount = calculateCommissionAmount(
    eligibleAmount,
    applicableRule.rate,
  );

  const seqRows = await tx.$queryRaw<{ value: bigint }[]>`
    SELECT nextval('commission_code_seq') AS value
  `;
  const seqVal = seqRows[0]?.value;
  if (seqVal === undefined) {
    throw new Error("Commission code sequence returned no value.");
  }

  const now = new Date();
  const commissionCode = `COM-${now.getUTCFullYear()}-${seqVal
    .toString()
    .padStart(6, "0")}`;
  const status: CommissionStatus = policy.autoApproveCommissions
    ? "APPROVED"
    : "PENDING_APPROVAL";

  const commission = await tx.commissionTransaction.create({
    data: {
      commissionCode,
      partnerId: client.salesPartnerId,
      clientId: client.id,
      clientPaymentId: payment.id,
      commissionRuleId: applicableRule.id,
      commissionRateSnapshot: applicableRule.rate,
      eligibleAmount,
      commissionAmount,
      currency: payment.currency,
      leadSourceSnapshot: client.clientSource,
      paymentType,
      status,
      approvedById: status === "APPROVED" ? actorUserId : null,
      approvedAt: status === "APPROVED" ? now : null,
      createdAt: now,
    },
    select: {
      id: true,
      commissionCode: true,
      commissionAmount: true,
      status: true,
      partner: { select: { userId: true } },
    },
  });

  await tx.clientActivity.create({
    data: {
      clientId: client.id,
      performedById: actorUserId,
      activityType: "COMMISSION_GENERATED",
      description: `Generated commission ${commissionCode} (${commissionAmount.toFixed(2)} ${payment.currency}) from verified payment ${payment.paymentCode}.`,
      metadata: {
        commissionId: commission.id,
        commissionCode,
        rate: applicableRule.rate.toFixed(2),
        eligibleAmount: eligibleAmount.toFixed(2),
        commissionAmount: commissionAmount.toFixed(2),
        status,
      },
      createdAt: now,
    },
  });

  await recordLeadActivity(tx, {
    leadId: client.leadId,
    performedById: actorUserId,
    activityType: "COMMISSION_GENERATED",
    description: `Generated commission ${commissionCode} from verified payment ${payment.paymentCode}.`,
    metadata: {
      commissionId: commission.id,
      commissionCode,
      commissionAmount: commissionAmount.toFixed(2),
      status,
    },
    at: now,
  });

  await tx.activityLog.create({
    data: {
      userId: actorUserId,
      action: "COMMISSION_GENERATED",
      entityType: "CommissionTransaction",
      entityId: commission.id,
      metadata: {
        commissionCode,
        paymentId: payment.id,
        clientId: client.id,
        partnerId: client.salesPartnerId,
        rate: applicableRule.rate.toFixed(2),
        eligibleAmount: eligibleAmount.toFixed(2),
        commissionAmount: commissionAmount.toFixed(2),
        status,
      },
      createdAt: now,
    },
  });

  return {
    kind: "created" as const,
    commissionId: commission.id,
    commissionCode: commission.commissionCode,
    partnerUserId: commission.partner.userId,
    amount: commission.commissionAmount.toFixed(2),
    status: commission.status,
  };
}

export async function handlePaymentReversalInTx(
  tx: Prisma.TransactionClient,
  reversalPaymentId: string,
  reason: string,
  actorUserId: string,
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`commission-reversal:${reversalPaymentId}`}))`;

  const existingAdj = await tx.commissionAdjustment.findUnique({
    where: { sourcePaymentId: reversalPaymentId },
    select: { id: true },
  });
  if (existingAdj) return { kind: "already_processed" as const };

  const reversal = await tx.clientPayment.findUnique({
    where: { id: reversalPaymentId },
    select: {
      id: true,
      paymentCode: true,
      reversesPaymentId: true,
      verificationStatus: true,
    },
  });
  if (
    !reversal ||
    reversal.verificationStatus !== "REVERSED" ||
    !reversal.reversesPaymentId
  ) {
    return { kind: "not_applicable" as const };
  }

  const commission = await tx.commissionTransaction.findUnique({
    where: { clientPaymentId: reversal.reversesPaymentId },
    select: {
      id: true,
      commissionCode: true,
      partnerId: true,
      clientId: true,
      commissionAmount: true,
      status: true,
      client: { select: { leadId: true } },
      payoutAllocations: {
        where: { payoutRequest: { status: "PAID" } },
        select: { allocatedAmount: true },
      },
    },
  });
  if (!commission) return { kind: "no_commission_to_reverse" as const };

  const paidTotal = commission.payoutAllocations.reduce(
    (sum, item) => sum.add(item.allocatedAmount),
    new Prisma.Decimal(0),
  );
  const now = new Date();
  const adjustmentAmount = commission.commissionAmount.negated();

  await tx.commissionAdjustment.create({
    data: {
      commissionTransactionId: commission.id,
      adjustmentAmount,
      adjustmentType: "PAYMENT_REVERSAL",
      reason: `Payment reversal ${reversal.paymentCode}: ${reason}`,
      sourcePaymentId: reversal.id,
      createdById: actorUserId,
      createdAt: now,
    },
  });

  if (
    (commission.status === "PENDING_APPROVAL" ||
      commission.status === "APPROVED") &&
    paidTotal.equals(0)
  ) {
    await tx.commissionTransaction.update({
      where: { id: commission.id },
      data: { status: "REVERSED", updatedAt: now },
    });
  }

  await recordLeadActivity(tx, {
    leadId: commission.client.leadId,
    performedById: actorUserId,
    activityType: "COMMISSION_ADJUSTED",
    description: `Recorded payment reversal adjustment for commission ${commission.commissionCode}.`,
    metadata: {
      commissionId: commission.id,
      adjustmentAmount: adjustmentAmount.toFixed(2),
      reversalPaymentCode: reversal.paymentCode,
    },
    at: now,
  });

  await tx.activityLog.create({
    data: {
      userId: actorUserId,
      action: "COMMISSION_PAYMENT_REVERSAL_ADJUSTED",
      entityType: "CommissionTransaction",
      entityId: commission.id,
      metadata: {
        commissionCode: commission.commissionCode,
        adjustmentAmount: adjustmentAmount.toFixed(2),
        paidTotal: paidTotal.toFixed(2),
      },
      createdAt: now,
    },
  });

  return { kind: "adjusted" as const, commissionId: commission.id };
}

export async function reviewCommissionTransaction(
  commissionId: string,
  decision: "APPROVE" | "REJECT",
  reason: string,
  adminId: string,
) {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`commission-review:${commissionId}`}))`;
    const commission = await tx.commissionTransaction.findUnique({
      where: { id: commissionId },
      select: {
        id: true,
        commissionCode: true,
        status: true,
        commissionAmount: true,
        currency: true,
        partnerId: true,
        partner: { select: { userId: true } },
        client: { select: { leadId: true, schoolName: true } },
      },
    });
    if (!commission) return { kind: "not_found" as const };
    if (commission.status !== "PENDING_APPROVAL") {
      return { kind: "invalid_status" as const };
    }
    const now = new Date();
    const nextStatus: CommissionStatus =
      decision === "APPROVE" ? "APPROVED" : "REJECTED";
    await tx.commissionTransaction.update({
      where: { id: commission.id },
      data: {
        status: nextStatus,
        approvedById: adminId,
        approvedAt: now,
        rejectionReason: decision === "REJECT" ? reason.trim() : null,
        updatedAt: now,
      },
    });
    await recordLeadActivity(tx, {
      leadId: commission.client.leadId,
      performedById: adminId,
      activityType: "COMMISSION_APPROVED",
      description:
        decision === "APPROVE"
          ? `Approved commission ${commission.commissionCode}.`
          : `Rejected commission ${commission.commissionCode}.`,
      metadata: {
        commissionId: commission.id,
        decision,
        reason,
      },
      at: now,
    });
    await tx.activityLog.create({
      data: {
        userId: adminId,
        action:
          decision === "APPROVE"
            ? "COMMISSION_APPROVED"
            : "COMMISSION_REJECTED",
        entityType: "CommissionTransaction",
        entityId: commission.id,
        metadata: {
          commissionCode: commission.commissionCode,
          reason,
        },
        createdAt: now,
      },
    });
    return {
      kind: "success" as const,
      commissionCode: commission.commissionCode,
      partnerUserId: commission.partner.userId,
      schoolName: commission.client.schoolName,
      amount: commission.commissionAmount.toFixed(2),
      currency: commission.currency,
      decision,
    };
  });
}

export async function createManualCommissionAdjustment(
  input: {
    commissionTransactionId: string;
    adjustmentAmount: string;
    adjustmentType: CommissionAdjustmentType;
    reason: string;
  },
  adminId: string,
) {
  const delta = roundHalfUp2(new Prisma.Decimal(input.adjustmentAmount));
  if (delta.equals(0)) return { kind: "invalid_amount" as const };

  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`commission-adj:${input.commissionTransactionId}`}))`;
    const commission = await tx.commissionTransaction.findUnique({
      where: { id: input.commissionTransactionId },
      select: {
        id: true,
        commissionCode: true,
        commissionAmount: true,
        status: true,
        client: { select: { leadId: true } },
        adjustments: { select: { adjustmentAmount: true } },
      },
    });
    if (!commission) return { kind: "not_found" as const };
    if (commission.status === "REJECTED") {
      return { kind: "invalid_status" as const };
    }

    const currentAdj = commission.adjustments.reduce(
      (sum, item) => sum.add(item.adjustmentAmount),
      new Prisma.Decimal(0),
    );
    const nextNet = commission.commissionAmount.add(currentAdj).add(delta);
    if (nextNet.lessThan(0) && input.adjustmentType !== "RECOVERY") {
      return { kind: "exceeds_commission" as const };
    }

    const now = new Date();
    await tx.commissionAdjustment.create({
      data: {
        commissionTransactionId: commission.id,
        adjustmentAmount: delta,
        adjustmentType: input.adjustmentType,
        reason: input.reason,
        createdById: adminId,
        createdAt: now,
      },
    });
    await recordLeadActivity(tx, {
      leadId: commission.client.leadId,
      performedById: adminId,
      activityType: "COMMISSION_ADJUSTED",
      description: `Recorded ${input.adjustmentType.toLowerCase().replaceAll("_", " ")} (${delta.toFixed(2)}) for ${commission.commissionCode}.`,
      metadata: {
        commissionId: commission.id,
        adjustmentAmount: delta.toFixed(2),
        reason: input.reason,
      },
      at: now,
    });
    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: "COMMISSION_ADJUSTMENT_CREATED",
        entityType: "CommissionTransaction",
        entityId: commission.id,
        metadata: {
          commissionCode: commission.commissionCode,
          adjustmentType: input.adjustmentType,
          adjustmentAmount: delta.toFixed(2),
          reason: input.reason,
        },
        createdAt: now,
      },
    });
    return { kind: "success" as const };
  });
}

export async function reconcileCommissions(actorUserId: string) {
  const report = {
    checkedPayments: 0,
    generated: 0,
    alreadyPresent: 0,
    skippedAwaitingClient: 0,
    skippedNoRule: 0,
    skippedRenewalDisabled: 0,
    reversalsProcessed: 0,
    errors: 0,
    missingRulePaymentCodes: [] as string[],
  };

  // 1. Missing commissions for verified non-reversed payments
  const verifiedPayments = await db.clientPayment.findMany({
    where: {
      verificationStatus: "VERIFIED",
      reversesPaymentId: null,
      reversal: null,
      commissionTransaction: null,
    },
    select: { id: true, paymentCode: true },
    orderBy: { verifiedAt: "asc" },
    take: 500,
  });

  for (const payment of verifiedPayments) {
    report.checkedPayments += 1;
    try {
      const outcome = await db.$transaction((tx) =>
        generateCommissionForPaymentInTx(tx, payment.id, actorUserId),
      );
      if (outcome.kind === "created") report.generated += 1;
      else if (outcome.kind === "already_exists") report.alreadyPresent += 1;
      else if (outcome.kind === "awaiting_client_conversion") {
        report.skippedAwaitingClient += 1;
      } else if (outcome.kind === "no_matching_rule") {
        report.skippedNoRule += 1;
        report.missingRulePaymentCodes.push(payment.paymentCode);
      } else if (outcome.kind === "renewal_disabled") {
        report.skippedRenewalDisabled += 1;
      }
    } catch (error) {
      report.errors += 1;
      logEvent("error", "commission.reconcile_payment_failed", {
        paymentId: payment.id,
        error,
      });
    }
  }

  // 2. Unprocessed payment reversals
  const reversals = await db.clientPayment.findMany({
    where: {
      verificationStatus: "REVERSED",
      reversesPaymentId: { not: null },
      commissionAdjustments: { none: {} },
    },
    select: { id: true },
    orderBy: { createdAt: "asc" },
    take: 200,
  });

  for (const rev of reversals) {
    try {
      const outcome = await db.$transaction((tx) =>
        handlePaymentReversalInTx(
          tx,
          rev.id,
          "Automated commission reversal reconciliation",
          actorUserId,
        ),
      );
      if (outcome.kind === "adjusted") report.reversalsProcessed += 1;
    } catch (error) {
      report.errors += 1;
      logEvent("error", "commission.reconcile_reversal_failed", {
        reversalPaymentId: rev.id,
        error,
      });
    }
  }

  await db.activityLog.create({
    data: {
      userId: actorUserId,
      action: "COMMISSION_RECONCILIATION_RUN",
      entityType: "CommissionTransaction",
      metadata: report,
    },
  });

  logEvent("info", "commission.reconcile_completed", report);
  return report;
}

export async function getPartnerEarningsSummary(partnerId: string) {
  const [transactions, payouts, policy, verifiedAccounts] = await Promise.all([
    db.commissionTransaction.findMany({
      where: { partnerId },
      select: {
        id: true,
        commissionCode: true,
        commissionAmount: true,
        status: true,
        createdAt: true,
        adjustments: { select: { adjustmentAmount: true } },
        payoutAllocations: {
          select: {
            allocatedAmount: true,
            payoutRequest: { select: { status: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.payoutRequest.findMany({
      where: { partnerId },
      select: {
        id: true,
        payoutCode: true,
        requestedAmount: true,
        currency: true,
        status: true,
        requestedAt: true,
        reviewedAt: true,
        rejectionReason: true,
        payoutAccountSnapshot: true,
        payoutTransaction: {
          select: {
            paymentMethod: true,
            transactionReference: true,
            paidAt: true,
            amount: true,
          },
        },
      },
      orderBy: { requestedAt: "desc" },
      take: 50,
    }),
    getCommissionPolicy(),
    db.partnerPayoutAccount.count({
      where: { partnerId, verificationStatus: "VERIFIED" },
    }),
  ]);

  const summary = computePartnerCommissionSummary(
    transactions.map((t) => ({
      id: t.id,
      commissionAmount: t.commissionAmount,
      status: t.status,
      adjustments: t.adjustments,
      allocations: t.payoutAllocations,
    })),
  );

  // Compute current calendar month earnings (Asia/Kolkata or UTC aligned)
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const monthlyEarnings = transactions
    .filter(
      (tx) =>
        tx.createdAt >= monthStart &&
        ["APPROVED", "PARTIALLY_PAID", "PAID"].includes(tx.status),
    )
    .reduce(
      (sum, tx) =>
        sum.add(
          tx.commissionAmount.add(
            tx.adjustments.reduce(
              (a, adj) => a.add(adj.adjustmentAmount),
              new Prisma.Decimal(0),
            ),
          ),
        ),
      new Prisma.Decimal(0),
    );

  // Build daily earnings time series for chart (last 90 days)
  const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const dailyMap = new Map<string, Prisma.Decimal>();
  for (const tx of transactions) {
    if (
      tx.createdAt >= ninetyDaysAgo &&
      ["APPROVED", "PARTIALLY_PAID", "PAID"].includes(tx.status)
    ) {
      const dateKey = tx.createdAt.toISOString().slice(0, 10);
      const net = tx.commissionAmount.add(
        tx.adjustments.reduce(
          (a, adj) => a.add(adj.adjustmentAmount),
          new Prisma.Decimal(0),
        ),
      );
      dailyMap.set(
        dateKey,
        (dailyMap.get(dateKey) ?? new Prisma.Decimal(0)).add(
          Prisma.Decimal.max(new Prisma.Decimal(0), net),
        ),
      );
    }
  }

  return {
    ...summary,
    monthlyEarnings: roundHalfUp2(monthlyEarnings),
    payouts,
    policy,
    hasVerifiedPayoutAccount: verifiedAccounts > 0,
    chartSeries: Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, amount]) => ({
        date,
        amount: Number(amount.toFixed(2)),
      })),
  };
}
