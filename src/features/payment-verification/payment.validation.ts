import { z } from "zod";

export const reportPaymentSchema = z
  .object({
    registrationId: z.string().cuid(),
    amount: z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/),
    paymentMethod: z.enum(["UPI", "BANK_TRANSFER", "CHEQUE", "CASH", "OTHER"]),
    transactionReference: z.string().trim().max(120).optional(),
    paymentDate: z.iso.date(),
    note: z.string().trim().max(1000).optional(),
    idempotencyKey: z.string().uuid(),
  })
  .superRefine((value, context) => {
    if (Number(value.amount) <= 0) {
      context.addIssue({
        code: "custom",
        message: "Enter an amount greater than zero.",
        path: ["amount"],
      });
    }
    if (
      ["UPI", "BANK_TRANSFER", "CHEQUE"].includes(value.paymentMethod) &&
      !value.transactionReference?.trim()
    ) {
      context.addIssue({
        code: "custom",
        message: "Enter the payment reference for this payment method.",
        path: ["transactionReference"],
      });
    }
    if (new Date(`${value.paymentDate}T00:00:00.000Z`) > new Date()) {
      context.addIssue({
        code: "custom",
        message: "Payment date cannot be in the future.",
        path: ["paymentDate"],
      });
    }
  });

export const paymentReviewSchema = z.object({
  paymentId: z.string().cuid(),
  decision: z.enum(["UNDER_REVIEW", "VERIFY", "REJECT"]),
  note: z.string().trim().min(5).max(2000),
  confirmedFundsReceived: z.boolean().default(false),
});

export const paymentReversalSchema = z.object({
  paymentId: z.string().cuid(),
  reason: z.string().trim().min(5).max(2000),
});

export const paymentEvidenceDeletionSchema = z.object({
  evidenceId: z.string().cuid(),
  reason: z.string().trim().min(5).max(2000),
});

export const registrationIdSchema = z.object({
  registrationId: z.string().cuid(),
});
