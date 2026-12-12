"use server";

import { revalidatePath } from "next/cache";
import { partnerRegistrationLinkSchema } from "@/features/registrations/registration.validation";
import { createPartnerRegistrationLink } from "@/features/registrations/registration.service";
import { consumeLeadRateLimit } from "@/features/leads/services/rate-limit.service";
import { requireUser } from "@/lib/permissions";

export async function createPartnerRegistrationLinkAction(input: unknown) {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return { kind: "error" as const };
  const parsed = partnerRegistrationLinkSchema.safeParse(input);
  if (!parsed.success) return { kind: "validation_error" as const };
  if (!(await consumeLeadRateLimit(user.id, "registration-link", 20))) {
    return { kind: "rate_limited" as const };
  }
  try {
    const result = await createPartnerRegistrationLink(
      parsed.data.leadId,
      parsed.data.quotationId,
      user.salesPartner.id,
      user.id,
    );
    if (result.kind === "success" || result.kind === "already_submitted") {
      revalidatePath(`/partner/leads/${parsed.data.leadId}`);
      revalidatePath("/partner/leads/clients");
    }
    return result;
  } catch (error) {
    const errorType = error instanceof Error ? error.name : "UnknownError";
    console.error(`Partner registration-link creation failed (${errorType}).`);
    return { kind: "error" as const };
  }
}
