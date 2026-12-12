"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import {
  cancelFollowUpSchema,
  completeFollowUpSchema,
  createFollowUpSchema,
  rescheduleFollowUpSchema,
} from "@/features/follow-ups/follow-up.validation";
import {
  cancelPartnerFollowUp,
  completePartnerFollowUp,
  createPartnerFollowUp,
  reschedulePartnerFollowUp,
} from "@/features/follow-ups/services/follow-up.service";
import { consumeLeadRateLimit } from "@/features/leads/services/rate-limit.service";
import { requireUser } from "@/lib/permissions";

function logFailure(error: unknown) {
  const errorType = error instanceof Error ? error.name : "UnknownError";
  console.error(`Partner follow-up update failed (${errorType}).`);
}

function mapFailure(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002")
      return { kind: "duplicate_submission" as const };
    if (error.code === "P2034") return { kind: "conflict" as const };
  }
  logFailure(error);
  return { kind: "error" as const, message: "We couldn't save that task." };
}

function revalidateFollowUps(leadId?: string) {
  revalidatePath("/partner/leads");
  revalidatePath("/partner/leads/follow-ups");
  revalidatePath("/partner/leads/pipeline");
  revalidatePath("/partner/dashboard");
  revalidatePath("/admin/leads/activity");
  if (leadId) revalidatePath(`/partner/leads/${leadId}`);
}

async function getPartnerContext(scope: string) {
  const user = await requireUser("SALES_PARTNER");
  const partnerId = user.salesPartner?.id;
  if (!partnerId) return null;
  if (!(await consumeLeadRateLimit(user.id, scope, 60))) return "rate_limited";
  return { userId: user.id, partnerId };
}

export async function createFollowUpAction(input: unknown) {
  const context = await getPartnerContext("follow-up-create");
  if (context === "rate_limited")
    return {
      kind: "rate_limited" as const,
      message: "Too many follow-up updates. Try again later.",
    };
  if (!context)
    return { kind: "error" as const, message: "Partner profile unavailable." };
  const parsed = createFollowUpSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message:
        parsed.error.issues[0]?.message ?? "Check the follow-up details.",
    };
  }
  try {
    const result = await createPartnerFollowUp(
      parsed.data,
      context.userId,
      context.partnerId,
    );
    if (result.kind === "success") revalidateFollowUps(parsed.data.leadId);
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}

export async function rescheduleFollowUpAction(input: unknown) {
  const context = await getPartnerContext("follow-up-reschedule");
  if (context === "rate_limited")
    return {
      kind: "rate_limited" as const,
      message: "Too many follow-up updates. Try again later.",
    };
  if (!context)
    return { kind: "error" as const, message: "Partner profile unavailable." };
  const parsed = rescheduleFollowUpSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message:
        parsed.error.issues[0]?.message ?? "Choose a valid date and time.",
    };
  }
  try {
    const result = await reschedulePartnerFollowUp(
      {
        ...parsed.data,
        expectedUpdatedAt: new Date(parsed.data.expectedUpdatedAt),
      },
      context.userId,
      context.partnerId,
    );
    if (result.kind === "success") revalidateFollowUps();
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}

export async function completeFollowUpAction(input: unknown) {
  const context = await getPartnerContext("follow-up-complete");
  if (context === "rate_limited")
    return {
      kind: "rate_limited" as const,
      message: "Too many follow-up updates. Try again later.",
    };
  if (!context)
    return { kind: "error" as const, message: "Partner profile unavailable." };
  const parsed = completeFollowUpSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check this task.",
    };
  }
  try {
    const result = await completePartnerFollowUp(
      {
        ...parsed.data,
        expectedUpdatedAt: new Date(parsed.data.expectedUpdatedAt),
      },
      context.userId,
      context.partnerId,
    );
    if (result.kind === "success") revalidateFollowUps();
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}

export async function cancelFollowUpAction(input: unknown) {
  const context = await getPartnerContext("follow-up-cancel");
  if (context === "rate_limited")
    return {
      kind: "rate_limited" as const,
      message: "Too many follow-up updates. Try again later.",
    };
  if (!context)
    return { kind: "error" as const, message: "Partner profile unavailable." };
  const parsed = cancelFollowUpSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check this task.",
    };
  }
  try {
    const result = await cancelPartnerFollowUp(
      {
        ...parsed.data,
        expectedUpdatedAt: new Date(parsed.data.expectedUpdatedAt),
      },
      context.userId,
      context.partnerId,
    );
    if (result.kind === "success") revalidateFollowUps();
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}
