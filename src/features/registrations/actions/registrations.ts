"use server";

import { revalidatePath } from "next/cache";
import {
  attributionResolutionSchema,
  publicRegistrationTokenSchema,
  registrationReviewSchema,
  schoolRegistrationDetailsSchema,
} from "@/features/registrations/registration.validation";
import {
  resolveRegistrationAttribution,
  reviewSchoolRegistration,
  createPublicReferralRegistrationLink,
  submitSchoolRegistration,
  updateRequestedRegistration,
} from "@/features/registrations/registration.service";
import { consumeLeadRateLimit } from "@/features/leads/services/rate-limit.service";
import { consumePublicRateLimit } from "@/lib/public-rate-limit";
import { requireAdmin } from "@/lib/permissions";
import { referralCodeSchema } from "@/features/referrals/referral.validation";

export async function createPublicReferralRegistrationLinkAction(
  input: unknown,
) {
  const parsed = referralCodeSchema.safeParse({ referralCode: input });
  if (!parsed.success) return { kind: "invalid_referral" as const };
  try {
    if (!(await consumePublicRateLimit("school-registration-link", 12))) {
      return { kind: "rate_limited" as const };
    }
    return await createPublicReferralRegistrationLink(parsed.data.referralCode);
  } catch (error) {
    const errorType = error instanceof Error ? error.name : "UnknownError";
    console.error(`Public registration link creation failed (${errorType}).`);
    return { kind: "error" as const };
  }
}

export async function submitSchoolRegistrationAction(input: unknown) {
  const parsed = publicRegistrationTokenSchema
    .extend(schoolRegistrationDetailsSchema.shape)
    .safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message:
        parsed.error.issues[0]?.message ?? "Check the registration details.",
    };
  }
  try {
    if (!(await consumePublicRateLimit("school-registration", 8))) {
      return { kind: "rate_limited" as const };
    }
    const { token, ...details } = parsed.data;
    const result = await submitSchoolRegistration(token, details);
    if (result.kind === "success") {
      revalidatePath("/partner/leads/clients");
      revalidatePath("/admin/clients/registrations");
    }
    return result;
  } catch (error) {
    const errorType = error instanceof Error ? error.name : "UnknownError";
    console.error(`Public school registration failed (${errorType}).`);
    return {
      kind: "error" as const,
      message: "We couldn't submit the registration. Please try again.",
    };
  }
}

export async function updateRequestedRegistrationAction(input: unknown) {
  const parsed = publicRegistrationTokenSchema
    .extend(schoolRegistrationDetailsSchema.shape)
    .safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check the updated details.",
    };
  }
  try {
    if (!(await consumePublicRateLimit("school-registration-update", 8))) {
      return { kind: "rate_limited" as const };
    }
    const { token, ...details } = parsed.data;
    const result = await updateRequestedRegistration(token, details);
    if (result.kind === "success") {
      revalidatePath("/admin/clients/registrations");
    }
    return result;
  } catch (error) {
    const errorType = error instanceof Error ? error.name : "UnknownError";
    console.error(`Public school registration update failed (${errorType}).`);
    return {
      kind: "error" as const,
      message: "We couldn't update this registration. Please try again.",
    };
  }
}

export async function reviewRegistrationAction(input: unknown) {
  const admin = await requireAdmin();
  const parsed = registrationReviewSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check the review details.",
    };
  }
  if (!(await consumeLeadRateLimit(admin.id, "registration-review", 120))) {
    return { kind: "rate_limited" as const };
  }
  try {
    const result = await reviewSchoolRegistration(
      parsed.data.registrationId,
      parsed.data.decision,
      parsed.data.reason,
      parsed.data.allowPartialPayment,
      parsed.data.minimumPaymentAmount,
      admin.id,
    );
    if (result.kind === "success") {
      revalidatePath("/admin/clients/registrations");
      revalidatePath("/admin/clients/verification");
      revalidatePath("/partner/leads/clients");
    }
    return result;
  } catch (error) {
    const errorType = error instanceof Error ? error.name : "UnknownError";
    console.error(`School registration review failed (${errorType}).`);
    return { kind: "error" as const };
  }
}

export async function resolveRegistrationAttributionAction(input: unknown) {
  const admin = await requireAdmin();
  const parsed = attributionResolutionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message:
        parsed.error.issues[0]?.message ?? "Check the attribution resolution.",
    };
  }
  if (!(await consumeLeadRateLimit(admin.id, "attribution-resolution", 60))) {
    return { kind: "rate_limited" as const };
  }
  try {
    const result = await resolveRegistrationAttribution(
      parsed.data.attributionId,
      parsed.data.chosenPartnerId,
      parsed.data.reason,
      admin.id,
    );
    if (result.kind === "success") {
      revalidatePath("/admin/clients/registrations");
      revalidatePath("/admin/clients/verification");
    }
    return result;
  } catch (error) {
    const errorType = error instanceof Error ? error.name : "UnknownError";
    console.error(`Referral attribution resolution failed (${errorType}).`);
    return { kind: "error" as const };
  }
}
