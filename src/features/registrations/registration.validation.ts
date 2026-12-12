import { z } from "zod";
import {
  normalizeIndianPhone,
  normalizeUdiseCode,
  normalizeWebsite,
} from "@/features/leads/lead.utils";

const optionalText = (limit: number) =>
  z
    .string()
    .trim()
    .max(limit)
    .optional()
    .transform((value) => value || undefined);

const registrationPhone = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .refine((value) => normalizeIndianPhone(value) !== null, {
    message: "Enter a valid Indian mobile or landline number.",
  })
  .transform((value) => normalizeIndianPhone(value) ?? "");

const registrationEmail = z
  .string()
  .trim()
  .max(254)
  .optional()
  .transform((value) => value || undefined)
  .refine(
    (value) => value === undefined || z.email().safeParse(value).success,
    "Enter a valid email address.",
  );

const registrationWebsite = z
  .string()
  .trim()
  .max(2048)
  .optional()
  .transform((value) => {
    if (!value) return undefined;
    return normalizeWebsite(value) ?? "";
  })
  .refine(
    (value) => value === undefined || value !== "",
    "Enter a valid website.",
  );

const registrationUdise = z
  .string()
  .trim()
  .max(20)
  .optional()
  .transform((value) => (value ? normalizeUdiseCode(value) : undefined))
  .refine(
    (value) => value === undefined || /^\d{11}$/.test(value),
    "UDISE code must contain 11 digits.",
  );

export const schoolRegistrationDetailsSchema = z.object({
  schoolName: z.string().trim().min(2).max(160),
  contactPersonName: z.string().trim().min(2).max(100),
  contactPersonRole: optionalText(100),
  primaryPhone: registrationPhone,
  email: registrationEmail,
  website: registrationWebsite,
  city: z.string().trim().min(2).max(100),
  state: optionalText(100),
  district: optionalText(100),
  studentCount: z
    .union([z.literal(""), z.coerce.number().int().min(0).max(1_000_000)])
    .optional()
    .transform((value) => (value === "" ? undefined : value)),
  address: optionalText(240),
  pinCode: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || undefined)
    .refine((value) => value === undefined || /^\d{6}$/.test(value)),
  udiseCode: registrationUdise,
  existingSoftware: optionalText(120),
  requirements: optionalText(2000),
  privacyAcknowledged: z.literal(true, {
    error:
      "Please review and accept the privacy notice and registration terms.",
  }),
  marketingConsent: z.boolean().default(false),
});

export const partnerRegistrationLinkSchema = z.object({
  leadId: z.string().cuid(),
  quotationId: z.string().cuid(),
});

export const publicRegistrationTokenSchema = z.object({
  token: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{40,60}$/, "This registration link is invalid."),
});

export const registrationReviewSchema = z
  .object({
    registrationId: z.string().cuid(),
    decision: z.enum(["APPROVE", "REQUEST_CHANGES", "REJECT"]),
    reason: z.string().trim().max(2000),
    allowPartialPayment: z.boolean().default(false),
    minimumPaymentAmount: z
      .string()
      .regex(/^\d{1,10}(?:\.\d{1,2})?$/)
      .optional(),
  })
  .superRefine((value, context) => {
    if (value.decision !== "APPROVE" && value.reason.trim().length < 5) {
      context.addIssue({
        code: "custom",
        message: "Provide a reason for this registration decision.",
        path: ["reason"],
      });
    }
    if (value.allowPartialPayment && !value.minimumPaymentAmount) {
      context.addIssue({
        code: "custom",
        message: "Enter the minimum verified payment required.",
        path: ["minimumPaymentAmount"],
      });
    }
  });

export const attributionResolutionSchema = z.object({
  attributionId: z.string().cuid(),
  chosenPartnerId: z.string().cuid().nullable(),
  reason: z.string().trim().min(5).max(2000),
});

export type SchoolRegistrationDetails = z.infer<
  typeof schoolRegistrationDetailsSchema
>;
