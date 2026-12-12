import { z } from "zod";

const decimalPercent = z
  .string()
  .trim()
  .regex(/^\d{1,3}(\.\d{1,2})?$/, "Enter a percentage between 0 and 100.")
  .refine((val) => Number(val) >= 0 && Number(val) <= 100, {
    message: "Percentage must be between 0 and 100.",
  });

const positiveDecimalString = z
  .string()
  .trim()
  .regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter a valid amount.")
  .refine((val) => Number(val) > 0, {
    message: "Amount must be greater than zero.",
  });

export const commissionPolicySchema = z.object({
  renewalCommissionEnabled: z.boolean().default(false),
  excludeTaxesFromCommission: z.boolean().default(true),
  autoApproveCommissions: z.boolean().default(false),
  minimumPayoutAmount: positiveDecimalString.default("1000.00"),
  payoutScheduleNote: z
    .string()
    .trim()
    .min(5)
    .max(500)
    .default(
      "Payout requests are reviewed and processed manually by administration after bank account verification.",
    ),
  supportedPayoutMethods: z
    .array(z.enum(["BANK_TRANSFER", "UPI", "NEFT", "IMPS", "RTGS", "OTHER"]))
    .min(1)
    .default(["BANK_TRANSFER", "UPI", "NEFT", "IMPS"]),
  requireVerifiedPayoutAccount: z.boolean().default(true),
});

export const commissionRuleInputSchema = z.object({
  name: z.string().trim().min(3).max(120),
  leadSource: z
    .enum(["SELF_GENERATED", "COMPANY_ASSIGNED", "REFERRAL", "WEBSITE_ENQUIRY"])
    .nullable()
    .optional(),
  partnerId: z.string().trim().min(1).nullable().optional(),
  pricingPlanId: z.string().trim().min(1).nullable().optional(),
  rate: decimalPercent,
  priority: z.coerce.number().int().min(1).max(1000).default(100),
  applicablePaymentType: z
    .enum(["INITIAL", "RENEWAL", "ALL"])
    .default("INITIAL"),
  effectiveFrom: z.string().trim().min(10),
  effectiveUntil: z.string().trim().optional().nullable(),
});

export const commissionAdjustmentInputSchema = z.object({
  commissionTransactionId: z.string().trim().min(1),
  adjustmentAmount: z
    .string()
    .trim()
    .regex(/^-?\d{1,10}(\.\d{1,2})?$/, "Enter a valid adjustment amount.")
    .refine((val) => Number(val) !== 0, "Adjustment amount cannot be zero."),
  adjustmentType: z.enum([
    "PAYMENT_REVERSAL",
    "PARTIAL_REFUND",
    "MANUAL_CORRECTION",
    "RECOVERY",
  ]),
  reason: z.string().trim().min(5).max(500),
});

export const payoutAccountSchema = z.object({
  accountHolderName: z.string().trim().min(2).max(120),
  bankName: z.string().trim().min(2).max(120),
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{6,22}$/, "Account number must be 6 to 22 digits."),
  ifscCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Enter a valid 11-character IFSC code."),
  upiId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v === "" ? undefined : v))
    .refine(
      (v) => v === undefined || /^[\w.\-]{2,}@[a-zA-Z0-9.\-]{2,}$/.test(v),
      "Enter a valid UPI ID (e.g. name@bank).",
    ),
  currentPassword: z
    .string()
    .min(1, "Confirm your current password to update payout details."),
});

export const payoutRequestInputSchema = z.object({
  payoutAccountId: z.string().trim().min(1),
  requestedAmount: positiveDecimalString,
  idempotencyKey: z.string().trim().min(8).max(120),
});

export const recordPayoutTransferSchema = z.object({
  payoutRequestId: z.string().trim().min(1),
  paymentMethod: z.enum([
    "BANK_TRANSFER",
    "UPI",
    "NEFT",
    "IMPS",
    "RTGS",
    "OTHER",
  ]),
  transactionReference: z.string().trim().min(4).max(120),
  paidAt: z.string().trim().min(10),
  notes: z.string().trim().max(500).optional(),
});
