import { z } from "zod";
import { normalizeIndianPhone } from "@/features/leads/lead.utils";

const publicPhone = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .refine((value) => normalizeIndianPhone(value) !== null, {
    message: "Enter a valid Indian phone number.",
  })
  .transform((value) => normalizeIndianPhone(value) ?? "");

export const referralEnquirySchema = z.object({
  referralCode: z
    .string()
    .trim()
    .regex(/^ARC-\d{6}$/),
  schoolName: z.string().trim().min(2).max(160),
  contactPersonName: z.string().trim().min(2).max(100),
  primaryPhone: publicPhone,
  city: z.string().trim().min(2).max(100),
  email: z
    .string()
    .trim()
    .max(254)
    .refine((value) => !value || z.email().safeParse(value).success)
    .optional(),
  preferredDemoType: z
    .enum(["ONLINE_MEETING", "SCHOOL_VISIT", "PHONE_DEMO"])
    .optional(),
  privacyAcknowledged: z.literal(true),
});

export const referralCodeSchema = z.object({
  referralCode: z
    .string()
    .trim()
    .regex(/^ARC-\d{6}$/),
});

export const websiteEnquirySchema = z.object({
  enquiryKind: z.enum(["ENQUIRY", "DEMO_REQUEST"]).default("ENQUIRY"),
  schoolName: z.string().trim().min(2).max(160),
  contactPersonName: z.string().trim().min(2).max(100),
  primaryPhone: publicPhone,
  city: z.string().trim().min(2).max(100),
  email: z
    .string()
    .trim()
    .max(254)
    .refine((value) => !value || z.email().safeParse(value).success)
    .optional(),
  preferredDemoType: z
    .enum(["ONLINE_MEETING", "SCHOOL_VISIT", "PHONE_DEMO"])
    .optional(),
  notes: z.string().trim().max(500).optional(),
  privacyAcknowledged: z.literal(true),
});

export type ReferralEnquiryInput = z.infer<typeof referralEnquirySchema>;
export type WebsiteEnquiryInput = z.infer<typeof websiteEnquirySchema>;
