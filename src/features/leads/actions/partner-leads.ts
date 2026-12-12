"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/permissions";
import {
  leadFormSchema,
  leadNoteSchema,
  leadStatusSchema,
} from "@/features/leads/lead.validation";
import {
  addPartnerLeadNote,
  archivePartnerLead,
  createPartnerLead,
  updatePartnerLead,
  updatePartnerLeadStatus,
} from "@/features/leads/services/lead.mutation.service";
import { consumeLeadRateLimit } from "@/features/leads/services/rate-limit.service";
import { requestDuplicateReview } from "@/features/leads/services/duplicate-review.service";

function logMutationFailure(operation: string, error: unknown) {
  const errorType = error instanceof Error ? error.name : "UnknownError";
  console.error(`Partner lead ${operation} failed (${errorType}).`);
}

function mutationFailure(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return {
        kind: "confirmed_duplicate" as const,
        message: "This school is already registered in the sales network.",
      };
    }
    if (error.code === "P2034") {
      return {
        kind: "conflict" as const,
        message:
          "This lead changed while you were editing it. Reload and try again.",
      };
    }
  }
  logMutationFailure("update", error);
  return {
    kind: "error" as const,
    message: "We couldn't save this lead. Please try again.",
  };
}

export async function createPartnerLeadAction(
  input: unknown,
  allowPossibleDuplicate: boolean,
) {
  const user = await requireUser("SALES_PARTNER");
  const partnerId = user.salesPartner?.id;
  if (!partnerId) {
    return {
      kind: "error" as const,
      message:
        "Your partner profile is unavailable. Contact your administrator.",
    };
  }
  try {
    if (!(await consumeLeadRateLimit(user.id, "create", 30))) {
      return {
        kind: "rate_limited" as const,
        message: "You’ve reached the lead creation limit. Try again later.",
      };
    }
  } catch (error) {
    return mutationFailure(error);
  }

  const parsed = leadFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const result = await createPartnerLead(
      parsed.data,
      user.id,
      partnerId,
      allowPossibleDuplicate === true,
    );
    if (result.kind === "success") {
      revalidatePath("/partner/leads");
      revalidatePath("/partner/dashboard");
    }
    return result;
  } catch (error) {
    return mutationFailure(error);
  }
}

export async function requestDuplicateReviewAction(
  input: unknown,
  reason: string,
) {
  const user = await requireUser("SALES_PARTNER");
  const partnerId = user.salesPartner?.id;
  if (!partnerId) {
    return {
      kind: "error" as const,
      message: "Your partner profile is unavailable.",
    };
  }
  try {
    if (!(await consumeLeadRateLimit(user.id, "duplicate-review", 10))) {
      return {
        kind: "rate_limited" as const,
        message: "Too many review requests. Try again later.",
      };
    }
  } catch (error) {
    return mutationFailure(error);
  }
  const parsed = leadFormSchema.safeParse(input);
  const reasonResult = z.string().trim().min(5).max(500).safeParse(reason);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message:
        parsed.error.issues[0]?.message ?? "Check the school information.",
    };
  }
  if (!reasonResult.success) {
    return {
      kind: "validation_error" as const,
      message: "Provide a reason of at least 5 characters.",
    };
  }

  try {
    const result = await requestDuplicateReview(
      parsed.data,
      reasonResult.data,
      user.id,
      partnerId,
    );
    if (result.kind === "requested" || result.kind === "already_requested") {
      revalidatePath("/admin/leads");
    }
    return result;
  } catch (error) {
    return mutationFailure(error);
  }
}

export async function updatePartnerLeadAction(
  leadId: string,
  expectedUpdatedAt: string,
  input: unknown,
  allowPossibleDuplicate: boolean,
) {
  const user = await requireUser("SALES_PARTNER");
  const partnerId = user.salesPartner?.id;
  if (!partnerId) {
    return {
      kind: "error" as const,
      message:
        "Your partner profile is unavailable. Contact your administrator.",
    };
  }
  try {
    if (!(await consumeLeadRateLimit(user.id, "edit", 120))) {
      return {
        kind: "rate_limited" as const,
        message: "Too many lead updates. Wait a little while and try again.",
      };
    }
  } catch (error) {
    return mutationFailure(error);
  }

  const idResult = z.string().cuid().safeParse(leadId);
  const dateResult = z.string().datetime().safeParse(expectedUpdatedAt);
  const parsed = leadFormSchema.safeParse(input);
  if (!idResult.success || !dateResult.success) {
    return { kind: "not_found" as const };
  }
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const result = await updatePartnerLead(
      parsed.data,
      idResult.data,
      new Date(dateResult.data),
      user.id,
      partnerId,
      allowPossibleDuplicate === true,
    );
    if (result.kind === "success") {
      revalidatePath("/partner/leads");
      revalidatePath(`/partner/leads/${leadId}`);
      revalidatePath("/partner/dashboard");
    }
    return result;
  } catch (error) {
    return mutationFailure(error);
  }
}

export async function updatePartnerLeadStatusAction(input: unknown) {
  const user = await requireUser("SALES_PARTNER");
  const partnerId = user.salesPartner?.id;
  if (!partnerId)
    return { kind: "error" as const, message: "Partner profile unavailable." };
  try {
    if (!(await consumeLeadRateLimit(user.id, "status", 60))) {
      return {
        kind: "rate_limited" as const,
        message: "Too many status updates. Try again later.",
      };
    }
  } catch (error) {
    return mutationFailure(error);
  }
  const parsed = leadStatusSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Choose a supported status.",
    };
  }

  try {
    const result = await updatePartnerLeadStatus(
      parsed.data.leadId,
      parsed.data.status,
      new Date(parsed.data.expectedUpdatedAt),
      user.id,
      partnerId,
    );
    if (result.kind === "success") {
      revalidatePath("/partner/leads");
      revalidatePath(`/partner/leads/${parsed.data.leadId}`);
      revalidatePath("/partner/dashboard");
    }
    return result;
  } catch (error) {
    return mutationFailure(error);
  }
}

export async function addPartnerLeadNoteAction(input: unknown) {
  const user = await requireUser("SALES_PARTNER");
  const partnerId = user.salesPartner?.id;
  if (!partnerId)
    return { kind: "error" as const, message: "Partner profile unavailable." };
  try {
    if (!(await consumeLeadRateLimit(user.id, "note", 60))) {
      return {
        kind: "rate_limited" as const,
        message: "Too many notes. Try again later.",
      };
    }
  } catch (error) {
    return mutationFailure(error);
  }
  const parsed = leadNoteSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check your note.",
    };
  }

  try {
    const result = await addPartnerLeadNote(
      parsed.data.leadId,
      parsed.data.note,
      new Date(parsed.data.expectedUpdatedAt),
      user.id,
      partnerId,
    );
    if (result.kind === "success") {
      revalidatePath(`/partner/leads/${parsed.data.leadId}`);
      revalidatePath("/partner/dashboard");
    }
    return result;
  } catch (error) {
    return mutationFailure(error);
  }
}

export async function archivePartnerLeadAction(input: unknown) {
  const user = await requireUser("SALES_PARTNER");
  const partnerId = user.salesPartner?.id;
  if (!partnerId)
    return { kind: "error" as const, message: "Partner profile unavailable." };
  try {
    if (!(await consumeLeadRateLimit(user.id, "archive", 20))) {
      return {
        kind: "rate_limited" as const,
        message: "Too many archive requests. Try again later.",
      };
    }
  } catch (error) {
    return mutationFailure(error);
  }
  const parsed = z
    .object({
      leadId: z.string().cuid(),
      expectedUpdatedAt: z.string().datetime(),
    })
    .safeParse(input);
  if (!parsed.success) return { kind: "not_found" as const };

  try {
    const result = await archivePartnerLead(
      parsed.data.leadId,
      new Date(parsed.data.expectedUpdatedAt),
      user.id,
      partnerId,
    );
    if (result.kind === "success") {
      revalidatePath("/partner/leads");
      revalidatePath(`/partner/leads/${parsed.data.leadId}`);
      revalidatePath("/partner/dashboard");
    }
    return result;
  } catch (error) {
    return mutationFailure(error);
  }
}
