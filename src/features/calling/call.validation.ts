import { z } from "zod";

const optionalNote = z
  .string()
  .trim()
  .max(1000, "Use 1,000 characters or fewer.")
  .transform((value) => value || undefined);

const scheduledDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const scheduledTime = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/);

export const callResultSchema = z
  .object({
    leadId: z.string().cuid(),
    outcome: z.enum([
      "INTERESTED",
      "NOT_INTERESTED",
      "NO_ANSWER",
      "CALL_BACK_LATER",
      "DEMO_REQUESTED",
      "WRONG_NUMBER",
      "BUSY",
      "CONNECTED",
      "OTHER",
    ]),
    callDirection: z.enum(["INBOUND", "OUTBOUND"]).default("OUTBOUND"),
    contactNumber: z.enum(["primary", "alternate"]).default("primary"),
    notes: optionalNote,
    scheduleFollowUp: z.boolean().default(false),
    followUpDate: scheduledDate.optional(),
    followUpTime: scheduledTime.optional(),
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
    followUpNotes: optionalNote,
    confirmNotInterested: z.boolean().default(false),
    markDoNotContact: z.boolean().default(false),
    followUpId: z.string().cuid().optional(),
    idempotencyKey: z.string().uuid(),
  })
  .superRefine((value, context) => {
    if (
      value.scheduleFollowUp &&
      (!value.followUpDate || !value.followUpTime)
    ) {
      context.addIssue({
        code: "custom",
        message: "Choose a follow-up date and time.",
        path: ["followUpDate"],
      });
    }
    if (value.confirmNotInterested && value.outcome !== "NOT_INTERESTED") {
      context.addIssue({
        code: "custom",
        message: "Only a not-interested call can close this lead.",
        path: ["confirmNotInterested"],
      });
    }
  });

export const communicationLogSchema = z.object({
  leadId: z.string().cuid(),
  communicationType: z.enum(["WHATSAPP", "EMAIL", "IN_PERSON"]),
  communicationOutcome: z.enum([
    "CONVERSATION_REPORTED",
    "NO_RESPONSE",
    "MESSAGE_SENT",
    "OPTED_OUT",
    "OTHER",
  ]),
  notes: optionalNote,
  idempotencyKey: z.string().uuid(),
});
