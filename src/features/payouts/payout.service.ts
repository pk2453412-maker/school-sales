import { PayoutPaymentMethod, PayoutStatus, Prisma } from "@prisma/client";
import { verify } from "argon2";
import { db } from "@/lib/db";
import {
  decryptSensitiveText,
  encryptSensitiveText,
  isEncryptionConfigured,
  maskBankAccountNumber,
  maskUpiId,
} from "@/lib/crypto";
import { logEvent } from "@/lib/logger";
import {
  computePartnerCommissionSummary,
  roundHalfUp2,
} from "@/features/commissions/commission.calculator";
import { getCommissionPolicy } from "@/features/commissions/commission.service";

export async function getPartnerPayoutAccounts(partnerId: string) {
  return db.partnerPayoutAccount.findMany({
    where: { partnerId },
    select: {
      id: true,
      accountHolderName: true,
      bankName: true,
      maskedAccountNumber: true,
      ifscCode: true,
      maskedUpiId: true,
      verificationStatus: true,
      rejectionReason: true,
      isDefault: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });
}

export async function savePartnerPayoutAccount(
  input: {
    accountHolderName: string;
    bankName: string;
    accountNumber: string;
    ifscCode: string;
    upiId?: string;
    currentPassword: string;
  },
  partnerId: string,
  userId: string,
) {
  if (!isEncryptionConfigured()) {
    return { kind: "encryption_not_configured" as const };
  }

  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, passwordHash: true, status: true },
  });
  if (!user || user.status !== "ACTIVE") {
    return { kind: "unauthorized" as const };
  }
  const passwordValid = await verify(user.passwordHash, input.currentPassword);
  if (!passwordValid) {
    return { kind: "invalid_password" as const };
  }

  const encryptedAccountNumber = encryptSensitiveText(input.accountNumber);
  const maskedAccountNumber = maskBankAccountNumber(input.accountNumber);
  const encryptedUpiId = input.upiId ? encryptSensitiveText(input.upiId) : null;
  const maskedUpiId = input.upiId ? maskUpiId(input.upiId) : null;
  const now = new Date();

  const account = await db.$transaction(async (tx) => {
    await tx.partnerPayoutAccount.updateMany({
      where: { partnerId, isDefault: true },
      data: { isDefault: false },
    });
    const created = await tx.partnerPayoutAccount.create({
      data: {
        partnerId,
        accountHolderName: input.accountHolderName.trim(),
        bankName: input.bankName.trim(),
        encryptedAccountNumber,
        maskedAccountNumber,
        ifscCode: input.ifscCode.trim().toUpperCase(),
        encryptedUpiId,
        maskedUpiId,
        verificationStatus: "PENDING",
        isDefault: true,
        createdAt: now,
      },
      select: { id: true, maskedAccountNumber: true, bankName: true },
    });
    await tx.activityLog.create({
      data: {
        userId,
        action: "PAYOUT_ACCOUNT_ADDED",
        entityType: "PartnerPayoutAccount",
        entityId: created.id,
        metadata: {
          bankName: created.bankName,
          maskedAccountNumber: created.maskedAccountNumber,
        },
        createdAt: now,
      },
    });
    return created;
  });

  logEvent("info", "payout.account_saved", {
    partnerId,
    accountId: account.id,
  });

  return { kind: "success" as const, accountId: account.id, email: user.email };
}

export async function reviewPartnerPayoutAccount(
  accountId: string,
  decision: "VERIFY" | "REJECT",
  reason: string,
  adminId: string,
) {
  return db.$transaction(async (tx) => {
    const account = await tx.partnerPayoutAccount.findUnique({
      where: { id: accountId },
      select: {
        id: true,
        partnerId: true,
        bankName: true,
        maskedAccountNumber: true,
        partner: { select: { userId: true } },
      },
    });
    if (!account) return { kind: "not_found" as const };
    const now = new Date();
    const status = decision === "VERIFY" ? "VERIFIED" : "REJECTED";
    await tx.partnerPayoutAccount.update({
      where: { id: account.id },
      data: {
        verificationStatus: status,
        verifiedById: adminId,
        verifiedAt: now,
        rejectionReason: decision === "REJECT" ? reason.trim() : null,
      },
    });
    await tx.activityLog.create({
      data: {
        userId: adminId,
        action:
          decision === "VERIFY"
            ? "PAYOUT_ACCOUNT_VERIFIED"
            : "PAYOUT_ACCOUNT_REJECTED",
        entityType: "PartnerPayoutAccount",
        entityId: account.id,
        metadata: { reason, maskedAccountNumber: account.maskedAccountNumber },
        createdAt: now,
      },
    });
    return {
      kind: "success" as const,
      partnerUserId: account.partner.userId,
      status,
      bankName: account.bankName,
    };
  });
}

export async function revealPayoutAccountForAdmin(
  accountId: string,
  adminId: string,
) {
  if (!isEncryptionConfigured()) {
    return { kind: "encryption_not_configured" as const };
  }
  const account = await db.partnerPayoutAccount.findUnique({
    where: { id: accountId },
    select: {
      id: true,
      accountHolderName: true,
      bankName: true,
      ifscCode: true,
      encryptedAccountNumber: true,
      encryptedUpiId: true,
      maskedAccountNumber: true,
    },
  });
  if (!account) return { kind: "not_found" as const };

  const accountNumber = decryptSensitiveText(account.encryptedAccountNumber);
  const upiId = account.encryptedUpiId
    ? decryptSensitiveText(account.encryptedUpiId)
    : null;

  await db.activityLog.create({
    data: {
      userId: adminId,
      action: "ADMIN_VIEWED_PAYOUT_ACCOUNT",
      entityType: "PartnerPayoutAccount",
      entityId: account.id,
      metadata: { maskedAccountNumber: account.maskedAccountNumber },
    },
  });
  logEvent("info", "admin.payout_account_revealed", {
    adminId,
    accountId: account.id,
  });

  return {
    kind: "success" as const,
    accountHolderName: account.accountHolderName,
    bankName: account.bankName,
    ifscCode: account.ifscCode,
    accountNumber,
    upiId,
  };
}

export async function createPartnerPayoutRequest(
  input: {
    payoutAccountId: string;
    requestedAmount: string;
    idempotencyKey: string;
  },
  partnerId: string,
  userId: string,
) {
  const requestedAmount = roundHalfUp2(
    new Prisma.Decimal(input.requestedAmount),
  );
  if (!requestedAmount.greaterThan(0)) {
    return { kind: "invalid_amount" as const };
  }

  return db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payout:${partnerId}`}))`;

      const existing = await tx.payoutRequest.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        select: { id: true, payoutCode: true },
      });
      if (existing) {
        return {
          kind: "duplicate_submission" as const,
          payoutId: existing.id,
          payoutCode: existing.payoutCode,
        };
      }

      const partner = await tx.salesPartner.findUnique({
        where: { id: partnerId },
        select: {
          id: true,
          user: { select: { status: true, fullName: true } },
        },
      });
      const policy = await getCommissionPolicy(tx);
      const account = await tx.partnerPayoutAccount.findFirst({
        where: { id: input.payoutAccountId, partnerId },
        select: {
          id: true,
          accountHolderName: true,
          bankName: true,
          maskedAccountNumber: true,
          ifscCode: true,
          maskedUpiId: true,
          verificationStatus: true,
        },
      });

      if (!partner || partner.user.status !== "ACTIVE") {
        return { kind: "unauthorized" as const };
      }
      if (!account) {
        return { kind: "account_not_found" as const };
      }
      if (
        policy.requireVerifiedPayoutAccount &&
        account.verificationStatus !== "VERIFIED"
      ) {
        return { kind: "account_not_verified" as const };
      }
      if (account.verificationStatus === "REJECTED") {
        return { kind: "account_rejected" as const };
      }

      const minimumPayout = new Prisma.Decimal(policy.minimumPayoutAmount);
      if (requestedAmount.lessThan(minimumPayout)) {
        return {
          kind: "below_minimum" as const,
          minimumAmount: minimumPayout.toFixed(2),
        };
      }

      const transactions = await tx.commissionTransaction.findMany({
        where: {
          partnerId,
          status: {
            in: ["APPROVED", "PARTIALLY_PAID", "PAID", "REJECTED", "REVERSED"],
          },
        },
        select: {
          id: true,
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
        orderBy: { createdAt: "asc" },
      });

      const summary = computePartnerCommissionSummary(
        transactions.map((t) => ({
          id: t.id,
          commissionAmount: t.commissionAmount,
          status: t.status,
          adjustments: t.adjustments,
          allocations: t.payoutAllocations,
        })),
      );

      if (requestedAmount.greaterThan(summary.availableForPayout)) {
        return {
          kind: "insufficient_balance" as const,
          availableBalance: summary.availableForPayout.toFixed(2),
        };
      }

      // Allocate requestedAmount FIFO across transactions with positive available amount
      let remainingToAllocate = requestedAmount;
      const allocations: {
        commissionTransactionId: string;
        allocatedAmount: Prisma.Decimal;
      }[] = [];
      for (const txRow of transactions) {
        if (!remainingToAllocate.greaterThan(0)) break;
        const available = summary.perTransactionAvailable.get(txRow.id);
        if (!available || !available.greaterThan(0)) continue;
        const chunk = Prisma.Decimal.min(remainingToAllocate, available);
        allocations.push({
          commissionTransactionId: txRow.id,
          allocatedAmount: roundHalfUp2(chunk),
        });
        remainingToAllocate = roundHalfUp2(remainingToAllocate.sub(chunk));
      }

      if (remainingToAllocate.greaterThan(0)) {
        return {
          kind: "insufficient_balance" as const,
          availableBalance: summary.availableForPayout.toFixed(2),
        };
      }

      const seqRows = await tx.$queryRaw<{ value: bigint }[]>`
      SELECT nextval('payout_code_seq') AS value
    `;
      const seqVal = seqRows[0]?.value;
      if (seqVal === undefined) {
        throw new Error("Payout code sequence returned no value.");
      }
      const now = new Date();
      const payoutCode = `PAYOUT-${now.getUTCFullYear()}-${seqVal
        .toString()
        .padStart(6, "0")}`;

      const request = await tx.payoutRequest.create({
        data: {
          payoutCode,
          partnerId,
          payoutAccountId: account.id,
          requestedAmount,
          currency: "INR",
          status: "REQUESTED",
          payoutAccountSnapshot: {
            accountHolderName: account.accountHolderName,
            bankName: account.bankName,
            maskedAccountNumber: account.maskedAccountNumber,
            ifscCode: account.ifscCode,
            maskedUpiId: account.maskedUpiId,
            verificationStatus: account.verificationStatus,
          },
          idempotencyKey: input.idempotencyKey,
          requestedAt: now,
          allocations: {
            create: allocations,
          },
        },
        select: { id: true, payoutCode: true },
      });

      await tx.activityLog.create({
        data: {
          userId,
          action: "PAYOUT_REQUEST_SUBMITTED",
          entityType: "PayoutRequest",
          entityId: request.id,
          metadata: {
            payoutCode,
            requestedAmount: requestedAmount.toFixed(2),
            allocationCount: allocations.length,
          },
          createdAt: now,
        },
      });

      logEvent("info", "payout.request_created", {
        payoutId: request.id,
        partnerId,
        amount: requestedAmount.toFixed(2),
      });

      return {
        kind: "success" as const,
        payoutId: request.id,
        payoutCode: request.payoutCode,
        amount: requestedAmount.toFixed(2),
      };
    },
    { maxWait: 10_000, timeout: 15_000 },
  );
}

const VALID_PAYOUT_REVIEW_TRANSITIONS: Record<PayoutStatus, PayoutStatus[]> = {
  REQUESTED: ["UNDER_REVIEW", "APPROVED", "REJECTED", "CANCELLED"],
  UNDER_REVIEW: ["APPROVED", "REJECTED", "CANCELLED"],
  APPROVED: ["PROCESSING", "REJECTED", "CANCELLED", "FAILED"],
  PROCESSING: ["REJECTED", "CANCELLED", "FAILED"],
  PAID: [],
  REJECTED: [],
  CANCELLED: [],
  FAILED: [],
};

export async function reviewPayoutRequest(
  payoutRequestId: string,
  nextStatus:
    | "UNDER_REVIEW"
    | "APPROVED"
    | "PROCESSING"
    | "REJECTED"
    | "CANCELLED"
    | "FAILED",
  reason: string,
  adminId: string,
) {
  return db.$transaction(async (tx) => {
    const request = await tx.payoutRequest.findUnique({
      where: { id: payoutRequestId },
      select: {
        id: true,
        payoutCode: true,
        partnerId: true,
        status: true,
        requestedAmount: true,
        currency: true,
        partner: { select: { userId: true } },
      },
    });
    if (!request) return { kind: "not_found" as const };
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payout:${request.partnerId}`}))`;

    if (!VALID_PAYOUT_REVIEW_TRANSITIONS[request.status].includes(nextStatus)) {
      return { kind: "invalid_status" as const };
    }
    const now = new Date();
    const updated = await tx.payoutRequest.updateMany({
      where: { id: request.id, status: request.status },
      data: {
        status: nextStatus,
        reviewedById: adminId,
        reviewedAt: now,
        rejectionReason: ["REJECTED", "CANCELLED", "FAILED"].includes(
          nextStatus,
        )
          ? reason.trim()
          : null,
        updatedAt: now,
      },
    });
    if (updated.count !== 1) return { kind: "conflict" as const };

    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: `PAYOUT_REQUEST_${nextStatus}`,
        entityType: "PayoutRequest",
        entityId: request.id,
        metadata: { payoutCode: request.payoutCode, reason },
        createdAt: now,
      },
    });
    logEvent("info", "payout.status_updated", {
      payoutId: request.id,
      status: nextStatus,
      adminId,
    });
    return {
      kind: "success" as const,
      payoutCode: request.payoutCode,
      partnerUserId: request.partner.userId,
      amount: request.requestedAmount.toFixed(2),
      currency: request.currency,
      status: nextStatus,
    };
  });
}

export async function recordPayoutTransfer(
  input: {
    payoutRequestId: string;
    paymentMethod: PayoutPaymentMethod;
    transactionReference: string;
    paidAt: Date;
    notes?: string;
  },
  adminId: string,
) {
  if (input.paidAt > new Date(Date.now() + 5 * 60 * 1000)) {
    return { kind: "invalid_date" as const };
  }

  return db.$transaction(async (tx) => {
    const request = await tx.payoutRequest.findUnique({
      where: { id: input.payoutRequestId },
      select: {
        id: true,
        payoutCode: true,
        partnerId: true,
        requestedAmount: true,
        currency: true,
        status: true,
        payoutTransaction: { select: { id: true } },
        partner: { select: { userId: true } },
        allocations: { select: { commissionTransactionId: true } },
      },
    });
    if (!request) return { kind: "not_found" as const };
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payout:${request.partnerId}`}))`;

    if (
      request.payoutTransaction ||
      !["APPROVED", "PROCESSING"].includes(request.status)
    ) {
      return { kind: "invalid_status" as const };
    }

    const policy = await getCommissionPolicy(tx);
    if (!policy.supportedPayoutMethods.includes(input.paymentMethod)) {
      return { kind: "unsupported_method" as const };
    }

    const now = new Date();
    const updated = await tx.payoutRequest.updateMany({
      where: { id: request.id, status: request.status },
      data: {
        status: "PAID",
        reviewedById: adminId,
        reviewedAt: now,
        updatedAt: now,
      },
    });
    if (updated.count !== 1) return { kind: "conflict" as const };

    const payoutTx = await tx.payoutTransaction.create({
      data: {
        payoutRequestId: request.id,
        partnerId: request.partnerId,
        amount: request.requestedAmount,
        currency: request.currency,
        paymentMethod: input.paymentMethod,
        transactionReference: input.transactionReference.trim(),
        notes: input.notes?.trim() || null,
        paidAt: input.paidAt,
        recordedById: adminId,
        createdAt: now,
      },
      select: { id: true },
    });

    // Update statuses on allocated commissions
    const commissionIds = [
      ...new Set(request.allocations.map((a) => a.commissionTransactionId)),
    ];
    for (const commissionId of commissionIds) {
      const comm = await tx.commissionTransaction.findUnique({
        where: { id: commissionId },
        select: {
          id: true,
          commissionAmount: true,
          status: true,
          adjustments: { select: { adjustmentAmount: true } },
          payoutAllocations: {
            where: { payoutRequest: { status: "PAID" } },
            select: { allocatedAmount: true },
          },
        },
      });
      if (!comm) continue;
      const netAmount = comm.commissionAmount.add(
        comm.adjustments.reduce(
          (sum, adj) => sum.add(adj.adjustmentAmount),
          new Prisma.Decimal(0),
        ),
      );
      const paidAmount = comm.payoutAllocations.reduce(
        (sum, alloc) => sum.add(alloc.allocatedAmount),
        new Prisma.Decimal(0),
      );
      const nextCommissionStatus = paidAmount.greaterThanOrEqualTo(netAmount)
        ? "PAID"
        : paidAmount.greaterThan(0)
          ? "PARTIALLY_PAID"
          : comm.status;
      if (nextCommissionStatus !== comm.status) {
        await tx.commissionTransaction.update({
          where: { id: comm.id },
          data: { status: nextCommissionStatus, updatedAt: now },
        });
      }
    }

    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: "PAYOUT_TRANSFER_RECORDED",
        entityType: "PayoutTransaction",
        entityId: payoutTx.id,
        metadata: {
          payoutRequestId: request.id,
          payoutCode: request.payoutCode,
          amount: request.requestedAmount.toFixed(2),
          paymentMethod: input.paymentMethod,
          transactionReference: input.transactionReference.trim(),
        },
        createdAt: now,
      },
    });

    logEvent("info", "payout.transfer_recorded", {
      payoutId: request.id,
      payoutTxId: payoutTx.id,
      amount: request.requestedAmount.toFixed(2),
    });

    return {
      kind: "success" as const,
      payoutCode: request.payoutCode,
      partnerUserId: request.partner.userId,
      amount: request.requestedAmount.toFixed(2),
      currency: request.currency,
      transactionReference: input.transactionReference.trim(),
    };
  });
}
