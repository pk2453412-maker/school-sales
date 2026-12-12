import { Prisma } from "@prisma/client";
import type { CommissionPaymentType, LeadSource } from "@prisma/client";

export type CommissionRuleCandidate = {
  id: string;
  name: string;
  leadSource: LeadSource | null;
  partnerId: string | null;
  pricingPlanId: string | null;
  rate: Prisma.Decimal;
  priority: number;
  applicablePaymentType: CommissionPaymentType;
  version: number;
  isActive: boolean;
  effectiveFrom: Date;
  effectiveUntil: Date | null;
  createdAt: Date;
};

export function roundHalfUp2(value: Prisma.Decimal): Prisma.Decimal {
  return value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

export function scoreCommissionRule(
  rule: CommissionRuleCandidate,
  context: {
    partnerId: string;
    leadSource: LeadSource;
    pricingPlanId: string;
    paymentType: "INITIAL" | "RENEWAL";
    at: Date;
  },
): number | null {
  if (!rule.isActive) return null;
  if (rule.effectiveFrom > context.at) return null;
  if (rule.effectiveUntil && rule.effectiveUntil <= context.at) return null;
  if (
    rule.applicablePaymentType !== "ALL" &&
    rule.applicablePaymentType !== context.paymentType
  ) {
    return null;
  }
  if (rule.partnerId !== null && rule.partnerId !== context.partnerId) {
    return null;
  }
  if (rule.leadSource !== null && rule.leadSource !== context.leadSource) {
    return null;
  }
  if (
    rule.pricingPlanId !== null &&
    rule.pricingPlanId !== context.pricingPlanId
  ) {
    return null;
  }

  let specificity = 0;
  if (rule.partnerId !== null) specificity += 400;
  if (rule.pricingPlanId !== null) specificity += 200;
  if (rule.leadSource !== null) specificity += 100;
  if (rule.applicablePaymentType !== "ALL") specificity += 50;
  return specificity;
}

export function selectApplicableCommissionRule(
  rules: CommissionRuleCandidate[],
  context: {
    partnerId: string;
    leadSource: LeadSource;
    pricingPlanId: string;
    paymentType: "INITIAL" | "RENEWAL";
    at: Date;
  },
): CommissionRuleCandidate | null {
  const matched: { rule: CommissionRuleCandidate; specificity: number }[] = [];
  for (const rule of rules) {
    const specificity = scoreCommissionRule(rule, context);
    if (specificity !== null) matched.push({ rule, specificity });
  }
  if (!matched.length) return null;

  matched.sort((a, b) => {
    if (b.specificity !== a.specificity) return b.specificity - a.specificity;
    if (a.rule.priority !== b.rule.priority) {
      return a.rule.priority - b.rule.priority;
    }
    if (b.rule.effectiveFrom.getTime() !== a.rule.effectiveFrom.getTime()) {
      return b.rule.effectiveFrom.getTime() - a.rule.effectiveFrom.getTime();
    }
    if (b.rule.version !== a.rule.version)
      return b.rule.version - a.rule.version;
    return b.rule.createdAt.getTime() - a.rule.createdAt.getTime();
  });

  return matched[0].rule;
}

export function calculateEligibleCommissionBase(input: {
  paymentAmount: Prisma.Decimal;
  quotationTotal: Prisma.Decimal;
  quotationTax: Prisma.Decimal;
  excludeTax: boolean;
  previouslyCommissionedEligible: Prisma.Decimal;
}): Prisma.Decimal {
  if (
    !input.paymentAmount.greaterThan(0) ||
    !input.quotationTotal.greaterThan(0)
  ) {
    return new Prisma.Decimal(0);
  }
  if (!input.excludeTax || !input.quotationTax.greaterThan(0)) {
    return roundHalfUp2(input.paymentAmount);
  }

  const commissionableTotal = Prisma.Decimal.max(
    new Prisma.Decimal(0),
    input.quotationTotal.sub(input.quotationTax),
  );
  if (!commissionableTotal.greaterThan(0)) return new Prisma.Decimal(0);

  const proportional = roundHalfUp2(
    input.paymentAmount.mul(commissionableTotal).div(input.quotationTotal),
  );
  const remainingCap = Prisma.Decimal.max(
    new Prisma.Decimal(0),
    commissionableTotal.sub(input.previouslyCommissionedEligible),
  );
  return Prisma.Decimal.min(proportional, remainingCap);
}

export function calculateCommissionAmount(
  eligibleAmount: Prisma.Decimal,
  ratePercent: Prisma.Decimal,
): Prisma.Decimal {
  if (!eligibleAmount.greaterThan(0) || !ratePercent.greaterThan(0)) {
    return new Prisma.Decimal(0);
  }
  return roundHalfUp2(eligibleAmount.mul(ratePercent).div(100));
}

export function computePartnerCommissionSummary(
  transactions: {
    id: string;
    commissionAmount: Prisma.Decimal;
    status: string;
    adjustments: { adjustmentAmount: Prisma.Decimal }[];
    allocations: {
      allocatedAmount: Prisma.Decimal;
      payoutRequest: { status: string };
    }[];
  }[],
) {
  const ACTIVE_PAYOUT_STATUSES = new Set([
    "REQUESTED",
    "UNDER_REVIEW",
    "APPROVED",
    "PROCESSING",
  ]);

  let totalNetEarned = new Prisma.Decimal(0);
  let pendingApproval = new Prisma.Decimal(0);
  let approvedUnpaid = new Prisma.Decimal(0);
  let availableBeforeDeficit = new Prisma.Decimal(0);
  let payoutInProcess = new Prisma.Decimal(0);
  let totalPaid = new Prisma.Decimal(0);
  let totalAdjustments = new Prisma.Decimal(0);
  let recoverableDeficit = new Prisma.Decimal(0);

  const perTransactionAvailable = new Map<string, Prisma.Decimal>();

  for (const tx of transactions) {
    const adjustmentSum = tx.adjustments.reduce(
      (sum, adj) => sum.add(adj.adjustmentAmount),
      new Prisma.Decimal(0),
    );
    totalAdjustments = totalAdjustments.add(adjustmentSum);

    const netValue = tx.commissionAmount.add(adjustmentSum);

    let reserved = new Prisma.Decimal(0);
    let paid = new Prisma.Decimal(0);
    for (const alloc of tx.allocations) {
      if (alloc.payoutRequest.status === "PAID") {
        paid = paid.add(alloc.allocatedAmount);
      } else if (ACTIVE_PAYOUT_STATUSES.has(alloc.payoutRequest.status)) {
        reserved = reserved.add(alloc.allocatedAmount);
      }
    }

    payoutInProcess = payoutInProcess.add(reserved);
    totalPaid = totalPaid.add(paid);

    if (tx.status === "PENDING_APPROVAL") {
      pendingApproval = pendingApproval.add(
        Prisma.Decimal.max(new Prisma.Decimal(0), netValue),
      );
      continue;
    }

    if (tx.status === "REJECTED" || tx.status === "REVERSED") {
      if (paid.greaterThan(netValue)) {
        recoverableDeficit = recoverableDeficit.add(paid.sub(netValue));
      }
      continue;
    }

    // APPROVED, PARTIALLY_PAID, PAID
    totalNetEarned = totalNetEarned.add(
      Prisma.Decimal.max(new Prisma.Decimal(0), netValue),
    );
    const unpaid = Prisma.Decimal.max(
      new Prisma.Decimal(0),
      netValue.sub(paid),
    );
    approvedUnpaid = approvedUnpaid.add(unpaid);

    const txAvailable = Prisma.Decimal.max(
      new Prisma.Decimal(0),
      netValue.sub(paid).sub(reserved),
    );
    perTransactionAvailable.set(tx.id, txAvailable);
    availableBeforeDeficit = availableBeforeDeficit.add(txAvailable);

    if (paid.greaterThan(netValue)) {
      recoverableDeficit = recoverableDeficit.add(paid.sub(netValue));
    }
  }

  const availableForPayout = Prisma.Decimal.max(
    new Prisma.Decimal(0),
    availableBeforeDeficit.sub(recoverableDeficit),
  );

  return {
    totalNetEarned: roundHalfUp2(totalNetEarned),
    pendingApproval: roundHalfUp2(pendingApproval),
    approvedUnpaid: roundHalfUp2(approvedUnpaid),
    availableForPayout: roundHalfUp2(availableForPayout),
    payoutInProcess: roundHalfUp2(payoutInProcess),
    totalPaid: roundHalfUp2(totalPaid),
    totalAdjustments: roundHalfUp2(totalAdjustments),
    recoverableDeficit: roundHalfUp2(recoverableDeficit),
    perTransactionAvailable,
  };
}
