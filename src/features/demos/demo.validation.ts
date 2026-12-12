import { z } from "zod";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || undefined);

const safeHttpsUrl = z
  .url()
  .max(2048)
  .refine((value) => {
    try {
      const url = new URL(value);
      const hostname = url.hostname.toLowerCase();
      return (
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        !hostname.endsWith(".localhost") &&
        !hostname.endsWith(".local") &&
        !hostname.endsWith(".internal") &&
        hostname !== "localhost" &&
        !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname) &&
        !hostname.startsWith("[")
      );
    } catch {
      return false;
    }
  }, "Use a public HTTPS URL without embedded credentials.");

export const demoEnvironmentSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().min(2).max(1000),
  demoUrl: safeHttpsUrl,
  demoType: z.enum([
    "SCHOOL_ADMIN_PANEL",
    "TEACHER_PORTAL",
    "STUDENT_PORTAL",
    "PARENT_PORTAL",
    "SCHOOL_WEBSITE",
  ]),
  instructions: optionalText(1000),
  sortOrder: z.coerce.number().int().min(0).max(10000),
  confirmedIsolation: z.literal(true),
});

export const demoEnvironmentStatusSchema = z.object({
  id: z.string().cuid(),
  isActive: z.boolean(),
  confirmedIsolation: z.literal(true),
});

export const demoBookingSchema = z.object({
  leadId: z.string().cuid(),
  demoType: z.enum(["ONLINE_MEETING", "SCHOOL_VISIT", "PHONE_DEMO"]),
  scheduledDate: z.string().regex(datePattern),
  scheduledTime: z.string().regex(timePattern),
  durationMinutes: z.coerce.number().int().min(15).max(120),
  contactPerson: optionalText(150),
  meetingUrl: safeHttpsUrl.optional().or(z.literal("")),
  meetingLocation: optionalText(240),
  notes: optionalText(1000),
  idempotencyKey: z.string().uuid(),
});

export const rescheduleDemoSchema = z.object({
  bookingId: z.string().cuid(),
  expectedUpdatedAt: z.string().datetime(),
  scheduledDate: z.string().regex(datePattern),
  scheduledTime: z.string().regex(timePattern),
  durationMinutes: z.coerce.number().int().min(15).max(120),
  notes: optionalText(500),
});

export const cancelDemoSchema = z.object({
  bookingId: z.string().cuid(),
  expectedUpdatedAt: z.string().datetime(),
  reason: optionalText(500),
});

export const completeDemoSchema = z
  .object({
    bookingId: z.string().cuid(),
    expectedUpdatedAt: z.string().datetime(),
    outcome: z.enum([
      "INTERESTED",
      "PRICING_REQUESTED",
      "REQUIRES_ANOTHER_DEMO",
      "DECISION_PENDING",
      "NOT_INTERESTED",
      "NO_SHOW",
    ]),
    confirmNotInterested: z.boolean().default(false),
    notes: optionalText(1000),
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
      .default("CALL"),
    followUpDate: z.string().regex(datePattern).optional(),
    followUpTime: z.string().regex(timePattern).optional(),
    followUpNotes: optionalText(1000),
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
    if (value.confirmNotInterested && value.outcome !== "NOT_INTERESTED") {
      context.addIssue({
        code: "custom",
        message: "Only a not-interested demo outcome can close the lead.",
        path: ["confirmNotInterested"],
      });
    }
  });

export const demoDurationOptionsSchema = z.object({
  durations: z
    .array(z.number().int().min(15).max(120).multipleOf(15))
    .min(1)
    .max(8)
    .refine((values) => new Set(values).size === values.length),
});
