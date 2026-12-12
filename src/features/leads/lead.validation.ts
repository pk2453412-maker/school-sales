import { z } from "zod";
import {
  normalizeIndianPhone,
  normalizeUdiseCode,
  normalizeWebsite,
} from "@/features/leads/lead.utils";

function optionalText(maxLength: number) {
  return z
    .string()
    .trim()
    .max(maxLength, `Use ${maxLength} characters or fewer.`)
    .transform((value) => value || undefined);
}

const phoneField = z
  .string()
  .trim()
  .min(1, "Enter a school phone number.")
  .max(32, "Enter a valid Indian phone number.")
  .refine((value) => normalizeIndianPhone(value) !== null, {
    message: "Enter a valid Indian mobile or landline number.",
  })
  .transform((value) => normalizeIndianPhone(value) ?? "");

const optionalPhoneField = z
  .string()
  .trim()
  .max(32, "Enter a valid Indian phone number.")
  .transform((value) => value || undefined)
  .refine(
    (value) => value === undefined || normalizeIndianPhone(value) !== null,
    {
      message: "Enter a valid Indian mobile or landline number.",
    },
  )
  .transform((value) =>
    value ? (normalizeIndianPhone(value) ?? undefined) : undefined,
  );

const emailField = z
  .string()
  .trim()
  .max(254, "Email address is too long.")
  .transform((value) => value || undefined)
  .refine(
    (value) => value === undefined || z.email().safeParse(value).success,
    {
      message: "Enter a valid email address.",
    },
  );

const websiteField = z
  .string()
  .trim()
  .max(2048, "Website address is too long.")
  .transform((value) => {
    if (!value) return undefined;
    return normalizeWebsite(value) ?? "";
  })
  .refine((value) => value === undefined || value !== "", {
    message: "Enter a valid http or https website.",
  });

const optionalUdise = z
  .string()
  .trim()
  .max(20, "UDISE code is too long.")
  .transform((value) => (value ? normalizeUdiseCode(value) : undefined))
  .refine(
    (value) => value === undefined || /^\d{11}$/.test(value),
    "Enter an 11-digit UDISE code.",
  );

const optionalStudentCount = z
  .string()
  .trim()
  .max(9, "Enter a valid student count.")
  .transform((value) => (value ? Number(value) : undefined))
  .refine(
    (value) =>
      value === undefined ||
      (Number.isSafeInteger(value) && value >= 0 && value <= 1_000_000),
    "Enter a whole number between 0 and 1,000,000.",
  );

export const leadFormSchema = z.object({
  schoolName: z
    .string()
    .trim()
    .min(2, "Enter the school name.")
    .max(160, "School name is too long."),
  primaryPhone: phoneField,
  city: z
    .string()
    .trim()
    .min(2, "Enter the city.")
    .max(100, "City is too long."),
  contactPersonName: optionalText(100),
  contactPersonRole: optionalText(100),
  alternatePhone: optionalPhoneField,
  email: emailField,
  website: websiteField,
  schoolType: optionalText(60),
  state: optionalText(100),
  district: optionalText(100),
  address: optionalText(240),
  pinCode: z
    .string()
    .trim()
    .transform((value) => value || undefined)
    .refine(
      (value) => value === undefined || /^\d{6}$/.test(value),
      "Enter a 6-digit PIN code.",
    ),
  udiseCode: optionalUdise,
  studentCount: optionalStudentCount,
  existingSoftware: optionalText(120),
  requirements: optionalText(2000),
  notes: optionalText(2000),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).default("MEDIUM"),
});

export type LeadFormValues = z.input<typeof leadFormSchema>;
export type ParsedLeadForm = z.output<typeof leadFormSchema>;

export const leadNoteSchema = z.object({
  leadId: z.string().cuid(),
  note: z
    .string()
    .trim()
    .min(1, "Enter a note.")
    .max(2000, "Note is too long."),
  expectedUpdatedAt: z.string().datetime(),
});

export const leadStatusSchema = z.object({
  leadId: z.string().cuid(),
  status: z.enum([
    "NEW",
    "CONTACTED",
    "INTERESTED",
    "NEGOTIATION",
    "CLOSED_LOST",
  ]),
  expectedUpdatedAt: z.string().datetime(),
});
