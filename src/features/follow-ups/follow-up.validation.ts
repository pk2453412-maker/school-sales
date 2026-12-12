import { z } from "zod";

const optionalNote = z
  .string()
  .trim()
  .max(1000, "Use 1,000 characters or fewer.")
  .transform((value) => value || undefined);

const scheduledDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const scheduledTime = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/);

export const createFollowUpSchema = z.object({
  leadId: z.string().cuid(),
  title: z.string().trim().min(2).max(120),
  followUpType: z.enum([
    "CALL",
    "WHATSAPP",
    "EMAIL",
    "SCHOOL_VISIT",
    "DEMO_DISCUSSION",
    "PRICING_DISCUSSION",
    "OTHER",
  ]),
  scheduledDate,
  scheduledTime,
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
  notes: optionalNote,
  idempotencyKey: z.string().uuid(),
});

export const rescheduleFollowUpSchema = z.object({
  followUpId: z.string().cuid(),
  expectedUpdatedAt: z.string().datetime(),
  scheduledDate,
  scheduledTime,
  reason: optionalNote,
});

export const completeFollowUpSchema = z.object({
  followUpId: z.string().cuid(),
  expectedUpdatedAt: z.string().datetime(),
  notes: optionalNote,
});

export const cancelFollowUpSchema = z.object({
  followUpId: z.string().cuid(),
  expectedUpdatedAt: z.string().datetime(),
  reason: optionalNote,
});
