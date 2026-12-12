"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/permissions";
import { leadFormSchema } from "@/features/leads/lead.validation";
import {
  archiveAdminLead,
  changeAdminLeadOwnership,
  createAdminCompanyLead,
  extendAdminLeadOwnership,
  restoreAdminContactPermission,
  restoreAdminLead,
} from "@/features/leads/services/lead.mutation.service";
import { consumeLeadRateLimit } from "@/features/leads/services/rate-limit.service";
import { resolveDuplicateReview } from "@/features/leads/services/duplicate-review.service";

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
  const errorType = error instanceof Error ? error.name : "UnknownError";
  console.error(`Admin lead operation failed (${errorType}).`);
  return {
    kind: "error" as const,
    message: "Unable to update this lead right now.",
  };
}

export async function createCompanyLeadAction(
  input: unknown,
  assignedPartnerId: string,
  allowPossibleDuplicate: boolean,
) {
  const admin = await requireAdmin();
  try {
    if (!(await consumeLeadRateLimit(admin.id, "admin-create", 60))) {
      return {
        kind: "rate_limited" as const,
        message: "Too many lead requests. Try again later.",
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
  const partnerId = assignedPartnerId
    ? z.string().cuid().safeParse(assignedPartnerId)
    : null;
  if (partnerId && !partnerId.success) {
    return { kind: "invalid_assignment" as const };
  }

  try {
    const result = await createAdminCompanyLead(
      parsed.data,
      admin.id,
      partnerId?.data ?? null,
      allowPossibleDuplicate === true,
    );
    if (result.kind === "success") {
      revalidatePath("/admin/leads");
      if (partnerId?.data) revalidatePath("/partner/leads");
    }
    return result;
  } catch (error) {
    return mutationFailure(error);
  }
}

const ownershipSchema = z.object({
  leadId: z.string().cuid(),
  newPartnerId: z.union([z.string().cuid(), z.literal("")]),
  reason: z
    .string()
    .trim()
    .min(5, "Enter a reason of at least 5 characters.")
    .max(500),
  expectedUpdatedAt: z.string().datetime(),
});

export async function changeLeadOwnershipAction(input: unknown) {
  const admin = await requireAdmin();
  try {
    if (!(await consumeLeadRateLimit(admin.id, "admin-ownership", 120))) {
      return {
        kind: "rate_limited" as const,
        message: "Too many ownership changes. Try again later.",
      };
    }
  } catch (error) {
    return mutationFailure(error);
  }
  const parsed = ownershipSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message:
        parsed.error.issues[0]?.message ?? "Check the ownership details.",
    };
  }

  try {
    const result = await changeAdminLeadOwnership(
      parsed.data.leadId,
      parsed.data.newPartnerId || null,
      parsed.data.reason,
      new Date(parsed.data.expectedUpdatedAt),
      admin.id,
    );
    if (result.kind === "success") {
      revalidatePath("/admin/leads");
      revalidatePath(`/admin/leads/${parsed.data.leadId}`);
      revalidatePath("/partner/leads");
      revalidatePath("/partner/dashboard");
    }
    return result;
  } catch (error) {
    return mutationFailure(error);
  }
}

export async function extendLeadOwnershipAction(input: unknown) {
  const admin = await requireAdmin();
  try {
    if (!(await consumeLeadRateLimit(admin.id, "admin-ownership", 120))) {
      return {
        kind: "rate_limited" as const,
        message: "Too many ownership changes. Try again later.",
      };
    }
  } catch (error) {
    return mutationFailure(error);
  }
  const parsed = z
    .object({
      leadId: z.string().cuid(),
      days: z.coerce.number().int().min(1).max(365),
      reason: z.string().trim().min(5).max(500),
      expectedUpdatedAt: z.string().datetime(),
    })
    .safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message:
        parsed.error.issues[0]?.message ?? "Check the ownership details.",
    };
  }

  try {
    const result = await extendAdminLeadOwnership(
      parsed.data.leadId,
      parsed.data.days,
      parsed.data.reason,
      new Date(parsed.data.expectedUpdatedAt),
      admin.id,
    );
    if (result.kind === "success") {
      revalidatePath(`/admin/leads/${parsed.data.leadId}`);
      revalidatePath("/admin/leads");
    }
    return result;
  } catch (error) {
    return mutationFailure(error);
  }
}

export async function restoreContactPermissionAction(input: unknown) {
  const admin = await requireAdmin();
  try {
    if (
      !(await consumeLeadRateLimit(admin.id, "admin-contact-permission", 30))
    ) {
      return {
        kind: "rate_limited" as const,
        message: "Too many contact preference updates. Try again later.",
      };
    }
  } catch (error) {
    return mutationFailure(error);
  }
  const parsed = z
    .object({
      leadId: z.string().cuid(),
      expectedUpdatedAt: z.string().datetime(),
      reason: z.string().trim().min(10).max(500),
      confirmed: z.literal(true),
    })
    .safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message:
        parsed.error.issues[0]?.message ??
        "Confirm renewed permission and provide its source.",
    };
  }

  try {
    const result = await restoreAdminContactPermission(
      parsed.data.leadId,
      new Date(parsed.data.expectedUpdatedAt),
      parsed.data.reason,
      admin.id,
    );
    if (result.kind === "success") {
      revalidatePath(`/admin/leads/${parsed.data.leadId}`);
      revalidatePath("/admin/leads/activity");
    }
    return result;
  } catch (error) {
    return mutationFailure(error);
  }
}

async function adminArchiveAction(
  input: unknown,
  operation: "archive" | "restore",
) {
  const admin = await requireAdmin();
  try {
    if (!(await consumeLeadRateLimit(admin.id, "admin-archive", 30))) {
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
    const mutation =
      operation === "archive" ? archiveAdminLead : restoreAdminLead;
    const result = await mutation(
      parsed.data.leadId,
      new Date(parsed.data.expectedUpdatedAt),
      admin.id,
    );
    if (result.kind === "success") {
      revalidatePath("/admin/leads");
      revalidatePath(`/admin/leads/${parsed.data.leadId}`);
    }
    return result;
  } catch (error) {
    return mutationFailure(error);
  }
}

export async function archiveLeadAction(input: unknown) {
  return adminArchiveAction(input, "archive");
}

export async function restoreLeadAction(input: unknown) {
  return adminArchiveAction(input, "restore");
}

export async function resolveDuplicateReviewAction(input: unknown) {
  const admin = await requireAdmin();
  try {
    if (
      !(await consumeLeadRateLimit(admin.id, "duplicate-review-admin", 120))
    ) {
      return {
        kind: "rate_limited" as const,
        message: "Too many review actions. Try again later.",
      };
    }
  } catch (error) {
    return mutationFailure(error);
  }
  const parsed = z
    .object({
      requestId: z.string().cuid(),
      status: z.enum(["CONFIRMED_DUPLICATE", "SEPARATE_CAMPUS"]),
      resolutionNote: z.string().trim().max(500).optional(),
    })
    .safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message:
        parsed.error.issues[0]?.message ?? "Check the review resolution.",
    };
  }

  try {
    const result = await resolveDuplicateReview(
      parsed.data.requestId,
      parsed.data.status,
      parsed.data.resolutionNote || undefined,
      admin.id,
    );
    if (result.count !== 1) {
      return {
        kind: "conflict" as const,
        message: "This review has already been resolved.",
      };
    }
    revalidatePath("/admin/leads");
    revalidatePath("/admin/leads/[id]", "page");
    return { kind: "success" as const };
  } catch (error) {
    return mutationFailure(error);
  }
}
