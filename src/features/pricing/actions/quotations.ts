"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import {
  adminQuotationDecisionSchema,
  createQuotationSchema,
  quotationAcceptanceSchema,
  quotationIdSchema,
  quotationShareSchema,
} from "@/features/pricing/pricing.validation";
import {
  cancelPartnerQuotation,
  createPartnerQuotationDraft,
  createPartnerQuotationShare,
  issuePartnerQuotation,
  reportQuotationAcceptance,
  reviewQuotationAsAdmin,
  revokePartnerQuotationShares,
} from "@/features/pricing/quotation.service";
import { consumeLeadRateLimit } from "@/features/leads/services/rate-limit.service";
import { requireAdmin, requireUser } from "@/lib/permissions";

function logFailure(error: unknown) {
  const errorType = error instanceof Error ? error.name : "UnknownError";
  console.error(`Quotation update failed (${errorType}).`);
}

function mapFailure(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return { kind: "conflict" as const };
    if (error.code === "P2034") return { kind: "conflict" as const };
  }
  logFailure(error);
  return {
    kind: "error" as const,
    message: "We couldn't save that quotation.",
  };
}

function revalidateQuotation(leadId?: string, quotationId?: string) {
  revalidatePath("/partner/leads");
  revalidatePath("/partner/dashboard");
  revalidatePath("/admin/leads/activity");
  if (leadId) {
    revalidatePath(`/partner/leads/${leadId}`);
    revalidatePath(`/partner/leads/${leadId}/quotations`);
    if (quotationId) {
      revalidatePath(`/partner/leads/${leadId}/quotations/${quotationId}`);
    }
  }
}

async function getPartnerContext(scope: string) {
  const user = await requireUser("SALES_PARTNER");
  const partnerId = user.salesPartner?.id;
  if (!partnerId) return null;
  if (!(await consumeLeadRateLimit(user.id, scope, 60)))
    return "rate_limited" as const;
  return { userId: user.id, partnerId };
}

export async function createQuotationDraftAction(input: unknown) {
  const context = await getPartnerContext("quotation-create");
  if (context === "rate_limited") return { kind: "rate_limited" as const };
  if (!context)
    return { kind: "error" as const, message: "Partner profile unavailable." };
  const parsed = createQuotationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message:
        parsed.error.issues[0]?.message ?? "Check the quotation details.",
    };
  }
  try {
    const result = await createPartnerQuotationDraft(
      parsed.data,
      context.userId,
      context.partnerId,
    );
    if (result.kind === "success")
      revalidateQuotation(parsed.data.leadId, result.quotationId);
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}

export async function issueQuotationAction(input: unknown) {
  const context = await getPartnerContext("quotation-issue");
  if (context === "rate_limited") return { kind: "rate_limited" as const };
  if (!context)
    return { kind: "error" as const, message: "Partner profile unavailable." };
  const parsed = quotationIdSchema
    .extend({ leadId: quotationIdSchema.shape.quotationId })
    .safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check the quotation.",
    };
  }
  try {
    const result = await issuePartnerQuotation(
      parsed.data.leadId,
      parsed.data.quotationId,
      context.partnerId,
      context.userId,
    );
    if (result.kind === "success")
      revalidateQuotation(parsed.data.leadId, parsed.data.quotationId);
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}

export async function reportQuotationAcceptanceAction(input: unknown) {
  const context = await getPartnerContext("quotation-acceptance-report");
  if (context === "rate_limited") return { kind: "rate_limited" as const };
  if (!context)
    return { kind: "error" as const, message: "Partner profile unavailable." };
  const parsed = quotationAcceptanceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message:
        parsed.error.issues[0]?.message ?? "Add a short acceptance note.",
    };
  }
  try {
    const result = await reportQuotationAcceptance(
      parsed.data.quotationId,
      parsed.data.note,
      context.partnerId,
      context.userId,
    );
    if (result.kind === "success") revalidateQuotation();
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}

export async function cancelQuotationAction(input: unknown) {
  const context = await getPartnerContext("quotation-cancel");
  if (context === "rate_limited") return { kind: "rate_limited" as const };
  if (!context)
    return { kind: "error" as const, message: "Partner profile unavailable." };
  const parsed = quotationIdSchema
    .extend({ leadId: quotationIdSchema.shape.quotationId })
    .safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check the quotation.",
    };
  }
  try {
    const result = await cancelPartnerQuotation(
      parsed.data.quotationId,
      context.partnerId,
      context.userId,
    );
    if (result.kind === "success")
      revalidateQuotation(parsed.data.leadId, parsed.data.quotationId);
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}

export async function createQuotationShareAction(input: unknown) {
  const context = await getPartnerContext("quotation-share");
  if (context === "rate_limited") return { kind: "rate_limited" as const };
  if (!context)
    return { kind: "error" as const, message: "Partner profile unavailable." };
  const parsed = quotationShareSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check the share link.",
    };
  }
  try {
    return await createPartnerQuotationShare(
      parsed.data.quotationId,
      context.partnerId,
      context.userId,
      parsed.data.expiresInDays,
    );
  } catch (error) {
    return mapFailure(error);
  }
}

export async function revokeQuotationSharesAction(input: unknown) {
  const context = await getPartnerContext("quotation-share-revoke");
  if (context === "rate_limited") return { kind: "rate_limited" as const };
  if (!context)
    return { kind: "error" as const, message: "Partner profile unavailable." };
  const parsed = quotationIdSchema
    .extend({ leadId: quotationIdSchema.shape.quotationId })
    .safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check the quotation.",
    };
  }
  try {
    const result = await revokePartnerQuotationShares(
      parsed.data.quotationId,
      context.partnerId,
      context.userId,
    );
    if (result.kind === "success")
      revalidateQuotation(parsed.data.leadId, parsed.data.quotationId);
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}

export async function reviewQuotationAction(input: unknown) {
  const admin = await requireAdmin();
  if (!(await consumeLeadRateLimit(admin.id, "quotation-admin-review", 120))) {
    return { kind: "rate_limited" as const };
  }
  const parsed = adminQuotationDecisionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Add the review evidence.",
    };
  }
  try {
    const result = await reviewQuotationAsAdmin(
      parsed.data.quotationId,
      parsed.data.decision,
      parsed.data.evidence,
      admin.id,
    );
    if (result.kind === "success") {
      revalidatePath("/admin/leads");
      revalidatePath("/admin/leads/activity");
      revalidatePath("/partner/leads");
      revalidatePath("/partner/dashboard");
    }
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}
