import { z } from "zod";

const money = z
  .string()
  .regex(/^\d{1,10}(?:\.\d{1,2})?$/, "Enter an amount with up to 2 decimals.");
const percent = z
  .string()
  .regex(/^\d{1,3}(?:\.\d{1,2})?$/, "Enter a percentage with up to 2 decimals.")
  .refine((value) => Number(value) <= 100, "Percentage cannot exceed 100.");
const optionalMoney = z
  .string()
  .optional()
  .transform((value) => (value?.trim() ? value.trim() : undefined))
  .pipe(money.optional());

const versionFields = z
  .object({
    pricingType: z.enum(["PER_STUDENT", "FLAT_RATE", "HYBRID"]),
    billingCycleOptions: z
      .array(z.enum(["MONTHLY", "ANNUAL"]))
      .min(1)
      .max(2)
      .refine((values) => new Set(values).size === values.length),
    pricePerStudent: optionalMoney,
    flatSubscriptionPrice: optionalMoney,
    minimumSubscriptionAmount: optionalMoney,
    setupFee: money,
    monthlyDiscount: percent,
    annualDiscount: percent,
    effectiveFrom: z.iso.date(),
    features: z.array(z.string().trim().min(1).max(120)).max(50),
  })
  .superRefine((value, context) => {
    if (
      (value.pricingType === "PER_STUDENT" || value.pricingType === "HYBRID") &&
      !value.pricePerStudent
    ) {
      context.addIssue({
        code: "custom",
        message: "Per-student pricing is required for this model.",
        path: ["pricePerStudent"],
      });
    }
    if (
      (value.pricingType === "FLAT_RATE" || value.pricingType === "HYBRID") &&
      !value.flatSubscriptionPrice
    ) {
      context.addIssue({
        code: "custom",
        message: "A fixed subscription price is required for this model.",
        path: ["flatSubscriptionPrice"],
      });
    }
  });

export const createPricingPlanSchema = versionFields.extend({
  planCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9_-]{1,39}$/),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().min(2).max(1000),
  sortOrder: z.coerce.number().int().min(0).max(10000),
});

export const createPricingVersionSchema = versionFields.extend({
  planId: z.string().cuid(),
});

export const pricingPlanStatusSchema = z.object({
  planId: z.string().cuid(),
  isActive: z.boolean(),
});

export const pricingAddonSchema = z.object({
  id: z.string().cuid().optional(),
  planId: z.string().cuid().optional(),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).optional(),
  pricingType: z.enum(["PER_STUDENT", "FLAT_RATE"]),
  price: money,
  billingCycle: z.enum(["MONTHLY", "ANNUAL", "ONE_TIME"]),
  isActive: z.boolean(),
});

export const quotationSettingsSchema = z.object({
  companyName: z.string().trim().max(160),
  companyAddress: z.string().trim().max(1000),
  companyPhone: z.string().trim().max(60),
  companyEmail: z
    .string()
    .trim()
    .max(254)
    .refine((value) => !value || z.email().safeParse(value).success),
  companyWebsite: z
    .string()
    .trim()
    .max(2048)
    .refine((value) => !value || /^https:\/\//i.test(value)),
  gstin: z
    .string()
    .trim()
    .max(20)
    .refine((value) => !value || /^[A-Z0-9]{15}$/i.test(value)),
  terms: z.string().trim().max(10000),
  defaultValidityDays: z.coerce.number().int().min(1).max(90),
  shareLinkValidityDays: z.coerce.number().int().min(1).max(90),
  taxLabel: z.string().trim().min(1).max(60),
  taxRate: percent,
  partnerDiscountsAllowed: z.boolean(),
  maxPartnerDiscountPercent: percent,
  partnerDiscountApprovalPercent: percent,
});

export const calculatePricingSchema = z.object({
  planId: z.string().cuid(),
  studentCount: z.coerce.number().int().min(1).max(500000).optional(),
  billingCycle: z.enum(["MONTHLY", "ANNUAL"]),
  addonIds: z.array(z.string().cuid()).max(50),
  partnerDiscountPercent: percent.default("0"),
});

export const createQuotationSchema = z
  .object({
    leadId: z.string().cuid(),
    planId: z.string().cuid(),
    studentCount: z.coerce.number().int().min(1).max(500000),
    billingCycle: z.enum(["MONTHLY", "ANNUAL"]),
    addonIds: z.array(z.string().cuid()).max(50),
    partnerDiscountPercent: percent.default("0"),
    previousQuotationId: z.string().cuid().optional(),
    idempotencyKey: z.string().uuid(),
    scheduleFollowUp: z.boolean().default(false),
    followUpType: z
      .enum([
        "CALL",
        "WHATSAPP",
        "EMAIL",
        "SCHOOL_VISIT",
        "DEMO_DISCUSSION",
        "PRICING_DISCUSSION",
        "OTHER",
      ])
      .default("PRICING_DISCUSSION"),
    followUpDate: z.iso.date().optional(),
    followUpTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):([0-5]\d)$/)
      .optional(),
    followUpNotes: z.string().trim().max(1000).optional(),
  })
  .superRefine((value, context) => {
    if (
      value.scheduleFollowUp &&
      (!value.followUpDate || !value.followUpTime)
    ) {
      context.addIssue({
        code: "custom",
        message: "Choose a future follow-up date and time.",
        path: ["followUpDate"],
      });
    }
  });

export const quotationIdSchema = z.object({
  quotationId: z.string().cuid(),
});

export const quotationShareSchema = z.object({
  quotationId: z.string().cuid(),
  expiresInDays: z.coerce.number().int().min(1).max(90).optional(),
});

export const quotationAcceptanceSchema = z.object({
  quotationId: z.string().cuid(),
  note: z.string().trim().min(5).max(1000),
});

export const adminQuotationDecisionSchema = z.object({
  quotationId: z.string().cuid(),
  decision: z.enum([
    "APPROVE_DISCOUNT",
    "REJECT_DISCOUNT",
    "VERIFY_ACCEPTANCE",
    "REJECT_QUOTATION",
    "CANCEL_QUOTATION",
  ]),
  evidence: z.string().trim().min(5).max(2000),
});

export type PricingPlanInput = z.infer<typeof createPricingPlanSchema>;
export type PricingVersionInput = z.infer<typeof createPricingVersionSchema>;
export type PricingAddonInput = z.infer<typeof pricingAddonSchema>;
export type QuotationSettingsInput = z.infer<typeof quotationSettingsSchema>;
