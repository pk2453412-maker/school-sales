"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import {
  cancelDemoSchema,
  completeDemoSchema,
  demoBookingSchema,
  demoDurationOptionsSchema,
  demoEnvironmentSchema,
  demoEnvironmentStatusSchema,
  rescheduleDemoSchema,
} from "@/features/demos/demo.validation";
import {
  acknowledgeDemoIsolation,
  cancelPartnerDemo,
  completePartnerDemo,
  createDemoEnvironment,
  createPartnerDemo,
  reschedulePartnerDemo,
  updateDemoDurationOptions,
  updateDemoEnvironmentStatus,
} from "@/features/demos/demo.service";
import { consumeLeadRateLimit } from "@/features/leads/services/rate-limit.service";
import { requireAdmin, requireUser } from "@/lib/permissions";

function logFailure(error: unknown) {
  const errorType = error instanceof Error ? error.name : "UnknownError";
  console.error(`Demo update failed (${errorType}).`);
}

function mapFailure(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002")
      return { kind: "duplicate_submission" as const };
    if (error.code === "P2034") return { kind: "conflict" as const };
  }
  logFailure(error);
  return { kind: "error" as const, message: "We couldn't save that demo." };
}

function revalidateDemos(leadId?: string) {
  revalidatePath("/partner/leads");
  revalidatePath("/partner/leads/demos");
  revalidatePath("/partner/dashboard");
  revalidatePath("/admin/leads/activity");
  if (leadId) {
    revalidatePath(`/partner/leads/${leadId}`);
    revalidatePath(`/partner/leads/${leadId}/demos`);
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

async function getAdminContext(scope: string) {
  const user = await requireAdmin();
  if (!(await consumeLeadRateLimit(user.id, scope, 60)))
    return "rate_limited" as const;
  return user;
}

export async function createDemoAction(input: unknown) {
  const context = await getPartnerContext("demo-create");
  if (context === "rate_limited")
    return {
      kind: "rate_limited" as const,
      message: "Too many demo updates. Try again later.",
    };
  if (!context)
    return { kind: "error" as const, message: "Partner profile unavailable." };
  const parsed = demoBookingSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check the demo details.",
    };
  }
  try {
    const result = await createPartnerDemo(
      parsed.data,
      context.userId,
      context.partnerId,
    );
    if (result.kind === "success") revalidateDemos(parsed.data.leadId);
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}

export async function rescheduleDemoAction(input: unknown) {
  const context = await getPartnerContext("demo-reschedule");
  if (context === "rate_limited")
    return {
      kind: "rate_limited" as const,
      message: "Too many demo updates. Try again later.",
    };
  if (!context)
    return { kind: "error" as const, message: "Partner profile unavailable." };
  const parsed = rescheduleDemoSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message:
        parsed.error.issues[0]?.message ?? "Choose a valid date and time.",
    };
  }
  try {
    const result = await reschedulePartnerDemo(
      {
        ...parsed.data,
      },
      context.userId,
      context.partnerId,
    );
    if (result.kind === "success") revalidateDemos();
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}

export async function cancelDemoAction(input: unknown) {
  const context = await getPartnerContext("demo-cancel");
  if (context === "rate_limited")
    return {
      kind: "rate_limited" as const,
      message: "Too many demo updates. Try again later.",
    };
  if (!context)
    return { kind: "error" as const, message: "Partner profile unavailable." };
  const parsed = cancelDemoSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check the cancellation.",
    };
  }
  try {
    const result = await cancelPartnerDemo(
      {
        ...parsed.data,
      },
      context.userId,
      context.partnerId,
    );
    if (result.kind === "success") revalidateDemos();
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}

export async function completeDemoAction(input: unknown) {
  const context = await getPartnerContext("demo-complete");
  if (context === "rate_limited")
    return {
      kind: "rate_limited" as const,
      message: "Too many demo updates. Try again later.",
    };
  if (!context)
    return { kind: "error" as const, message: "Partner profile unavailable." };
  const parsed = completeDemoSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message:
        parsed.error.issues[0]?.message ?? "Check the demonstration outcome.",
    };
  }
  try {
    const result = await completePartnerDemo(
      {
        ...parsed.data,
      },
      context.userId,
      context.partnerId,
    );
    if (result.kind === "success") revalidateDemos();
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}

export async function acknowledgeDemoIsolationAction() {
  const admin = await getAdminContext("demo-isolation");
  if (admin === "rate_limited") return { kind: "rate_limited" as const };
  try {
    await acknowledgeDemoIsolation(admin.id);
    revalidatePath("/admin/resources/demo");
    revalidatePath("/partner/resources/demo");
    return { kind: "success" as const };
  } catch (error) {
    return mapFailure(error);
  }
}

export async function createDemoEnvironmentAction(input: unknown) {
  const admin = await getAdminContext("demo-environment-create");
  if (admin === "rate_limited") return { kind: "rate_limited" as const };
  const parsed = demoEnvironmentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check the demo environment.",
    };
  }
  try {
    const result = await createDemoEnvironment(parsed.data, admin.id);
    if (result.kind === "success") {
      revalidatePath("/admin/resources/demo");
      revalidatePath("/partner/resources/demo");
    }
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}

export async function updateDemoEnvironmentStatusAction(input: unknown) {
  const admin = await getAdminContext("demo-environment-update");
  if (admin === "rate_limited") return { kind: "rate_limited" as const };
  const parsed = demoEnvironmentStatusSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Check the environment.",
    };
  }
  try {
    const result = await updateDemoEnvironmentStatus(parsed.data, admin.id);
    if (result.kind === "success") {
      revalidatePath("/admin/resources/demo");
      revalidatePath("/partner/resources/demo");
    }
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}

export async function saveDemoDurationsAction(input: unknown) {
  const admin = await getAdminContext("demo-duration-update");
  if (admin === "rate_limited") return { kind: "rate_limited" as const };
  const parsed = demoDurationOptionsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message: parsed.error.issues[0]?.message ?? "Choose valid durations.",
    };
  }
  try {
    const result = await updateDemoDurationOptions(parsed.data, admin.id);
    if (result.kind === "success") revalidatePath("/admin/resources/demo");
    return result;
  } catch (error) {
    return mapFailure(error);
  }
}
