"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import {
  calculatePricingSchema,
  createPricingPlanSchema,
  createPricingVersionSchema,
  pricingAddonSchema,
  pricingPlanStatusSchema,
  quotationSettingsSchema,
} from "@/features/pricing/pricing.validation";
import {
  calculatePartnerPricing,
  createPricingPlan,
  createPricingVersion,
  savePricingAddon,
  saveQuotationSettings,
  setPricingPlanActive,
} from "@/features/pricing/pricing.service";
import { consumeLeadRateLimit } from "@/features/leads/services/rate-limit.service";
import { requireAdmin, requireUser } from "@/lib/permissions";

function logFailure(error: unknown) {
  const errorType = error instanceof Error ? error.name : "UnknownError";
  console.error(`Pricing update failed (${errorType}).`);
}

function mapFailure(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return { kind: "duplicate" as const };
    if (error.code === "P2034") return { kind: "conflict" as const };
  }
  logFailure(error);
  return {
    kind: "error" as const,
    message: "We couldn't save the pricing change.",
  };
}

async function getAdminContext(scope: string) {
  const user = await requireAdmin();
  if (!(await consumeLeadRateLimit(user.id, scope, 60)))
    return "rate_limited" as const;
  return user;
}

function serializePricingResult(
  result: Awaited<ReturnType<typeof calculatePartnerPricing>>,
) {
  if (result.kind !== "success") return result;
  return {
    kind: "success" as const,
    discountStatus: result.discountStatus,
    plan: {
      ...result.plan,
      setupFee: result.plan.setupFee.toFixed(2),
      minimumSubscriptionAmount:
        result.plan.minimumSubscriptionAmount?.toFixed(2) ?? null,
      monthlyDiscount: result.plan.monthlyDiscount.toFixed(2),
      annualDiscount: result.plan.annualDiscount.toFixed(2),
    },
    calculation: {
      baseSubscription: result.calculation.baseSubscription.toFixed(2),
      addonCharges: result.calculation.addonCharges.toFixed(2),
      subtotal: result.calculation.subtotal.toFixed(2),
      planDiscount: result.calculation.planDiscount.toFixed(2),
      partnerDiscount: result.calculation.partnerDiscount.toFixed(2),
      discountAmount: result.calculation.discountAmount.toFixed(2),
      setupFee: result.calculation.setupFee.toFixed(2),
      taxableAmount: result.calculation.taxableAmount.toFixed(2),
      taxRate: result.calculation.taxRate.toFixed(2),
      taxAmount: result.calculation.taxAmount.toFixed(2),
      totalAmount: result.calculation.totalAmount.toFixed(2),
      billingCycle: result.calculation.billingCycle,
      studentCount: result.calculation.studentCount,
      lineItems: result.calculation.lineItems.map((item) => ({
        ...item,
        quantity: item.quantity.toFixed(2),
        unitPrice: item.unitPrice.toFixed(2),
        amount: item.amount.toFixed(2),
      })),
    },
  };
}

export async function calculatePricingAction(input: unknown) {
  const user = await requireUser("SALES_PARTNER");
  if (!(await consumeLeadRateLimit(user.id, "pricing-calculation", 120))) {
    return { kind: "rate_limited" as const };
  }
  const parsed = calculatePricingSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message:
        parsed.error.issues[0]?.message ?? "Check your calculator inputs.",
    };
  }
  try {
    const result = await calculatePartnerPricing(parsed.data);
    return serializePricingResult(result);
  } catch (error) {
    return mapFailure(error);
  }
}

export async function createPricingPlanAction(input: unknown) {
  const admin = await getAdminContext("pricing-plan-create");
  if (admin === "rate_limited") return { kind: "rate_limited" as const };
  const parsed = createPricingPlanSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check the package details.",
    };
  }
  try {
    const result = await createPricingPlan(parsed.data, admin.id);
    revalidatePath("/admin/settings/pricing");
    revalidatePath("/partner/resources/pricing");
    return { kind: "success" as const, ...result };
  } catch (error) {
    return mapFailure(error);
  }
}

export async function createPricingVersionAction(input: unknown) {
  const admin = await getAdminContext("pricing-version-create");
  if (admin === "rate_limited") return { kind: "rate_limited" as const };
  const parsed = createPricingVersionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check the pricing version.",
    };
  }
  try {
    const result = await createPricingVersion(parsed.data, admin.id);
    if (result.kind === "success") {
      revalidatePath("/admin/settings/pricing");
      revalidatePath("/partner/resources/pricing");
    }
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}

export async function setPricingPlanActiveAction(input: unknown) {
  const admin = await getAdminContext("pricing-plan-status");
  if (admin === "rate_limited") return { kind: "rate_limited" as const };
  const parsed = pricingPlanStatusSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check the package.",
    };
  }
  try {
    const result = await setPricingPlanActive(
      parsed.data.planId,
      parsed.data.isActive,
      admin.id,
    );
    if (result.kind === "success") {
      revalidatePath("/admin/settings/pricing");
      revalidatePath("/partner/resources/pricing");
    }
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}

export async function savePricingAddonAction(input: unknown) {
  const admin = await getAdminContext("pricing-addon-update");
  if (admin === "rate_limited") return { kind: "rate_limited" as const };
  const parsed = pricingAddonSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check the add-on details.",
    };
  }
  try {
    const result = await savePricingAddon(parsed.data, admin.id);
    revalidatePath("/admin/settings/pricing");
    revalidatePath("/partner/resources/pricing");
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}

export async function saveQuotationSettingsAction(input: unknown) {
  const admin = await getAdminContext("quotation-settings-update");
  if (admin === "rate_limited") return { kind: "rate_limited" as const };
  const parsed = quotationSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message:
        parsed.error.issues[0]?.message ?? "Check the quotation settings.",
    };
  }
  try {
    const result = await saveQuotationSettings(parsed.data, admin.id);
    if (result.kind === "success") {
      revalidatePath("/admin/settings/quotation");
      revalidatePath("/partner/resources/pricing");
      revalidatePath("/partner/leads/quotations/new");
    }
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}
