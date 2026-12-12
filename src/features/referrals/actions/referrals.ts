"use server";

import {
  referralEnquirySchema,
  websiteEnquirySchema,
} from "@/features/referrals/referral.validation";
import {
  submitPublicWebsiteEnquiry,
  submitReferralEnquiry,
} from "@/features/registrations/registration.service";
import { consumePublicRateLimit } from "@/lib/public-rate-limit";

export async function submitReferralEnquiryAction(input: unknown) {
  const parsed = referralEnquirySchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check the enquiry details.",
    };
  }
  try {
    if (!(await consumePublicRateLimit("referral-enquiry", 12))) {
      return { kind: "rate_limited" as const };
    }
    return await submitReferralEnquiry(parsed.data);
  } catch (error) {
    const errorType = error instanceof Error ? error.name : "UnknownError";
    console.error(`Public referral enquiry failed (${errorType}).`);
    return {
      kind: "error" as const,
      message: "We couldn't submit the enquiry. Please try again.",
    };
  }
}

export async function submitWebsiteEnquiryAction(input: unknown) {
  const parsed = websiteEnquirySchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check the enquiry details.",
    };
  }
  try {
    if (!(await consumePublicRateLimit("website-enquiry", 10))) {
      return { kind: "rate_limited" as const };
    }
    return await submitPublicWebsiteEnquiry(parsed.data);
  } catch (error) {
    const errorType = error instanceof Error ? error.name : "UnknownError";
    console.error(`Public website enquiry failed (${errorType}).`);
    return {
      kind: "error" as const,
      message: "We couldn't submit the request. Please try again.",
    };
  }
}
