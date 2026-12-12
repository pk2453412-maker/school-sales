"use server";

import { revalidatePath } from "next/cache";
import {
  activateClientSchema,
  clientConversionSchema,
  clientLifecycleSchema,
  manualProvisioningSchema,
  onboardingTaskSchema,
} from "@/features/clients/client.validation";
import {
  activateSchoolClient,
  convertApprovedRegistration,
  recordManualProvisioning,
  updateClientLifecycle,
  updateOnboardingTask,
} from "@/features/clients/client.service";
import { consumeLeadRateLimit } from "@/features/leads/services/rate-limit.service";
import { requireAdmin } from "@/lib/permissions";

function logFailure(error: unknown, operation: string) {
  const errorType = error instanceof Error ? error.name : "UnknownError";
  console.error(`${operation} failed (${errorType}).`);
}

export async function convertRegistrationAction(input: unknown) {
  const admin = await requireAdmin();
  const parsed = clientConversionSchema.safeParse(input);
  if (!parsed.success) return { kind: "validation_error" as const };
  if (!(await consumeLeadRateLimit(admin.id, "client-conversion", 30))) {
    return { kind: "rate_limited" as const };
  }
  try {
    const result = await convertApprovedRegistration(
      parsed.data.registrationId,
      admin.id,
    );
    if (result.kind === "success" || result.kind === "already_converted") {
      revalidatePath("/admin/clients");
      revalidatePath("/admin/clients/registrations");
      revalidatePath("/admin/clients/onboarding");
      revalidatePath("/partner/leads/clients");
      revalidatePath("/partner/dashboard");
    }
    return result;
  } catch (error) {
    logFailure(error, "Client conversion");
    return { kind: "error" as const };
  }
}

export async function updateOnboardingTaskAction(input: unknown) {
  const admin = await requireAdmin();
  const parsed = onboardingTaskSchema.safeParse(input);
  if (!parsed.success) return { kind: "validation_error" as const };
  if (!(await consumeLeadRateLimit(admin.id, "onboarding-task", 120))) {
    return { kind: "rate_limited" as const };
  }
  try {
    const result = await updateOnboardingTask(
      parsed.data.taskId,
      parsed.data.status,
      admin.id,
    );
    if (result.kind === "success") {
      revalidatePath("/admin/clients/onboarding");
      revalidatePath("/admin/clients");
      revalidatePath("/partner/leads/clients");
    }
    return result;
  } catch (error) {
    logFailure(error, "Onboarding task update");
    return { kind: "error" as const };
  }
}

export async function recordManualProvisioningAction(input: unknown) {
  const admin = await requireAdmin();
  const parsed = manualProvisioningSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "validation_error" as const,
      message:
        parsed.error.issues[0]?.message ?? "Check the provisioning details.",
    };
  }
  if (!(await consumeLeadRateLimit(admin.id, "manual-provisioning", 30))) {
    return { kind: "rate_limited" as const };
  }
  try {
    const result = await recordManualProvisioning(
      parsed.data.clientId,
      {
        externalSchoolId: parsed.data.externalSchoolId,
        schoolPortalUrl: parsed.data.schoolPortalUrl,
        schoolWebsiteUrl: parsed.data.schoolWebsiteUrl || undefined,
      },
      admin.id,
    );
    if (result.kind === "success") {
      revalidatePath("/admin/clients/onboarding");
      revalidatePath(`/admin/clients/${parsed.data.clientId}`);
      revalidatePath(`/partner/leads/clients/${parsed.data.clientId}`);
    }
    return result;
  } catch (error) {
    logFailure(error, "Manual school ERP provisioning");
    return { kind: "error" as const };
  }
}

export async function activateClientAction(input: unknown) {
  const admin = await requireAdmin();
  const parsed = activateClientSchema.safeParse(input);
  if (!parsed.success) return { kind: "validation_error" as const };
  if (!(await consumeLeadRateLimit(admin.id, "client-activation", 30))) {
    return { kind: "rate_limited" as const };
  }
  try {
    const result = await activateSchoolClient(parsed.data.clientId, admin.id);
    if (result.kind === "success") {
      revalidatePath("/admin/clients/onboarding");
      revalidatePath("/admin/clients");
      revalidatePath(`/admin/clients/${parsed.data.clientId}`);
      revalidatePath("/partner/leads/clients");
      revalidatePath(`/partner/leads/clients/${parsed.data.clientId}`);
    }
    return result;
  } catch (error) {
    logFailure(error, "School client activation");
    return { kind: "error" as const };
  }
}

export async function updateClientLifecycleAction(input: unknown) {
  const admin = await requireAdmin();
  const parsed = clientLifecycleSchema.safeParse(input);
  if (!parsed.success) return { kind: "validation_error" as const };
  if (!(await consumeLeadRateLimit(admin.id, "client-lifecycle", 30))) {
    return { kind: "rate_limited" as const };
  }
  try {
    const result = await updateClientLifecycle(
      parsed.data.clientId,
      parsed.data.status,
      parsed.data.reason,
      admin.id,
    );
    if (result.kind === "success") {
      revalidatePath("/admin/clients");
      revalidatePath(`/admin/clients/${parsed.data.clientId}`);
      revalidatePath("/partner/leads/clients");
      revalidatePath(`/partner/leads/clients/${parsed.data.clientId}`);
    }
    return result;
  } catch (error) {
    logFailure(error, "School client lifecycle update");
    return { kind: "error" as const };
  }
}
