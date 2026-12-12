import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { recordLeadActivity } from "@/features/leads/services/activity.service";
import {
  generateCommissionForPaymentInTx,
  handlePaymentReversalInTx,
} from "@/features/commissions/commission.service";
import {
  dispatchNotification,
  notifyActiveAdmins,
} from "@/features/notifications/notification.service";

const EVIDENCE_DIRECTORY = resolve(
  process.cwd(),
  "storage",
  "private",
  "payment-evidence",
);
const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024;
const MAX_REPORT_AMOUNT = new Prisma.Decimal("9999999999.99");

type EvidenceInput = {
  bytes: Uint8Array;
  originalName: string;
  declaredMimeType: string;
};

function inspectEvidence(input: EvidenceInput) {
  if (
    input.bytes.byteLength < 5 ||
    input.bytes.byteLength > MAX_EVIDENCE_BYTES
  ) {
    return null;
  }
  const prefix = Buffer.from(input.bytes.subarray(0, 8));
  if (
    prefix[0] === 0xff &&
    prefix[1] === 0xd8 &&
    prefix[2] === 0xff &&
    input.declaredMimeType === "image/jpeg"
  ) {
    return { mimeType: "image/jpeg", extension: "jpg" };
  }
  if (
    prefix.equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ) &&
    input.declaredMimeType === "image/png"
  ) {
    return { mimeType: "image/png", extension: "png" };
  }
  if (
    prefix.subarray(0, 5).toString("ascii") === "%PDF-" &&
    input.declaredMimeType === "application/pdf"
  ) {
    return { mimeType: "application/pdf", extension: "pdf" };
  }
  return null;
}

function safeOriginalName(value: string) {
  const name = basename(value.replace(/\\/g, "/"))
    .replace(/[^\w.-]/g, "_")
    .slice(0, 160);
  return name || "payment-evidence";
}

function getEvidencePath(storageKey: string) {
  if (!/^[a-f0-9-]{36}\.(jpg|png|pdf)$/i.test(storageKey)) {
    throw new Error("Payment evidence storage key is invalid.");
  }
  const path = resolve(EVIDENCE_DIRECTORY, basename(storageKey));
  if (path !== join(EVIDENCE_DIRECTORY, basename(storageKey))) {
    throw new Error("Payment evidence path is invalid.");
  }
  return path;
}

export async function reportPartnerPayment(
  input: {
    registrationId: string;
    amount: string;
    paymentMethod: "UPI" | "BANK_TRANSFER" | "CHEQUE" | "CASH" | "OTHER";
    transactionReference?: string;
    paymentDate: string;
    note?: string;
    idempotencyKey: string;
  },
  partnerId: string,
  userId: string | null,
  evidence?: EvidenceInput,
  reporterName?: string,
) {
  const amount = new Prisma.Decimal(input.amount);
  if (amount.greaterThan(MAX_REPORT_AMOUNT) || !amount.greaterThan(0)) {
    return { kind: "invalid_amount" as const };
  }
  const inspected = evidence ? inspectEvidence(evidence) : null;
  if (evidence && !inspected) return { kind: "invalid_evidence" as const };

  const alreadyReported = await db.clientPayment.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    select: { id: true },
  });
  if (alreadyReported) {
    return {
      kind: "duplicate_submission" as const,
      paymentId: alreadyReported.id,
    };
  }

  let file:
    | {
        storageKey: string;
        path: string;
        mimeType: string;
        originalName: string;
      }
    | undefined;
  if (evidence && inspected) {
    await mkdir(EVIDENCE_DIRECTORY, { recursive: true, mode: 0o700 });
    const storageKey = `${randomUUID()}.${inspected.extension}`;
    const path = getEvidencePath(storageKey);
    const temp = `${path}.tmp`;
    try {
      await writeFile(temp, evidence.bytes, { flag: "wx", mode: 0o600 });
      await rename(temp, path);
    } catch (error) {
      try {
        await unlink(temp);
      } catch (cleanupError) {
        if (!(
          cleanupError &&
          typeof cleanupError === "object" &&
          "code" in cleanupError &&
          cleanupError.code === "ENOENT"
        )) {
          console.error("Unable to remove temporary payment evidence.");
        }
      }
      throw error;
    }
    file = {
      storageKey,
      path,
      mimeType: inspected.mimeType,
      originalName: safeOriginalName(evidence.originalName),
    };
  }

  try {
    const result = await db.$transaction(async (tx) => {
      const methodsSetting = await tx.systemSetting.findUnique({
        where: { key: "payments.allowedMethods" },
        select: { value: true },
      });
      const configuredMethods = Array.isArray(methodsSetting?.value)
        ? methodsSetting.value.filter(
            (value): value is string => typeof value === "string",
          )
        : ["UPI", "BANK_TRANSFER", "CHEQUE", "OTHER"];
      if (!configuredMethods.includes(input.paymentMethod)) {
        return { kind: "payment_method_unavailable" as const };
      }
      const registration = await tx.schoolRegistration.findFirst({
        where: {
          id: input.registrationId,
          attributedPartnerId: partnerId,
          status: "APPROVED",
          lead: { assignedPartnerId: partnerId },
          quotation: { status: "ACCEPTED" },
        },
        select: {
          id: true,
          leadId: true,
          quotationId: true,
          quotation: {
            select: {
              totalAmount: true,
              currency: true,
              status: true,
            },
          },
          client: {
            select: {
              id: true,
              subscriptions: {
                where: { status: "PENDING_ACTIVATION" },
                select: { id: true },
                take: 1,
              },
            },
          },
        },
      });
      if (
        !registration?.leadId ||
        !registration.quotationId ||
        !registration.quotation
      ) {
        return { kind: "registration_not_eligible" as const };
      }
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${registration.quotationId}))`;

      const [existingPayments, client] = await Promise.all([
        tx.clientPayment.aggregate({
          where: {
            quotationId: registration.quotationId,
            verificationStatus: {
              in: ["REPORTED", "UNDER_REVIEW", "VERIFIED"],
            },
            reversesPaymentId: null,
            reversal: null,
          },
          _sum: { amount: true },
        }),
        registration.client
          ? Promise.resolve(registration.client)
          : tx.schoolClient.findUnique({
              where: { registrationId: registration.id },
              select: {
                id: true,
                subscriptions: {
                  where: { status: "PENDING_ACTIVATION" },
                  select: { id: true },
                  take: 1,
                },
              },
            }),
      ]);
      const reportedAndVerified =
        existingPayments._sum.amount ?? new Prisma.Decimal(0);
      if (
        reportedAndVerified
          .add(amount)
          .greaterThan(registration.quotation.totalAmount)
      ) {
        return { kind: "amount_exceeds_balance" as const };
      }

      const sequence = await tx.$queryRaw<{ value: bigint }[]>`
        SELECT nextval('client_payment_code_seq') AS value
      `;
      const number = sequence[0]?.value;
      if (number === undefined) {
        throw new Error("Payment code sequence returned no value.");
      }
      const now = new Date();
      const payment = await tx.clientPayment.create({
        data: {
          paymentCode: `PAY-${now.getUTCFullYear()}-${number.toString().padStart(6, "0")}`,
          registrationId: registration.id,
          clientId: client?.id ?? null,
          quotationId: registration.quotationId,
          subscriptionId: client?.subscriptions[0]?.id ?? null,
          amount,
          currency: registration.quotation.currency,
          paymentMethod: input.paymentMethod,
          transactionReference: input.transactionReference?.trim() || null,
          paymentDate: new Date(`${input.paymentDate}T00:00:00.000Z`),
          reportedById: userId,
          reportedByName: userId
            ? null
            : reporterName?.trim() || "School representative",
          idempotencyKey: input.idempotencyKey,
          evidence: file
            ? {
                create: {
                  storageKey: file.storageKey,
                  originalFileName: file.originalName,
                  mimeType: file.mimeType,
                  fileSize: evidence!.bytes.byteLength,
                  uploadedById: userId,
                },
              }
            : undefined,
          activities: {
            create: {
              performedById: userId,
              performedByName: userId
                ? null
                : reporterName?.trim() || "School representative",
              action: "REPORTED",
              newStatus: "REPORTED",
              amount,
              notes: input.note,
              metadata: {
                method: input.paymentMethod,
                hasEvidence: Boolean(file),
              },
              createdAt: now,
            },
          },
        },
        select: { id: true, paymentCode: true },
      });
      if (userId) {
        await recordLeadActivity(tx, {
          leadId: registration.leadId,
          performedById: userId,
          activityType: "PAYMENT_REPORTED",
          description: `Reported payment ${payment.paymentCode} for verification.`,
          metadata: {
            paymentId: payment.id,
            amount: amount.toFixed(2),
            currency: registration.quotation.currency,
          },
          at: now,
        });
      }
      if (client?.id) {
        await tx.clientActivity.create({
          data: {
            clientId: client.id,
            performedById: userId,
            activityType: "PAYMENT_REPORTED",
            description: `Payment ${payment.paymentCode} was reported for verification.`,
            metadata: {
              amount: amount.toFixed(2),
              currency: registration.quotation.currency,
            },
            createdAt: now,
          },
        });
      }
      await notifyActiveAdmins(
        {
          notificationType: "ADMIN_PAYMENT_VERIFICATION_REQUIRED",
          title: "Payment verification required",
          message: `Payment ${payment.paymentCode} (${amount.toFixed(2)} ${registration.quotation.currency}) was reported and awaits independent verification.`,
          entityType: "ClientPayment",
          entityId: payment.id,
          actionUrl: "/admin/clients/verification",
          priority: "HIGH",
          dedupeKey: `payment-reported:${payment.id}`,
        },
        tx,
      );
      return { kind: "success" as const, ...payment };
    });
    if (result.kind !== "success" && file) {
      try {
        await unlink(file.path);
      } catch {
        console.error("Unable to remove unused payment evidence.");
      }
    }
    return result;
  } catch (error) {
    if (file) {
      try {
        await unlink(file.path);
      } catch {
        console.error(
          "Unable to remove payment evidence after a failed report.",
        );
      }
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const duplicate = await db.clientPayment.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        select: { id: true },
      });
      if (duplicate) {
        return {
          kind: "duplicate_submission" as const,
          paymentId: duplicate.id,
        };
      }
      return { kind: "duplicate_reference" as const };
    }
    throw error;
  }
}

export async function reportSchoolPayment(
  token: string,
  input: {
    amount: string;
    paymentMethod: "UPI" | "BANK_TRANSFER" | "CHEQUE" | "CASH" | "OTHER";
    transactionReference?: string;
    paymentDate: string;
    note?: string;
    idempotencyKey: string;
  },
  evidence?: EvidenceInput,
) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) {
    return { kind: "invalid_status_link" as const };
  }
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const registrationToken = await db.registrationToken.findFirst({
    where: {
      tokenHash,
      purpose: "STATUS",
      revokedAt: null,
      expiresAt: { gt: new Date() },
      registration: { status: "APPROVED" },
    },
    select: {
      registration: {
        select: {
          id: true,
          attributedPartnerId: true,
          contactPersonName: true,
        },
      },
    },
  });
  if (!registrationToken?.registration.attributedPartnerId) {
    return { kind: "registration_not_eligible" as const };
  }
  return reportPartnerPayment(
    {
      ...input,
      registrationId: registrationToken.registration.id,
    },
    registrationToken.registration.attributedPartnerId,
    null,
    evidence,
    registrationToken.registration.contactPersonName,
  );
}

export async function getPartnerPayments(partnerId: string) {
  return db.clientPayment.findMany({
    where: {
      registration: {
        OR: [
          { attributedPartnerId: partnerId },
          { lead: { assignedPartnerId: partnerId } },
        ],
      },
    },
    select: {
      id: true,
      paymentCode: true,
      amount: true,
      currency: true,
      paymentMethod: true,
      paymentDate: true,
      verificationStatus: true,
      createdAt: true,
      registration: {
        select: { registrationCode: true, schoolName: true, city: true },
      },
      evidence: {
        where: { deletedAt: null },
        select: {
          id: true,
          originalFileName: true,
          mimeType: true,
          fileSize: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}

export async function getAdminPaymentsQueue() {
  return db.clientPayment.findMany({
    where: { verificationStatus: { in: ["REPORTED", "UNDER_REVIEW"] } },
    select: {
      id: true,
      paymentCode: true,
      amount: true,
      currency: true,
      paymentMethod: true,
      transactionReference: true,
      paymentDate: true,
      verificationStatus: true,
      createdAt: true,
      registration: {
        select: {
          id: true,
          registrationCode: true,
          schoolName: true,
          city: true,
          attributedPartner: {
            select: { partnerCode: true, user: { select: { fullName: true } } },
          },
        },
      },
      quotation: {
        select: { quotationNumber: true, totalAmount: true, currency: true },
      },
      evidence: {
        where: { deletedAt: null },
        select: {
          id: true,
          originalFileName: true,
          mimeType: true,
          fileSize: true,
        },
      },
      activities: {
        select: { action: true, notes: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        take: 5,
      },
    },
    orderBy: { createdAt: "asc" },
    take: 100,
  });
}

export async function reviewClientPayment(
  paymentId: string,
  decision: "UNDER_REVIEW" | "VERIFY" | "REJECT",
  note: string,
  confirmedFundsReceived: boolean,
  adminId: string,
) {
  return db.$transaction(async (tx) => {
    const payment = await tx.clientPayment.findUnique({
      where: { id: paymentId },
      select: {
        id: true,
        paymentCode: true,
        registrationId: true,
        clientId: true,
        verificationStatus: true,
        amount: true,
        currency: true,
        quotationId: true,
        quotation: { select: { totalAmount: true } },
      },
    });
    if (!payment) return { kind: "not_found" as const };
    if (!["REPORTED", "UNDER_REVIEW"].includes(payment.verificationStatus)) {
      return { kind: "invalid_status" as const };
    }
    if (decision === "VERIFY" && !confirmedFundsReceived) {
      return { kind: "funds_confirmation_required" as const };
    }
    const nextStatus =
      decision === "VERIFY"
        ? "VERIFIED"
        : decision === "REJECT"
          ? "REJECTED"
          : "UNDER_REVIEW";
    if (decision === "VERIFY") {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${payment.quotationId}))`;
      const alreadyVerified = await tx.clientPayment.aggregate({
        where: {
          quotationId: payment.quotationId,
          verificationStatus: "VERIFIED",
          reversesPaymentId: null,
          reversal: null,
          id: { not: payment.id },
        },
        _sum: { amount: true },
      });
      if (
        (alreadyVerified._sum.amount ?? new Prisma.Decimal(0))
          .add(payment.amount)
          .greaterThan(payment.quotation.totalAmount)
      ) {
        return { kind: "amount_exceeds_balance" as const };
      }
    }
    const now = new Date();
    const updated = await tx.clientPayment.updateMany({
      where: {
        id: payment.id,
        verificationStatus: payment.verificationStatus,
      },
      data: {
        verificationStatus: nextStatus,
        verifiedById: decision === "VERIFY" ? adminId : null,
        verifiedAt: decision === "VERIFY" ? now : null,
        rejectionReason: decision === "REJECT" ? note : null,
        updatedAt: now,
      },
    });
    if (updated.count !== 1) return { kind: "conflict" as const };
    await tx.paymentActivity.create({
      data: {
        paymentId: payment.id,
        performedById: adminId,
        action: nextStatus,
        previousStatus: payment.verificationStatus,
        newStatus: nextStatus,
        amount: payment.amount,
        notes: note,
        metadata: {
          independentlyVerified:
            decision === "VERIFY" && confirmedFundsReceived,
        },
        createdAt: now,
      },
    });
    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: `CLIENT_PAYMENT_${nextStatus}`,
        entityType: "ClientPayment",
        entityId: payment.id,
        metadata: {
          paymentCode: payment.paymentCode,
          amount: payment.amount.toFixed(2),
          currency: payment.currency,
          note,
        },
        createdAt: now,
      },
    });
    if (decision === "VERIFY" && payment.clientId) {
      await tx.clientActivity.create({
        data: {
          clientId: payment.clientId,
          performedById: adminId,
          activityType: "PAYMENT_VERIFIED",
          description: `Administrator verified payment ${payment.paymentCode}.`,
          metadata: {
            amount: payment.amount.toFixed(2),
            currency: payment.currency,
          },
          createdAt: now,
        },
      });
      const leadId = await tx.schoolClient.findUnique({
        where: { id: payment.clientId },
        select: { leadId: true },
      });
      if (leadId) {
        await recordLeadActivity(tx, {
          leadId: leadId.leadId,
          performedById: adminId,
          activityType: "PAYMENT_VERIFIED",
          description: `Administrator verified payment ${payment.paymentCode}.`,
          metadata: {
            paymentId: payment.id,
            amount: payment.amount.toFixed(2),
          },
          at: now,
        });
      }
    } else if (decision === "VERIFY") {
      const registration = await tx.schoolRegistration.findUnique({
        where: { id: payment.registrationId },
        select: { leadId: true },
      });
      if (registration?.leadId) {
        await recordLeadActivity(tx, {
          leadId: registration.leadId,
          performedById: adminId,
          activityType: "PAYMENT_VERIFIED",
          description: `Administrator verified payment ${payment.paymentCode}.`,
          metadata: {
            paymentId: payment.id,
            amount: payment.amount.toFixed(2),
          },
          at: now,
        });
      }
    }
    if (decision === "VERIFY") {
      const reg = await tx.schoolRegistration.findUnique({
        where: { id: payment.registrationId },
        select: {
          schoolName: true,
          attributedPartner: { select: { userId: true } },
        },
      });
      if (reg?.attributedPartner?.userId) {
        await dispatchNotification(
          {
            recipientUserId: reg.attributedPartner.userId,
            notificationType: "CLIENT_PAYMENT_VERIFIED",
            title: "Client payment verified",
            message: `Payment ${payment.paymentCode} for ${reg.schoolName} was verified by an administrator.`,
            entityType: "ClientPayment",
            entityId: payment.id,
            actionUrl: "/partner/leads/clients",
            priority: "HIGH",
            dedupeKey: `payment-verified:${payment.id}`,
            lockScreenSafeSummary:
              "A school payment was verified in your portal.",
          },
          tx,
        );
      }
      const commResult = await generateCommissionForPaymentInTx(
        tx,
        payment.id,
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
                ? `Commission ${commResult.commissionCode} (${commResult.amount} ${payment.currency}) has been generated and approved.`
                : `Commission ${commResult.commissionCode} (${commResult.amount} ${payment.currency}) was generated and is pending administrator approval.`,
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
              message: `Commission ${commResult.commissionCode} (${commResult.amount} ${payment.currency}) awaits administrator review.`,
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
    return { kind: "success" as const };
  });
}

export async function reverseVerifiedPayment(
  paymentId: string,
  reason: string,
  adminId: string,
) {
  return db.$transaction(async (tx) => {
    const candidate = await tx.clientPayment.findUnique({
      where: { id: paymentId },
      select: { quotationId: true },
    });
    if (!candidate) return { kind: "not_found_or_reversed" as const };
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${candidate.quotationId}))`;
    const original = await tx.clientPayment.findFirst({
      where: {
        id: paymentId,
        verificationStatus: "VERIFIED",
        reversesPaymentId: null,
        reversal: null,
      },
      select: {
        id: true,
        paymentCode: true,
        registrationId: true,
        clientId: true,
        quotationId: true,
        subscriptionId: true,
        amount: true,
        currency: true,
        paymentMethod: true,
        transactionReference: true,
        paymentDate: true,
        verifiedById: true,
        verifiedAt: true,
      },
    });
    if (!original) return { kind: "not_found_or_reversed" as const };
    const now = new Date();
    const sequence = await tx.$queryRaw<{ value: bigint }[]>`
      SELECT nextval('client_payment_code_seq') AS value
    `;
    const value = sequence[0]?.value;
    if (value === undefined)
      throw new Error("Payment sequence returned no value.");
    const reversal = await tx.clientPayment.create({
      data: {
        paymentCode: `PAY-${now.getUTCFullYear()}-${value.toString().padStart(6, "0")}`,
        registrationId: original.registrationId,
        clientId: original.clientId,
        quotationId: original.quotationId,
        subscriptionId: original.subscriptionId,
        amount: original.amount,
        currency: original.currency,
        paymentMethod: original.paymentMethod,
        transactionReference: null,
        paymentDate: now,
        verificationStatus: "REVERSED",
        reportedById: null,
        reportedByName: "Administrator reversal",
        verifiedById: adminId,
        verifiedAt: now,
        reversesPaymentId: original.id,
        idempotencyKey: randomUUID(),
        activities: {
          create: {
            performedById: adminId,
            action: "REVERSED",
            previousStatus: "VERIFIED",
            newStatus: "REVERSED",
            amount: original.amount,
            notes: reason,
            metadata: { reversesPaymentId: original.id },
            createdAt: now,
          },
        },
      },
      select: { id: true, paymentCode: true },
    });
    await tx.paymentActivity.create({
      data: {
        paymentId: reversal.id,
        performedById: adminId,
        action: "REVERSED",
        newStatus: "REVERSED",
        amount: original.amount,
        notes: reason,
        metadata: { reversesPaymentId: original.id },
        createdAt: now,
      },
    });
    await tx.paymentActivity.create({
      data: {
        paymentId: original.id,
        performedById: adminId,
        action: "REVERSAL_RECORDED",
        previousStatus: "VERIFIED",
        newStatus: "VERIFIED",
        amount: original.amount,
        notes: reason,
        metadata: { reversalPaymentId: reversal.id },
        createdAt: now,
      },
    });
    if (original.clientId) {
      await tx.clientActivity.create({
        data: {
          clientId: original.clientId,
          performedById: adminId,
          activityType: "PAYMENT_REVERSED",
          description: `Verified payment ${original.paymentCode} was reversed.`,
          metadata: {
            reversalCode: reversal.paymentCode,
            amount: original.amount.toFixed(2),
            currency: original.currency,
            reason,
          },
          createdAt: now,
        },
      });
      const client = await tx.schoolClient.findUnique({
        where: { id: original.clientId },
        select: { leadId: true },
      });
      if (client) {
        await recordLeadActivity(tx, {
          leadId: client.leadId,
          performedById: adminId,
          activityType: "PAYMENT_REVERSED",
          description: `Verified payment ${original.paymentCode} was reversed.`,
          metadata: {
            reversalCode: reversal.paymentCode,
            amount: original.amount.toFixed(2),
            reason,
          },
          at: now,
        });
      }
    } else {
      const registration = await tx.schoolRegistration.findUnique({
        where: { id: original.registrationId },
        select: { leadId: true },
      });
      if (registration?.leadId) {
        await recordLeadActivity(tx, {
          leadId: registration.leadId,
          performedById: adminId,
          activityType: "PAYMENT_REVERSED",
          description: `Verified payment ${original.paymentCode} was reversed.`,
          metadata: {
            reversalCode: reversal.paymentCode,
            amount: original.amount.toFixed(2),
            reason,
          },
          at: now,
        });
      }
    }
    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: "CLIENT_PAYMENT_REVERSED",
        entityType: "ClientPayment",
        entityId: original.id,
        metadata: {
          reversalPaymentId: reversal.id,
          amount: original.amount.toFixed(2),
          reason,
        },
        createdAt: now,
      },
    });
    await handlePaymentReversalInTx(tx, reversal.id, reason, adminId);
    return { kind: "success" as const, reversalCode: reversal.paymentCode };
  });
}

export async function getAuthorizedPaymentEvidence(
  evidenceId: string,
  userId: string,
  role: "ADMIN" | "SALES_PARTNER",
) {
  const evidence = await db.paymentEvidence.findFirst({
    where: {
      id: evidenceId,
      deletedAt: null,
      ...(role === "ADMIN"
        ? {}
        : {
            payment: {
              registration: {
                OR: [
                  { attributedPartner: { userId } },
                  { lead: { assignedPartner: { userId } } },
                ],
              },
            },
          }),
    },
    select: {
      storageKey: true,
      originalFileName: true,
      mimeType: true,
    },
  });
  if (!evidence) return null;
  return {
    bytes: await readFile(getEvidencePath(evidence.storageKey)),
    fileName: evidence.originalFileName,
    mimeType: evidence.mimeType,
  };
}

export async function deletePaymentEvidence(
  evidenceId: string,
  reason: string,
  adminId: string,
) {
  const evidence = await db.paymentEvidence.findFirst({
    where: { id: evidenceId, deletedAt: null },
    select: {
      id: true,
      paymentId: true,
      storageKey: true,
      payment: {
        select: {
          paymentCode: true,
          amount: true,
          currency: true,
        },
      },
    },
  });
  if (!evidence) return { kind: "not_found" as const };
  const path = getEvidencePath(evidence.storageKey);
  try {
    await unlink(path);
  } catch (error) {
    if (!(
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    )) {
      throw error;
    }
  }
  const now = new Date();
  await db.$transaction(async (tx) => {
    const updated = await tx.paymentEvidence.updateMany({
      where: { id: evidence.id, deletedAt: null },
      data: { deletedAt: now },
    });
    if (updated.count !== 1) return;
    await tx.paymentActivity.create({
      data: {
        paymentId: evidence.paymentId,
        performedById: adminId,
        action: "NOTE_ADDED",
        notes: reason,
        metadata: { evidenceDeleted: true, evidenceId: evidence.id },
        createdAt: now,
      },
    });
    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: "PAYMENT_EVIDENCE_DELETED",
        entityType: "PaymentEvidence",
        entityId: evidence.id,
        metadata: {
          paymentCode: evidence.payment.paymentCode,
          amount: evidence.payment.amount.toFixed(2),
          currency: evidence.payment.currency,
          reason,
        },
        createdAt: now,
      },
    });
  });
  return { kind: "success" as const };
}
