"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { consumeLeadRateLimit } from "@/features/leads/services/rate-limit.service";
import {
  deletePaymentEvidence,
  reportPartnerPayment,
  reportSchoolPayment,
  reviewClientPayment,
  reverseVerifiedPayment,
} from "@/features/payment-verification/payment.service";
import {
  paymentEvidenceDeletionSchema,
  paymentReviewSchema,
  paymentReversalSchema,
  reportPaymentSchema,
} from "@/features/payment-verification/payment.validation";
import { publicRegistrationTokenSchema } from "@/features/registrations/registration.validation";
import { consumePublicRateLimit } from "@/lib/public-rate-limit";
import { requireAdmin, requireUser } from "@/lib/permissions";

function logFailure(error: unknown) {
  const errorType = error instanceof Error ? error.name : "UnknownError";
  console.error(`Client payment operation failed (${errorType}).`);
}

function readEvidence(formData: FormData) {
  const evidenceFile = formData.get("evidence");
  if (!(evidenceFile instanceof File) || evidenceFile.size === 0) {
    return { kind: "none" as const };
  }
  if (evidenceFile.size > 5 * 1024 * 1024) {
    return { kind: "invalid" as const };
  }
  return {
    kind: "evidence" as const,
    file: evidenceFile,
  };
}

async function toEvidence(file: File) {
  return {
    bytes: new Uint8Array(await file.arrayBuffer()),
    originalName: file.name,
    declaredMimeType: file.type,
  };
}

export async function reportPaymentAction(formData: FormData) {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return { kind: "error" as const };
  const parsed = reportPaymentSchema.safeParse({
    registrationId: formData.get("registrationId"),
    amount: formData.get("amount"),
    paymentMethod: formData.get("paymentMethod"),
    transactionReference: formData.get("transactionReference") || undefined,
    paymentDate: formData.get("paymentDate"),
    note: formData.get("note") || undefined,
    idempotencyKey: formData.get("idempotencyKey"),
  });
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check the payment details.",
    };
  }
  if (!(await consumeLeadRateLimit(user.id, "payment-report", 30))) {
    return { kind: "rate_limited" as const };
  }
  const evidenceResult = readEvidence(formData);
  if (evidenceResult.kind === "invalid") {
    return { kind: "invalid_evidence" as const };
  }
  try {
    const evidence =
      evidenceResult.kind === "evidence"
        ? await toEvidence(evidenceResult.file)
        : undefined;
    const result = await reportPartnerPayment(
      parsed.data,
      user.salesPartner.id,
      user.id,
      evidence,
      user.fullName,
    );
    if (result.kind === "success" || result.kind === "duplicate_submission") {
      revalidatePath("/partner/leads/clients");
      revalidatePath("/admin/clients/verification");
      revalidatePath("/admin/clients/payments");
    }
    return result;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return { kind: "duplicate_reference" as const };
    }
    logFailure(error);
    return { kind: "error" as const };
  }
}

export async function reportSchoolPaymentAction(formData: FormData) {
  const parsed = reportPaymentSchema
    .omit({ registrationId: true })
    .extend({ token: publicRegistrationTokenSchema.shape.token })
    .safeParse({
      token: formData.get("token"),
      amount: formData.get("amount"),
      paymentMethod: formData.get("paymentMethod"),
      transactionReference: formData.get("transactionReference") || undefined,
      paymentDate: formData.get("paymentDate"),
      note: formData.get("note") || undefined,
      idempotencyKey: formData.get("idempotencyKey"),
    });
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check the payment details.",
    };
  }
  if (!(await consumePublicRateLimit("school-payment-report", 8))) {
    return { kind: "rate_limited" as const };
  }
  const evidenceResult = readEvidence(formData);
  if (evidenceResult.kind === "invalid") {
    return { kind: "invalid_evidence" as const };
  }
  try {
    const evidence =
      evidenceResult.kind === "evidence"
        ? await toEvidence(evidenceResult.file)
        : undefined;
    const { token, ...input } = parsed.data;
    const result = await reportSchoolPayment(token, input, evidence);
    if (result.kind === "success" || result.kind === "duplicate_submission") {
      revalidatePath("/admin/clients/verification");
      revalidatePath("/admin/clients/payments");
    }
    return result;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return { kind: "duplicate_reference" as const };
    }
    logFailure(error);
    return { kind: "error" as const };
  }
}

export async function reviewPaymentAction(input: unknown) {
  const admin = await requireAdmin();
  const parsed = paymentReviewSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Add the verification note.",
    };
  }
  if (!(await consumeLeadRateLimit(admin.id, "payment-review", 120))) {
    return { kind: "rate_limited" as const };
  }
  try {
    const result = await reviewClientPayment(
      parsed.data.paymentId,
      parsed.data.decision,
      parsed.data.note,
      parsed.data.confirmedFundsReceived,
      admin.id,
    );
    if (result.kind === "success") {
      revalidatePath("/admin/clients/verification");
      revalidatePath("/admin/clients/payments");
      revalidatePath("/admin/clients");
      revalidatePath("/partner/leads/clients");
    }
    return result;
  } catch (error) {
    logFailure(error);
    return { kind: "error" as const };
  }
}

export async function reversePaymentAction(input: unknown) {
  const admin = await requireAdmin();
  const parsed = paymentReversalSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Add the reversal reason.",
    };
  }
  if (!(await consumeLeadRateLimit(admin.id, "payment-reversal", 30))) {
    return { kind: "rate_limited" as const };
  }
  try {
    const result = await reverseVerifiedPayment(
      parsed.data.paymentId,
      parsed.data.reason,
      admin.id,
    );
    if (result.kind === "success") {
      revalidatePath("/admin/clients/verification");
      revalidatePath("/admin/clients/payments");
      revalidatePath("/admin/clients");
      revalidatePath("/partner/leads/clients");
    }
    return result;
  } catch (error) {
    logFailure(error);
    return { kind: "error" as const };
  }
}

export async function deletePaymentEvidenceAction(input: unknown) {
  const admin = await requireAdmin();
  const parsed = paymentEvidenceDeletionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Add a deletion reason.",
    };
  }
  if (
    !(await consumeLeadRateLimit(admin.id, "payment-evidence-deletion", 30))
  ) {
    return { kind: "rate_limited" as const };
  }
  try {
    const result = await deletePaymentEvidence(
      parsed.data.evidenceId,
      parsed.data.reason,
      admin.id,
    );
    if (result.kind === "success") {
      revalidatePath("/admin/clients/verification");
      revalidatePath("/admin/clients");
    }
    return result;
  } catch (error) {
    logFailure(error);
    return { kind: "error" as const };
  }
}
