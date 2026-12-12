import "server-only";

import {
  BillingCycle,
  Prisma,
  QuotationActivityAction,
  QuotationDiscountStatus,
  QuotationStatus,
} from "@prisma/client";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import {
  DEFAULT_BUSINESS_TIMEZONE,
  resolveBusinessTimezone,
} from "@/features/dashboard/dashboard.utils";
import { dateTimeInTimeZoneToUtc } from "@/features/follow-ups/date.utils";
import { recordLeadActivity } from "@/features/leads/services/activity.service";
import {
  calculatePricingForPartner,
  getQuotationSettings,
} from "@/features/pricing/pricing.service";
import type { QuotationSettings } from "@/features/pricing/pricing.service";
import { db } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import { requireAdmin, requireUser } from "@/lib/permissions";
import type { createQuotationSchema } from "@/features/pricing/pricing.validation";
import { generateQuotationPdf } from "@/features/pricing/quotation-pdf";
import { z } from "zod";

const STORAGE_DIRECTORY = resolve(process.cwd(), "storage", "quotations");
type CreateQuotationInput = z.infer<typeof createQuotationSchema>;

export type QuotationMutationResult =
  | { kind: "success"; quotationId: string }
  | { kind: "duplicate_submission"; quotationId: string }
  | {
      kind:
        | "not_found"
        | "invalid_lead_state"
        | "no_current_pricing"
        | "billing_cycle_unavailable"
        | "invalid_addon"
        | "student_count_required"
        | "annual_addon_requires_annual_plan"
        | "discount_not_allowed"
        | "discount_exceeds_limit"
        | "invalid_follow_up"
        | "opted_out"
        | "invalid_revision"
        | "conflict";
    };

export type QuotationActionResult =
  | { kind: "success"; quotationId: string }
  | {
      kind:
        | "not_found"
        | "invalid_status"
        | "expired"
        | "discount_pending"
        | "discount_rejected"
        | "company_details_missing"
        | "terms_missing"
        | "conflict"
        | "invalid_link"
        | "invalid_transition";
    };

function toInputJsonObject(
  settings: QuotationSettings,
  partner: {
    fullName: string;
    partnerCode: string;
  },
) {
  return {
    companyName: settings.companyName,
    companyAddress: settings.companyAddress,
    companyPhone: settings.companyPhone,
    companyEmail: settings.companyEmail,
    companyWebsite: settings.companyWebsite,
    gstin: settings.gstin,
    salesPartnerName: partner.fullName,
    salesPartnerCode: partner.partnerCode,
  } satisfies Prisma.InputJsonObject;
}

function quoteCreationFailure(kind: string): QuotationMutationResult {
  if (
    kind === "not_found" ||
    kind === "inactive_plan" ||
    kind === "billing_cycle_unavailable" ||
    kind === "invalid_addon" ||
    kind === "student_count_required" ||
    kind === "annual_addon_requires_annual_plan" ||
    kind === "discount_not_allowed" ||
    kind === "discount_exceeds_limit"
  ) {
    if (kind === "inactive_plan") return { kind: "no_current_pricing" };
    return { kind } as QuotationMutationResult;
  }
  return { kind: "no_current_pricing" };
}

export async function createPartnerQuotationDraft(
  input: CreateQuotationInput,
  userId: string,
  partnerId: string,
): Promise<QuotationMutationResult> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const duplicate = await tx.quotation.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      select: { id: true },
    });
    if (duplicate) {
      return { kind: "duplicate_submission", quotationId: duplicate.id };
    }

    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.planId}))`;
    const lead = await tx.schoolLead.findFirst({
      where: {
        id: input.leadId,
        assignedPartnerId: partnerId,
        archivedAt: null,
        status: { notIn: ["CLOSED_WON", "CLOSED_LOST"] },
      },
      select: {
        id: true,
        schoolName: true,
        address: true,
        city: true,
        state: true,
        contactPersonName: true,
        primaryPhone: true,
        alternatePhone: true,
        email: true,
        studentCount: true,
        status: true,
        contactOptOutAt: true,
      },
    });
    if (!lead) return { kind: "not_found" };
    const [partner, settings] = await Promise.all([
      tx.salesPartner.findUnique({
        where: { id: partnerId },
        select: { partnerCode: true, user: { select: { fullName: true } } },
      }),
      getQuotationSettings(tx),
    ]);
    if (!partner) return { kind: "not_found" };

    const pricing = await calculatePricingForPartner(
      {
        planId: input.planId,
        studentCount: input.studentCount,
        billingCycle: input.billingCycle,
        addonIds: input.addonIds,
        partnerDiscountPercent: input.partnerDiscountPercent,
      },
      partnerId,
      tx,
    );
    if (pricing.kind !== "success") return quoteCreationFailure(pricing.kind);

    let followUpAt: Date | null = null;
    if (input.scheduleFollowUp) {
      if (lead.contactOptOutAt) return { kind: "opted_out" };
      const setting = await tx.systemSetting.findUnique({
        where: { key: "business.timezone" },
        select: { value: true },
      });
      const timeZone =
        resolveBusinessTimezone(setting?.value) ?? DEFAULT_BUSINESS_TIMEZONE;
      try {
        followUpAt = dateTimeInTimeZoneToUtc(
          input.followUpDate!,
          input.followUpTime!,
          timeZone,
        );
      } catch {
        return { kind: "invalid_follow_up" };
      }
      if (followUpAt <= now) return { kind: "invalid_follow_up" };
    }

    let previousQuotation: {
      id: string;
      revisionNumber: number;
      status: QuotationStatus;
    } | null = null;
    if (input.previousQuotationId) {
      previousQuotation = await tx.quotation.findFirst({
        where: {
          id: input.previousQuotationId,
          leadId: lead.id,
          partnerId,
          status: { in: ["DRAFT", "ISSUED", "REJECTED"] },
        },
        select: { id: true, revisionNumber: true, status: true },
      });
      if (!previousQuotation) return { kind: "invalid_revision" };
    }

    const sequence = await tx.$queryRaw<{ value: bigint }[]>`
      SELECT nextval('quotation_number_seq') AS value
    `;
    const quotationNumber = `QT-${now.getUTCFullYear()}-${sequence[0].value
      .toString()
      .padStart(6, "0")}`;
    const revisionNumber = previousQuotation
      ? previousQuotation.revisionNumber + 1
      : 1;
    const validUntil = new Date(
      now.getTime() + settings.defaultValidityDays * 24 * 60 * 60 * 1000,
    );
    const companySnapshot = toInputJsonObject(settings, {
      fullName: partner.user.fullName,
      partnerCode: partner.partnerCode,
    });
    const schoolAddressSnapshot = [
      lead.address,
      [lead.city, lead.state].filter(Boolean).join(", "),
    ]
      .filter(Boolean)
      .join("\n");
    const schoolContactSnapshot = [
      lead.contactPersonName,
      lead.primaryPhone,
      lead.alternatePhone,
      lead.email,
    ]
      .filter(Boolean)
      .join("\n");

    const quotation = await tx.quotation.create({
      data: {
        quotationNumber,
        leadId: lead.id,
        partnerId,
        createdById: userId,
        pricingPlanVersionId: pricing.plan.versionId,
        revisionNumber,
        previousQuotationId: previousQuotation?.id,
        schoolNameSnapshot: lead.schoolName,
        schoolAddressSnapshot: schoolAddressSnapshot || null,
        schoolContactSnapshot: schoolContactSnapshot || null,
        studentCount: input.studentCount,
        billingCycle: input.billingCycle as BillingCycle,
        currency: pricing.plan.currency,
        subtotal: pricing.calculation.subtotal,
        discountAmount: pricing.calculation.discountAmount,
        discountPercent: new Prisma.Decimal(input.partnerDiscountPercent),
        discountStatus: pricing.discountStatus as QuotationDiscountStatus,
        setupFee: pricing.calculation.setupFee,
        taxAmount: pricing.calculation.taxAmount,
        totalAmount: pricing.calculation.totalAmount,
        status: "DRAFT",
        validUntil,
        termsSnapshot: settings.terms,
        companyDetailsSnapshot: companySnapshot,
        idempotencyKey: input.idempotencyKey,
      },
      select: { id: true },
    });
    if (previousQuotation) {
      await tx.quotation.update({
        where: { id: previousQuotation.id },
        data: { status: "SUPERSEDED", updatedAt: now },
      });
      await tx.quotationActivity.create({
        data: {
          quotationId: previousQuotation.id,
          performedById: userId,
          action: "REVISION_CREATED",
          description: `Revision ${revisionNumber} created.`,
          metadata: { revisedQuotationId: quotation.id },
          createdAt: now,
        },
      });
    }
    await tx.quotationItem.createMany({
      data: pricing.calculation.lineItems.map((item) => ({
        quotationId: quotation.id,
        itemName:
          item.itemType === "SUBSCRIPTION" ? pricing.plan.name : item.itemName,
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        amount: item.amount,
        itemType: item.itemType,
        createdAt: now,
      })),
    });
    await tx.quotationActivity.create({
      data: {
        quotationId: quotation.id,
        performedById: userId,
        action: "CREATED",
        description: `Created draft quotation ${quotationNumber}.`,
        metadata: {
          planVersionId: pricing.plan.versionId,
          studentCount: input.studentCount,
          billingCycle: input.billingCycle,
          totalAmount: pricing.calculation.totalAmount.toFixed(2),
        },
        createdAt: now,
      },
    });
    if (pricing.discountStatus === "PENDING") {
      await tx.quotationActivity.create({
        data: {
          quotationId: quotation.id,
          performedById: userId,
          action: "DISCOUNT_REQUESTED",
          description: "Requested an administrator review of the discount.",
          metadata: {
            discountPercent: input.partnerDiscountPercent,
          },
          createdAt: now,
        },
      });
    }
    await recordLeadActivity(tx, {
      leadId: lead.id,
      performedById: userId,
      activityType: "QUOTATION_CREATED",
      description: `Created draft quotation ${quotationNumber}.`,
      metadata: {
        quotationId: quotation.id,
        quotationNumber,
        totalAmount: pricing.calculation.totalAmount.toFixed(2),
        status: "DRAFT",
      },
      at: now,
    });
    if (followUpAt) {
      const followUp = await tx.followUp.create({
        data: {
          leadId: lead.id,
          partnerId,
          createdById: userId,
          title: `Follow up on quotation for ${lead.schoolName}`,
          followUpType: input.followUpType,
          scheduledAt: followUpAt,
          notes: input.followUpNotes,
          idempotencyKey: `quotation-${quotation.id}`,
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
        leadId: lead.id,
        performedById: userId,
        activityType: "FOLLOW_UP_SCHEDULED",
        description: "Scheduled a follow-up for the new quotation.",
        metadata: {
          followUpId: followUp.id,
          quotationId: quotation.id,
          scheduledAt: followUpAt.toISOString(),
        },
        at: now,
      });
    }
    return { kind: "success", quotationId: quotation.id };
  });
}

const QUOTATION_DETAIL_SELECT = {
  id: true,
  quotationNumber: true,
  leadId: true,
  partnerId: true,
  schoolNameSnapshot: true,
  schoolAddressSnapshot: true,
  schoolContactSnapshot: true,
  studentCount: true,
  billingCycle: true,
  currency: true,
  subtotal: true,
  discountAmount: true,
  discountPercent: true,
  discountStatus: true,
  discountReviewNote: true,
  setupFee: true,
  taxAmount: true,
  totalAmount: true,
  status: true,
  issuedAt: true,
  validUntil: true,
  termsSnapshot: true,
  companyDetailsSnapshot: true,
  pdfStorageKey: true,
  revisionNumber: true,
  previousQuotationId: true,
  createdAt: true,
  updatedAt: true,
  partner: {
    select: {
      partnerCode: true,
      user: { select: { fullName: true } },
    },
  },
  items: {
    select: {
      id: true,
      itemName: true,
      description: true,
      quantity: true,
      unitPrice: true,
      amount: true,
      itemType: true,
    },
    orderBy: { createdAt: "asc" },
  },
  pricingPlanVersion: {
    select: {
      version: true,
      features: {
        select: { featureName: true, description: true, isIncluded: true },
        orderBy: { sortOrder: "asc" },
      },
      plan: { select: { id: true, name: true, pricingType: true } },
    },
  },
  activities: {
    select: {
      id: true,
      action: true,
      description: true,
      createdAt: true,
      performedBy: { select: { fullName: true } },
    },
    orderBy: { createdAt: "desc" },
  },
  shareTokens: {
    select: { id: true, expiresAt: true, revokedAt: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  },
  previousQuotation: {
    select: {
      id: true,
      quotationNumber: true,
      status: true,
      revisionNumber: true,
    },
  },
  revisions: {
    select: {
      id: true,
      quotationNumber: true,
      status: true,
      revisionNumber: true,
    },
    orderBy: { revisionNumber: "desc" },
  },
} satisfies Prisma.QuotationSelect;

export async function getPartnerQuotationsForLead(leadId: string) {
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
      studentCount: true,
      status: true,
      address: true,
      contactPersonName: true,
      contactOptOutAt: true,
      quotations: {
        where: { partnerId: user.salesPartner.id },
        select: QUOTATION_DETAIL_SELECT,
        orderBy: { createdAt: "desc" },
        take: 100,
      },
    },
  });
  return lead;
}

export async function getPartnerQuotation(leadId: string, quotationId: string) {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return null;
  return db.quotation.findFirst({
    where: {
      id: quotationId,
      leadId,
      partnerId: user.salesPartner.id,
      lead: { assignedPartnerId: user.salesPartner.id, archivedAt: null },
    },
    select: QUOTATION_DETAIL_SELECT,
  });
}

export async function getAdminQuotationsForLead(leadId: string) {
  await requireAdmin();
  return db.quotation.findMany({
    where: { leadId },
    select: QUOTATION_DETAIL_SELECT,
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}

function isQuotationCompanySnapshot(value: Prisma.JsonValue): value is {
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  companyWebsite: string;
  gstin: string;
  salesPartnerName: string;
  salesPartnerCode: string;
} {
  if (!value || Array.isArray(value) || typeof value !== "object") return false;
  return (
    typeof value.companyName === "string" &&
    typeof value.companyAddress === "string" &&
    typeof value.companyPhone === "string" &&
    typeof value.companyEmail === "string" &&
    typeof value.companyWebsite === "string" &&
    typeof value.gstin === "string" &&
    typeof value.salesPartnerName === "string" &&
    typeof value.salesPartnerCode === "string"
  );
}

function getQuotationStoragePath(storageKey: string) {
  if (!/^[a-f0-9-]{36}\.pdf$/i.test(storageKey)) {
    throw new Error("Quotation storage key is invalid.");
  }
  const filePath = resolve(STORAGE_DIRECTORY, basename(storageKey));
  if (filePath !== join(STORAGE_DIRECTORY, basename(storageKey))) {
    throw new Error("Quotation storage path is invalid.");
  }
  return filePath;
}

async function writePrivateQuotationPdf(
  bytes: Uint8Array,
): Promise<{ storageKey: string; filePath: string }> {
  await mkdir(STORAGE_DIRECTORY, { recursive: true, mode: 0o700 });
  const storageKey = `${randomUUID()}.pdf`;
  const filePath = getQuotationStoragePath(storageKey);
  const temporaryPath = `${filePath}.tmp`;
  await writeFile(temporaryPath, bytes, { mode: 0o600, flag: "wx" });
  await rename(temporaryPath, filePath);
  return { storageKey, filePath };
}

export async function issuePartnerQuotation(
  leadId: string,
  quotationId: string,
  partnerId: string,
  userId: string,
): Promise<QuotationActionResult> {
  const quotation = await db.quotation.findFirst({
    where: {
      id: quotationId,
      leadId,
      partnerId,
      lead: { assignedPartnerId: partnerId, archivedAt: null },
    },
    select: {
      ...QUOTATION_DETAIL_SELECT,
      lead: { select: { schoolName: true, city: true } },
    },
  });
  if (!quotation) return { kind: "not_found" };
  if (quotation.status !== "DRAFT") return { kind: "invalid_status" };
  if (quotation.validUntil <= new Date()) return { kind: "expired" };
  if (quotation.discountStatus === "PENDING")
    return { kind: "discount_pending" };
  if (quotation.discountStatus === "REJECTED")
    return { kind: "discount_rejected" };
  if (!isQuotationCompanySnapshot(quotation.companyDetailsSnapshot)) {
    throw new Error("Quotation company snapshot is invalid.");
  }
  const company = quotation.companyDetailsSnapshot;
  if (
    !company.companyName.trim() ||
    !company.companyAddress.trim() ||
    (!company.companyPhone.trim() && !company.companyEmail.trim())
  ) {
    return { kind: "company_details_missing" };
  }
  if (!quotation.termsSnapshot.trim()) return { kind: "terms_missing" };
  const pdfBytes = await generateQuotationPdf(quotation);
  const file = await writePrivateQuotationPdf(pdfBytes);
  const now = new Date();
  try {
    const result = await db.$transaction(async (tx) => {
      const updated = await tx.quotation.updateMany({
        where: {
          id: quotation.id,
          leadId,
          partnerId,
          status: "DRAFT",
          discountStatus: { in: ["NOT_REQUESTED", "APPROVED"] },
          validUntil: { gt: now },
        },
        data: {
          status: "ISSUED",
          issuedAt: now,
          pdfStorageKey: file.storageKey,
          updatedAt: now,
        },
      });
      if (updated.count !== 1) return false;
      await tx.quotationActivity.create({
        data: {
          quotationId: quotation.id,
          performedById: userId,
          action: "ISSUED",
          description: `Issued quotation ${quotation.quotationNumber}.`,
          metadata: {
            quotationNumber: quotation.quotationNumber,
            totalAmount: quotation.totalAmount.toFixed(2),
          },
          createdAt: now,
        },
      });
      await recordLeadActivity(tx, {
        leadId,
        performedById: userId,
        activityType: "QUOTATION_ISSUED",
        description: `Issued quotation ${quotation.quotationNumber}.`,
        metadata: {
          quotationId,
          quotationNumber: quotation.quotationNumber,
          totalAmount: quotation.totalAmount.toFixed(2),
        },
        at: now,
      });
      return true;
    });
    if (!result) {
      await unlink(file.filePath);
      return { kind: "conflict" };
    }
    return { kind: "success", quotationId };
  } catch (error) {
    try {
      await unlink(file.filePath);
    } catch (cleanupError) {
      if (
        cleanupError instanceof Error &&
        "code" in cleanupError &&
        cleanupError.code !== "ENOENT"
      ) {
        console.error("Unable to remove an orphaned quotation PDF.");
      }
    }
    throw error;
  }
}

export async function getAuthorizedQuotationPdf(
  quotationId: string,
  userId: string,
) {
  const user = await requireUser();
  const where: Prisma.QuotationWhereInput =
    user.role === "ADMIN"
      ? { id: quotationId }
      : {
          id: quotationId,
          partner: { userId },
          lead: { assignedPartner: { userId }, archivedAt: null },
        };
  const quotation = await db.quotation.findFirst({
    where,
    select: {
      id: true,
      quotationNumber: true,
      status: true,
      pdfStorageKey: true,
      leadId: true,
      partner: { select: { userId: true } },
    },
  });
  if (!quotation || quotation.status === "DRAFT" || !quotation.pdfStorageKey) {
    return null;
  }
  const filePath = getQuotationStoragePath(quotation.pdfStorageKey);
  const bytes = await readFile(filePath);
  await db.quotationActivity.create({
    data: {
      quotationId,
      performedById: user.id,
      action: "DOWNLOADED",
      description: `Downloaded quotation ${quotation.quotationNumber}.`,
    },
  });
  return { quotationNumber: quotation.quotationNumber, bytes };
}

export async function createPartnerQuotationShare(
  quotationId: string,
  partnerId: string,
  userId: string,
  requestedDays?: number,
) {
  const [quotation, settings] = await Promise.all([
    db.quotation.findFirst({
      where: {
        id: quotationId,
        partnerId,
        status: { in: ["ISSUED", "ACCEPTANCE_REPORTED", "ACCEPTED"] },
        lead: { assignedPartnerId: partnerId, archivedAt: null },
      },
      select: { id: true, quotationNumber: true },
    }),
    getQuotationSettings(),
  ]);
  if (!quotation) return { kind: "not_found" as const };
  const days = requestedDays ?? settings.shareLinkValidityDays;
  if (days < 1 || days > settings.shareLinkValidityDays) {
    return { kind: "invalid_link" as const };
  }
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  await db.$transaction(async (tx) => {
    await tx.quotationShareToken.create({
      data: {
        quotationId: quotation.id,
        tokenHash,
        expiresAt,
        createdById: userId,
      },
    });
    await tx.quotationActivity.create({
      data: {
        quotationId,
        performedById: userId,
        action: "SHARED",
        description: "Created an expiring secure quotation link.",
        metadata: { expiresAt: expiresAt.toISOString() },
      },
    });
    await recordLeadActivity(tx, {
      leadId: (
        await tx.quotation.findUniqueOrThrow({
          where: { id: quotationId },
          select: { leadId: true },
        })
      ).leadId,
      performedById: userId,
      activityType: "QUOTATION_SHARED",
      description: `Created a secure link for quotation ${quotation.quotationNumber}.`,
      metadata: { quotationId, expiresAt: expiresAt.toISOString() },
    });
  });
  const { APP_BASE_URL } = getServerEnv();
  return {
    kind: "success" as const,
    url: new URL(`/q/${token}`, APP_BASE_URL).toString(),
    expiresAt,
  };
}

export async function revokePartnerQuotationShares(
  quotationId: string,
  partnerId: string,
  userId: string,
): Promise<QuotationActionResult> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const quotation = await tx.quotation.findFirst({
      where: {
        id: quotationId,
        partnerId,
        lead: { assignedPartnerId: partnerId, archivedAt: null },
      },
      select: { id: true, leadId: true, quotationNumber: true },
    });
    if (!quotation) return { kind: "not_found" };
    await tx.quotationShareToken.updateMany({
      where: {
        quotationId,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: { revokedAt: now },
    });
    await tx.quotationActivity.create({
      data: {
        quotationId,
        performedById: userId,
        action: "SHARE_REVOKED",
        description: "Revoked active quotation share links.",
      },
    });
    return { kind: "success", quotationId };
  });
}

export async function getPublicQuotationByToken(token: string) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const now = new Date();
  return db.quotationShareToken.findFirst({
    where: {
      tokenHash,
      revokedAt: null,
      expiresAt: { gt: now },
      quotation: {
        status: { in: ["ISSUED", "ACCEPTANCE_REPORTED", "ACCEPTED"] },
      },
    },
    select: {
      expiresAt: true,
      quotation: {
        select: {
          id: true,
          quotationNumber: true,
          schoolNameSnapshot: true,
          schoolAddressSnapshot: true,
          studentCount: true,
          billingCycle: true,
          currency: true,
          subtotal: true,
          discountAmount: true,
          setupFee: true,
          taxAmount: true,
          totalAmount: true,
          validUntil: true,
          termsSnapshot: true,
          status: true,
          items: {
            select: {
              itemName: true,
              description: true,
              quantity: true,
              unitPrice: true,
              amount: true,
              itemType: true,
            },
            orderBy: { createdAt: "asc" },
          },
          pricingPlanVersion: {
            select: {
              features: {
                where: { isIncluded: true },
                select: { featureName: true },
                orderBy: { sortOrder: "asc" },
              },
            },
          },
        },
      },
    },
  });
}

export async function createPublicQuotationDownload(token: string) {
  const share = await getPublicQuotationByToken(token);
  if (!share || !share.quotation) return null;
  const quotation = await db.quotation.findUnique({
    where: { id: share.quotation.id },
    select: { pdfStorageKey: true, quotationNumber: true },
  });
  if (!quotation?.pdfStorageKey) return null;
  const bytes = await readFile(
    getQuotationStoragePath(quotation.pdfStorageKey),
  );
  return { quotationNumber: quotation.quotationNumber, bytes };
}

export async function reportQuotationAcceptance(
  quotationId: string,
  note: string,
  partnerId: string,
  userId: string,
): Promise<QuotationActionResult> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const quotation = await tx.quotation.findFirst({
      where: {
        id: quotationId,
        partnerId,
        lead: { assignedPartnerId: partnerId, archivedAt: null },
      },
      select: {
        id: true,
        leadId: true,
        status: true,
        validUntil: true,
        quotationNumber: true,
      },
    });
    if (!quotation) return { kind: "not_found" };
    if (quotation.status !== "ISSUED") return { kind: "invalid_status" };
    if (quotation.validUntil <= now) return { kind: "expired" };
    const updated = await tx.quotation.updateMany({
      where: {
        id: quotationId,
        partnerId,
        status: "ISSUED",
        validUntil: { gt: now },
      },
      data: { status: "ACCEPTANCE_REPORTED", updatedAt: now },
    });
    if (updated.count !== 1) return { kind: "conflict" };
    await tx.quotationActivity.create({
      data: {
        quotationId,
        performedById: userId,
        action: "ACCEPTANCE_REPORTED",
        description: "Sales partner reported verbal acceptance.",
        metadata: { note },
        createdAt: now,
      },
    });
    await recordLeadActivity(tx, {
      leadId: quotation.leadId,
      performedById: userId,
      activityType: "QUOTATION_ACCEPTANCE_REPORTED",
      description: `Reported verbal acceptance of quotation ${quotation.quotationNumber}.`,
      metadata: { quotationId, note },
      at: now,
    });
    return { kind: "success", quotationId };
  });
}

export async function cancelPartnerQuotation(
  quotationId: string,
  partnerId: string,
  userId: string,
): Promise<QuotationActionResult> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const quotation = await tx.quotation.findFirst({
      where: {
        id: quotationId,
        partnerId,
        lead: { assignedPartnerId: partnerId, archivedAt: null },
      },
      select: { id: true, leadId: true, status: true, quotationNumber: true },
    });
    if (!quotation) return { kind: "not_found" };
    if (!["DRAFT", "ISSUED", "REJECTED"].includes(quotation.status)) {
      return { kind: "invalid_transition" };
    }
    const updated = await tx.quotation.updateMany({
      where: { id: quotationId, partnerId, status: quotation.status },
      data: { status: "CANCELLED", updatedAt: now },
    });
    if (updated.count !== 1) return { kind: "conflict" };
    await tx.quotationActivity.create({
      data: {
        quotationId,
        performedById: userId,
        action: "CANCELLED",
        description: `Cancelled quotation ${quotation.quotationNumber}.`,
      },
    });
    await recordLeadActivity(tx, {
      leadId: quotation.leadId,
      performedById: userId,
      activityType: "QUOTATION_CANCELLED",
      description: `Cancelled quotation ${quotation.quotationNumber}.`,
      metadata: { quotationId },
      at: now,
    });
    await tx.quotationShareToken.updateMany({
      where: { quotationId, revokedAt: null },
      data: { revokedAt: now },
    });
    return { kind: "success", quotationId };
  });
}

export async function reviewQuotationAsAdmin(
  quotationId: string,
  decision:
    | "APPROVE_DISCOUNT"
    | "REJECT_DISCOUNT"
    | "VERIFY_ACCEPTANCE"
    | "REJECT_QUOTATION"
    | "CANCEL_QUOTATION",
  evidence: string,
  adminId: string,
): Promise<QuotationActionResult> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const quotation = await tx.quotation.findUnique({
      where: { id: quotationId },
      select: {
        id: true,
        leadId: true,
        quotationNumber: true,
        status: true,
        discountStatus: true,
        validUntil: true,
        partnerId: true,
      },
    });
    if (!quotation) return { kind: "not_found" };
    let status: QuotationStatus | undefined;
    let discountStatus: QuotationDiscountStatus | undefined;
    let action: QuotationActivityAction;
    let description: string;
    switch (decision) {
      case "APPROVE_DISCOUNT":
        if (
          quotation.status !== "DRAFT" ||
          quotation.discountStatus !== "PENDING"
        ) {
          return { kind: "invalid_transition" };
        }
        discountStatus = "APPROVED";
        action = "DISCOUNT_APPROVED";
        description = "Administrator approved the requested discount.";
        break;
      case "REJECT_DISCOUNT":
        if (
          quotation.status !== "DRAFT" ||
          quotation.discountStatus !== "PENDING"
        ) {
          return { kind: "invalid_transition" };
        }
        discountStatus = "REJECTED";
        action = "DISCOUNT_REJECTED";
        description = "Administrator rejected the requested discount.";
        break;
      case "VERIFY_ACCEPTANCE":
        if (quotation.status !== "ACCEPTANCE_REPORTED")
          return { kind: "invalid_transition" };
        status = "ACCEPTED";
        action = "ACCEPTED";
        description =
          "Administrator verified the reported quotation acceptance.";
        break;
      case "REJECT_QUOTATION":
        if (!["ISSUED", "ACCEPTANCE_REPORTED"].includes(quotation.status))
          return { kind: "invalid_transition" };
        status = "REJECTED";
        action = "REJECTED";
        description = "Administrator rejected the quotation.";
        break;
      case "CANCEL_QUOTATION":
        if (
          !["DRAFT", "ISSUED", "ACCEPTANCE_REPORTED", "REJECTED"].includes(
            quotation.status,
          )
        ) {
          return { kind: "invalid_transition" };
        }
        status = "CANCELLED";
        action = "CANCELLED";
        description = "Administrator cancelled the quotation.";
        break;
    }
    if (
      quotation.status === "ACCEPTANCE_REPORTED" &&
      quotation.validUntil <= now
    ) {
      return { kind: "expired" };
    }
    const update = await tx.quotation.updateMany({
      where: {
        id: quotation.id,
        status: quotation.status,
        discountStatus: quotation.discountStatus,
      },
      data: {
        ...(status ? { status } : {}),
        ...(discountStatus
          ? {
              discountStatus,
              discountReviewedById: adminId,
              discountReviewedAt: now,
              discountReviewNote: evidence,
            }
          : {}),
        updatedAt: now,
      },
    });
    if (update.count !== 1) return { kind: "conflict" };
    await tx.quotationActivity.create({
      data: {
        quotationId: quotation.id,
        performedById: adminId,
        action,
        description,
        metadata: { evidence },
        createdAt: now,
      },
    });
    if (status === "ACCEPTED") {
      await tx.quotationShareToken.updateMany({
        where: { quotationId: quotation.id, revokedAt: null },
        data: { revokedAt: now },
      });
    }
    if (decision === "VERIFY_ACCEPTANCE") {
      await tx.activityLog.create({
        data: {
          userId: adminId,
          action: "QUOTATION_ACCEPTANCE_VERIFIED",
          entityType: "Quotation",
          entityId: quotation.id,
          metadata: { evidence },
        },
      });
    }
    return { kind: "success", quotationId };
  });
}

export async function getPublicQuotationDownload(token: string) {
  return createPublicQuotationDownload(token);
}
