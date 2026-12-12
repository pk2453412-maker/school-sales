"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { updateAdminReferralLink } from "@/features/referrals/services/referral.service";
import { consumeLeadRateLimit } from "@/features/leads/services/rate-limit.service";
import { requireAdmin } from "@/lib/permissions";

const referralLinkStatusSchema = z.object({
  linkId: z.string().cuid(),
  isActive: z.boolean(),
  reason: z.string().trim().min(5).max(2000),
});

export async function updateReferralLinkStatusAction(input: unknown) {
  const admin = await requireAdmin();
  const parsed = referralLinkStatusSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message:
        parsed.error.issues[0]?.message ?? "Add a reason for this change.",
    };
  }
  if (!(await consumeLeadRateLimit(admin.id, "referral-link-status", 60))) {
    return { kind: "rate_limited" as const };
  }
  try {
    const result = await updateAdminReferralLink(
      parsed.data.linkId,
      parsed.data.isActive,
      parsed.data.reason,
      admin.id,
    );
    if (result.kind === "success") {
      revalidatePath("/admin/clients/referrals");
      revalidatePath("/partner/resources/referral");
      revalidatePath("/partner/resources/referral/history");
    }
    return result;
  } catch (error) {
    const errorType = error instanceof Error ? error.name : "UnknownError";
    console.error(`Referral link update failed (${errorType}).`);
    return { kind: "error" as const };
  }
}
