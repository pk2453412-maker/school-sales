import "server-only";

import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAdmin, requireUser } from "@/lib/permissions";
import {
  createPricingPlanSchema,
  createPricingVersionSchema,
  pricingAddonSchema,
  quotationSettingsSchema,
} from "./pricing.validation";
import { z } from "zod";
import {
  calculatePricing,
  PricingCalculationError,
  type PricingCalculation,
} from "./pricing.calculator";
import { toDecimal } from "./pricing.utils";

const QUOTATION_SETTINGS_KEY = "quotation.settings.v1";

export type QuotationSettings = {
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  companyWebsite: string;
  gstin: string;
  terms: string;
  defaultValidityDays: number;
  shareLinkValidityDays: number;
  taxLabel: string;
  taxRate: string;
  partnerDiscountsAllowed: boolean;
  maxPartnerDiscountPercent: string;
  partnerDiscountApprovalPercent: string;
};

const DEFAULT_QUOTATION_SETTINGS: QuotationSettings = {
  companyName: "",
  companyAddress: "",
  companyPhone: "",
  companyEmail: "",
  companyWebsite: "",
  gstin: "",
  terms: "",
  defaultValidityDays: 15,
  shareLinkValidityDays: 15,
  taxLabel: "Tax",
  taxRate: "0.00",
  partnerDiscountsAllowed: false,
  maxPartnerDiscountPercent: "0.00",
  partnerDiscountApprovalPercent: "0.00",
};

export type PricingResult =
  | {
      kind: "success";
      calculation: PricingCalculation;
      plan: {
        id: string;
        planCode: string;
        name: string;
        description: string;
        pricingType: "PER_STUDENT" | "FLAT_RATE" | "HYBRID";
        currency: string;
        versionId: string;
        version: number;
        setupFee: Prisma.Decimal;
        minimumSubscriptionAmount: Prisma.Decimal | null;
        monthlyDiscount: Prisma.Decimal;
        annualDiscount: Prisma.Decimal;
        features: { featureName: string; description: string | null }[];
      };
      discountStatus: "NOT_REQUESTED" | "APPROVED" | "PENDING";
    }
  | {
      kind:
        | "not_found"
        | "inactive_plan"
        | "billing_cycle_unavailable"
        | "invalid_addon"
        | "student_count_required"
        | "annual_addon_requires_annual_plan"
        | "discount_not_allowed"
        | "discount_exceeds_limit";
    };

export function parseQuotationSettings(value: unknown): QuotationSettings {
  const parsed = quotationSettingsSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error("Quotation settings are invalid. Review admin settings.");
  }
  return parsed.data;
}

export async function getQuotationSettings(
  client: typeof db | Prisma.TransactionClient = db,
): Promise<QuotationSettings> {
  const setting = await client.systemSetting.findUnique({
    where: { key: QUOTATION_SETTINGS_KEY },
    select: { value: true },
  });
  return setting
    ? parseQuotationSettings(setting.value)
    : DEFAULT_QUOTATION_SETTINGS;
}

export async function getPricingPackagesForPartner() {
  await requireUser("SALES_PARTNER");
  const now = new Date();
  const [plans, addons] = await Promise.all([
    db.pricingPlan.findMany({
      where: { isActive: true },
      select: {
        id: true,
        planCode: true,
        name: true,
        description: true,
        pricingType: true,
        currency: true,
        billingCycleOptions: true,
        versions: {
          where: {
            effectiveFrom: { lte: now },
            OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }],
          },
          orderBy: { effectiveFrom: "desc" },
          take: 1,
          select: {
            id: true,
            version: true,
            pricePerStudent: true,
            flatSubscriptionPrice: true,
            minimumSubscriptionAmount: true,
            setupFee: true,
            monthlyDiscount: true,
            annualDiscount: true,
            effectiveFrom: true,
            effectiveUntil: true,
            features: {
              select: {
                featureName: true,
                description: true,
                isIncluded: true,
                sortOrder: true,
              },
              orderBy: { sortOrder: "asc" },
            },
          },
        },
      },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    db.pricingAddon.findMany({
      where: {
        isActive: true,
        OR: [{ planId: null }, { plan: { isActive: true } }],
      },
      select: {
        id: true,
        planId: true,
        name: true,
        description: true,
        pricingType: true,
        price: true,
        billingCycle: true,
      },
      orderBy: [{ name: "asc" }],
    }),
  ]);
  return plans
    .filter((plan) => plan.versions.length > 0)
    .map((plan) => ({
      ...plan,
      addons: addons.filter(
        (addon) => addon.planId === null || addon.planId === plan.id,
      ),
    }));
}

export async function calculatePartnerPricing(input: {
  planId: string;
  studentCount?: number;
  billingCycle: "MONTHLY" | "ANNUAL";
  addonIds: string[];
  partnerDiscountPercent: string;
}): Promise<PricingResult> {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return { kind: "not_found" };
  return calculatePricingForPartner(input, user.salesPartner.id);
}

export async function calculatePricingForPartner(
  input: {
    planId: string;
    studentCount?: number;
    billingCycle: "MONTHLY" | "ANNUAL";
    addonIds: string[];
    partnerDiscountPercent: string;
  },
  _partnerId: string,
  client: typeof db | Prisma.TransactionClient = db,
): Promise<PricingResult> {
  const now = new Date();
  const plan = await client.pricingPlan.findFirst({
    where: { id: input.planId, isActive: true },
    select: {
      id: true,
      planCode: true,
      name: true,
      description: true,
      pricingType: true,
      currency: true,
      billingCycleOptions: true,
    },
  });
  if (!plan) return { kind: "not_found" };
  if (!plan.billingCycleOptions.includes(input.billingCycle)) {
    return { kind: "billing_cycle_unavailable" };
  }
  const version = await client.pricingPlanVersion.findFirst({
    where: {
      planId: plan.id,
      effectiveFrom: { lte: now },
      OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }],
    },
    orderBy: { effectiveFrom: "desc" },
    select: {
      id: true,
      version: true,
      pricePerStudent: true,
      flatSubscriptionPrice: true,
      minimumSubscriptionAmount: true,
      setupFee: true,
      monthlyDiscount: true,
      annualDiscount: true,
      features: {
        select: { featureName: true, description: true },
        orderBy: { sortOrder: "asc" },
      },
    },
  });
  if (!version) return { kind: "inactive_plan" };
  const addonIds = [...new Set(input.addonIds)];
  const addons = addonIds.length
    ? await client.pricingAddon.findMany({
        where: {
          id: { in: addonIds },
          isActive: true,
          OR: [{ planId: null }, { planId: plan.id }],
        },
        select: {
          id: true,
          name: true,
          description: true,
          pricingType: true,
          price: true,
          billingCycle: true,
        },
      })
    : [];
  if (addons.length !== addonIds.length) return { kind: "invalid_addon" };
  const settings = await getQuotationSettings(client);
  let partnerDiscountPercent: Prisma.Decimal;
  try {
    partnerDiscountPercent = new Prisma.Decimal(
      input.partnerDiscountPercent || "0",
    );
  } catch {
    return { kind: "discount_exceeds_limit" };
  }
  if (
    partnerDiscountPercent.greaterThan(0) &&
    !settings.partnerDiscountsAllowed
  ) {
    return { kind: "discount_not_allowed" };
  }
  const maxDiscount = new Prisma.Decimal(settings.maxPartnerDiscountPercent);
  if (partnerDiscountPercent.greaterThan(maxDiscount)) {
    return { kind: "discount_exceeds_limit" };
  }

  let calculation: PricingCalculation;
  try {
    calculation = calculatePricing({
      pricingType: plan.pricingType,
      pricePerStudent: version.pricePerStudent,
      flatSubscriptionPrice: version.flatSubscriptionPrice,
      minimumSubscriptionAmount: version.minimumSubscriptionAmount,
      setupFee: version.setupFee,
      monthlyDiscount: version.monthlyDiscount,
      annualDiscount: version.annualDiscount,
      billingCycle: input.billingCycle,
      studentCount: input.studentCount ?? null,
      addons,
      partnerDiscountPercent,
      taxRate: new Prisma.Decimal(settings.taxRate),
    });
  } catch (error) {
    if (error instanceof PricingCalculationError) {
      return {
        kind:
          error.code === "STUDENT_COUNT_REQUIRED"
            ? "student_count_required"
            : error.code === "ANNUAL_ADDON_REQUIRES_ANNUAL_PLAN"
              ? "annual_addon_requires_annual_plan"
              : "billing_cycle_unavailable",
      };
    }
    throw error;
  }
  const threshold = new Prisma.Decimal(settings.partnerDiscountApprovalPercent);
  const discountStatus = partnerDiscountPercent.isZero()
    ? "NOT_REQUESTED"
    : partnerDiscountPercent.greaterThan(threshold)
      ? "PENDING"
      : "APPROVED";

  return {
    kind: "success",
    calculation,
    plan: {
      ...plan,
      versionId: version.id,
      version: version.version,
      setupFee: version.setupFee,
      minimumSubscriptionAmount: version.minimumSubscriptionAmount,
      monthlyDiscount: version.monthlyDiscount,
      annualDiscount: version.annualDiscount,
      features: version.features,
    },
    discountStatus,
  };
}

export async function getAdminPricingSettings() {
  await requireAdmin();
  const [plans, addons, settings] = await Promise.all([
    db.pricingPlan.findMany({
      select: {
        id: true,
        planCode: true,
        name: true,
        description: true,
        pricingType: true,
        currency: true,
        billingCycleOptions: true,
        isActive: true,
        sortOrder: true,
        createdAt: true,
        versions: {
          select: {
            id: true,
            version: true,
            pricePerStudent: true,
            flatSubscriptionPrice: true,
            minimumSubscriptionAmount: true,
            setupFee: true,
            monthlyDiscount: true,
            annualDiscount: true,
            effectiveFrom: true,
            effectiveUntil: true,
            features: {
              select: {
                featureName: true,
                description: true,
                isIncluded: true,
                sortOrder: true,
              },
              orderBy: { sortOrder: "asc" },
            },
          },
          orderBy: { version: "desc" },
          take: 5,
        },
      },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    db.pricingAddon.findMany({
      select: {
        id: true,
        planId: true,
        name: true,
        description: true,
        pricingType: true,
        price: true,
        billingCycle: true,
        isActive: true,
      },
      orderBy: [{ name: "asc" }],
    }),
    getQuotationSettings(),
  ]);
  return { plans, addons, settings };
}

function toEffectiveDate(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

type PricingVersionFields = Pick<
  z.infer<typeof createPricingPlanSchema>,
  | "pricingType"
  | "billingCycleOptions"
  | "pricePerStudent"
  | "flatSubscriptionPrice"
  | "minimumSubscriptionAmount"
  | "setupFee"
  | "monthlyDiscount"
  | "annualDiscount"
  | "effectiveFrom"
  | "features"
>;

function toPlanVersionCreateData(
  input: PricingVersionFields,
  createdById: string,
  version = 1,
) {
  return {
    version,
    pricePerStudent: toDecimal(input.pricePerStudent),
    flatSubscriptionPrice: toDecimal(input.flatSubscriptionPrice),
    minimumSubscriptionAmount: toDecimal(input.minimumSubscriptionAmount),
    setupFee: new Prisma.Decimal(input.setupFee),
    monthlyDiscount: new Prisma.Decimal(input.monthlyDiscount),
    annualDiscount: new Prisma.Decimal(input.annualDiscount),
    effectiveFrom: toEffectiveDate(input.effectiveFrom),
    createdById,
    features: {
      create: input.features.map((featureName, sortOrder) => ({
        featureName,
        isIncluded: true,
        sortOrder,
      })),
    },
  };
}

export async function createPricingPlan(
  input: z.infer<typeof createPricingPlanSchema>,
  createdById: string,
) {
  return db.$transaction(async (tx) => {
    const plan = await tx.pricingPlan.create({
      data: {
        planCode: input.planCode,
        name: input.name,
        description: input.description,
        pricingType: input.pricingType,
        currency: "INR",
        billingCycleOptions: input.billingCycleOptions,
        sortOrder: input.sortOrder,
        isActive: false,
        versions: {
          create: toPlanVersionCreateData(input, createdById),
        },
      },
      select: { id: true, name: true },
    });
    await tx.activityLog.create({
      data: {
        userId: createdById,
        action: "PRICING_PLAN_CREATED",
        entityType: "PricingPlan",
        entityId: plan.id,
        metadata: { planCode: input.planCode, name: input.name },
      },
    });
    return plan;
  });
}

export async function createPricingVersion(
  input: z.infer<typeof createPricingVersionSchema>,
  createdById: string,
) {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.planId}))`;
    const plan = await tx.pricingPlan.findUnique({
      where: { id: input.planId },
      select: { id: true, name: true, pricingType: true },
    });
    if (!plan) return { kind: "not_found" as const };
    if (plan.pricingType !== input.pricingType) {
      return { kind: "pricing_model_immutable" as const };
    }
    const effectiveFrom = toEffectiveDate(input.effectiveFrom);
    if (effectiveFrom.getTime() < new Date().setUTCHours(0, 0, 0, 0)) {
      return { kind: "effective_date_in_past" as const };
    }
    const versions = await tx.pricingPlanVersion.findMany({
      where: { planId: plan.id },
      select: {
        id: true,
        version: true,
        effectiveFrom: true,
        effectiveUntil: true,
      },
      orderBy: { effectiveFrom: "asc" },
    });
    if (versions.some((version) => version.effectiveFrom >= effectiveFrom)) {
      return { kind: "overlap" as const };
    }
    const overlap = versions.find(
      (version) =>
        (!version.effectiveUntil || version.effectiveUntil > effectiveFrom) &&
        version.effectiveFrom < effectiveFrom,
    );
    if (overlap) {
      await tx.pricingPlanVersion.update({
        where: { id: overlap.id },
        data: { effectiveUntil: effectiveFrom },
      });
    }
    const versionNumber =
      Math.max(0, ...versions.map((version) => version.version)) + 1;
    const created = await tx.pricingPlanVersion.create({
      data: {
        planId: plan.id,
        ...toPlanVersionCreateData(input, createdById, versionNumber),
      },
      select: { id: true, version: true },
    });
    await tx.activityLog.create({
      data: {
        userId: createdById,
        action: "PRICING_PLAN_VERSION_CREATED",
        entityType: "PricingPlanVersion",
        entityId: created.id,
        metadata: { planId: plan.id, version: versionNumber },
      },
    });
    return { kind: "success" as const, ...created };
  });
}

export async function setPricingPlanActive(
  planId: string,
  isActive: boolean,
  updatedById: string,
) {
  return db.$transaction(async (tx) => {
    if (isActive) {
      const currentVersion = await tx.pricingPlanVersion.findFirst({
        where: {
          planId,
          effectiveFrom: { lte: new Date() },
          OR: [
            { effectiveUntil: null },
            { effectiveUntil: { gt: new Date() } },
          ],
        },
        select: { id: true },
      });
      if (!currentVersion) return { kind: "no_current_version" as const };
    }
    const updated = await tx.pricingPlan.updateMany({
      where: { id: planId },
      data: { isActive },
    });
    if (updated.count !== 1) return { kind: "not_found" as const };
    await tx.activityLog.create({
      data: {
        userId: updatedById,
        action: isActive
          ? "PRICING_PLAN_ACTIVATED"
          : "PRICING_PLAN_DEACTIVATED",
        entityType: "PricingPlan",
        entityId: planId,
      },
    });
    return { kind: "success" as const };
  });
}

export async function savePricingAddon(
  input: z.infer<typeof pricingAddonSchema>,
  updatedById: string,
) {
  return db.$transaction(async (tx) => {
    const data = {
      planId: input.planId ?? null,
      name: input.name,
      description: input.description,
      pricingType: input.pricingType,
      price: new Prisma.Decimal(input.price),
      billingCycle: input.billingCycle,
      isActive: input.isActive,
    };
    const addon = input.id
      ? await tx.pricingAddon.update({
          where: { id: input.id },
          data,
          select: { id: true },
        })
      : await tx.pricingAddon.create({
          data,
          select: { id: true },
        });
    await tx.activityLog.create({
      data: {
        userId: updatedById,
        action: input.id ? "PRICING_ADDON_UPDATED" : "PRICING_ADDON_CREATED",
        entityType: "PricingAddon",
        entityId: addon.id,
        metadata: {
          name: input.name,
          active: input.isActive,
          price: input.price,
        },
      },
    });
    return { kind: "success" as const, id: addon.id };
  });
}

export async function saveQuotationSettings(
  input: z.infer<typeof quotationSettingsSchema>,
  updatedById: string,
) {
  if (
    new Prisma.Decimal(input.partnerDiscountApprovalPercent).greaterThan(
      input.maxPartnerDiscountPercent,
    )
  ) {
    return { kind: "invalid_discount_threshold" as const };
  }
  await db.$transaction(async (tx) => {
    await tx.systemSetting.upsert({
      where: { key: QUOTATION_SETTINGS_KEY },
      create: {
        key: QUOTATION_SETTINGS_KEY,
        value: input,
      },
      update: { value: input },
    });
    await tx.activityLog.create({
      data: {
        userId: updatedById,
        action: "QUOTATION_SETTINGS_UPDATED",
        entityType: "SystemSetting",
        entityId: QUOTATION_SETTINGS_KEY,
        metadata: {
          taxRate: input.taxRate,
          partnerDiscountsAllowed: input.partnerDiscountsAllowed,
          defaultValidityDays: input.defaultValidityDays,
        },
      },
    });
  });
  return { kind: "success" as const };
}

export async function getPricingPackageForQuote(planId: string) {
  const user = await requireUser("SALES_PARTNER");
  const result = await calculatePricingForPartner(
    {
      planId,
      billingCycle: "MONTHLY",
      addonIds: [],
      partnerDiscountPercent: "0",
    },
    user.salesPartner?.id ?? "",
  );
  return result.kind === "success" ? result : null;
}
