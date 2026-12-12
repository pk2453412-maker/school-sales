"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import {
  callResultSchema,
  communicationLogSchema,
} from "@/features/calling/call.validation";
import {
  CallTransactionConflict,
  logPartnerCallResult,
  logPartnerCommunication,
} from "@/features/calling/services/call.service";
import { consumeLeadRateLimit } from "@/features/leads/services/rate-limit.service";
import { requireUser } from "@/lib/permissions";

function logFailure(operation: string, error: unknown) {
  const errorType = error instanceof Error ? error.name : "UnknownError";
  console.error(`Partner ${operation} failed (${errorType}).`);
}

function mapMutationError(error: unknown) {
  if (error instanceof CallTransactionConflict) {
    return { kind: "conflict" as const };
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002")
      return { kind: "duplicate_submission" as const };
    if (error.code === "P2034") return { kind: "conflict" as const };
  }
  logFailure("communication update", error);
  return { kind: "error" as const, message: "We couldn't save that update." };
}

function revalidateActivity(leadId: string) {
  revalidatePath("/partner/leads");
  revalidatePath(`/partner/leads/${leadId}`);
  revalidatePath("/partner/leads/follow-ups");
  revalidatePath("/partner/leads/call-history");
  revalidatePath("/partner/leads/pipeline");
  revalidatePath("/partner/dashboard");
  revalidatePath("/admin/leads/activity");
  revalidatePath("/admin/leads");
}

export async function logCallResultAction(input: unknown) {
  const user = await requireUser("SALES_PARTNER");
  const partnerId = user.salesPartner?.id;
  if (!partnerId)
    return { kind: "error" as const, message: "Partner profile unavailable." };

  const parsed = callResultSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check the call details.",
    };
  }
  try {
    if (!(await consumeLeadRateLimit(user.id, "call-result", 60))) {
      return {
        kind: "rate_limited" as const,
        message: "Too many call updates. Try again later.",
      };
    }
    const result = await logPartnerCallResult(parsed.data, user.id, partnerId);
    if (result.kind === "success") revalidateActivity(parsed.data.leadId);
    return result;
  } catch (error) {
    return mapMutationError(error);
  }
}

export async function logCommunicationAction(input: unknown) {
  const user = await requireUser("SALES_PARTNER");
  const partnerId = user.salesPartner?.id;
  if (!partnerId)
    return { kind: "error" as const, message: "Partner profile unavailable." };
  const parsed = communicationLogSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message:
        parsed.error.issues[0]?.message ?? "Check the communication details.",
    };
  }
  try {
    if (!(await consumeLeadRateLimit(user.id, "communication-log", 60))) {
      return {
        kind: "rate_limited" as const,
        message: "Too many activity updates. Try again later.",
      };
    }
    const result = await logPartnerCommunication(
      parsed.data,
      user.id,
      partnerId,
    );
    if (result.kind === "success") revalidateActivity(parsed.data.leadId);
    return result;
  } catch (error) {
    return mapMutationError(error);
  }
}
