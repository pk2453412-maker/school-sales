"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { SalesResourceType, TrainingProgressStatus } from "@prisma/client";
import { requireAdmin, requireUser } from "@/lib/permissions";
import {
  createSalesResource,
  createTrainingModule,
  deleteSalesResource,
  initializeSuggestedTrainingModules,
  toggleSalesResourcePublish,
  toggleTrainingModulePublish,
  updatePartnerTrainingProgress,
} from "@/features/resources/resource.service";

const createResourceSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(500).optional(),
  resourceType: z.nativeEnum(SalesResourceType),
  category: z.string().trim().min(2).max(80),
  externalUrl: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v === "" ? undefined : v))
    .refine(
      (v) => v === undefined || /^https?:\/\/.+/.test(v),
      "Enter a valid http/https URL.",
    ),
  content: z.string().trim().max(15000).optional(),
  isPublished: z.boolean(),
  sortOrder: z.coerce.number().int().min(0).max(1000).default(0),
});

const createTrainingSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5).max(600),
  videoUrl: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v === "" ? undefined : v))
    .refine(
      (v) => v === undefined || /^https:\/\/.+/.test(v),
      "Video URL must start with https://",
    ),
  content: z.string().trim().min(10).max(20000),
  estimatedDuration: z.coerce.number().int().min(1).max(300).default(10),
  sortOrder: z.coerce.number().int().min(0).max(1000).default(0),
  isRequired: z.boolean(),
  isPublished: z.boolean(),
});

export async function createSalesResourceAction(
  _prev: unknown,
  formData: FormData,
) {
  const admin = await requireAdmin();
  const parsed = createResourceSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    resourceType: formData.get("resourceType"),
    category: formData.get("category") || "Sales Materials",
    externalUrl: formData.get("externalUrl"),
    content: formData.get("content") || undefined,
    isPublished: formData.get("isPublished") === "on",
    sortOrder: formData.get("sortOrder") || 0,
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check resource details.",
    };
  }

  const uploaded = formData.get("file");
  let fileInput:
    { bytes: Uint8Array; originalName: string; mimeType: string } | undefined;
  if (uploaded instanceof File && uploaded.size > 0) {
    fileInput = {
      bytes: new Uint8Array(await uploaded.arrayBuffer()),
      originalName: uploaded.name,
      mimeType: uploaded.type,
    };
  }

  const res = await createSalesResource(parsed.data, admin.id, fileInput);
  if (res.kind === "invalid_file") {
    return {
      error:
        "Uploaded file must be a valid PDF, JPG, PNG, or WEBP within size limits.",
    };
  }

  revalidatePath("/admin/resources");
  revalidatePath("/partner/resources");
  return { success: "Sales resource saved." };
}

export async function toggleResourcePublishAction(formData: FormData) {
  const admin = await requireAdmin();
  const resourceId = String(formData.get("resourceId") ?? "");
  const isPublished = formData.get("isPublished") === "true";
  await toggleSalesResourcePublish(resourceId, isPublished, admin.id);
  revalidatePath("/admin/resources");
  revalidatePath("/partner/resources");
}

export async function deleteResourceAction(formData: FormData) {
  const admin = await requireAdmin();
  const resourceId = String(formData.get("resourceId") ?? "");
  await deleteSalesResource(resourceId, admin.id);
  revalidatePath("/admin/resources");
  revalidatePath("/partner/resources");
}

export async function initializeTrainingModulesAction() {
  const admin = await requireAdmin();
  const res = await initializeSuggestedTrainingModules(admin.id);
  revalidatePath("/admin/resources");
  revalidatePath("/partner/resources");
  if (res.kind === "already_exists") {
    return { error: "Training modules already exist." };
  }
  return { success: `Published ${res.created} suggested training modules.` };
}

export async function createTrainingModuleAction(
  _prev: unknown,
  formData: FormData,
) {
  const admin = await requireAdmin();
  const parsed = createTrainingSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description"),
    videoUrl: formData.get("videoUrl"),
    content: formData.get("content"),
    estimatedDuration: formData.get("estimatedDuration") || 10,
    sortOrder: formData.get("sortOrder") || 0,
    isRequired: formData.get("isRequired") === "on",
    isPublished: formData.get("isPublished") === "on",
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check training details.",
    };
  }
  await createTrainingModule(parsed.data, admin.id);
  revalidatePath("/admin/resources");
  revalidatePath("/partner/resources");
  return { success: "Training module created." };
}

export async function toggleTrainingPublishAction(formData: FormData) {
  const admin = await requireAdmin();
  const moduleId = String(formData.get("moduleId") ?? "");
  const isPublished = formData.get("isPublished") === "true";
  await toggleTrainingModulePublish(moduleId, isPublished, admin.id);
  revalidatePath("/admin/resources");
  revalidatePath("/partner/resources");
}

export async function updateTrainingProgressAction(formData: FormData) {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return;
  const moduleId = String(formData.get("moduleId") ?? "");
  const status = String(formData.get("status") ?? "COMPLETED");
  if (
    !moduleId ||
    !["NOT_STARTED", "IN_PROGRESS", "COMPLETED"].includes(status)
  ) {
    return;
  }
  await updatePartnerTrainingProgress(
    user.salesPartner.id,
    moduleId,
    status as TrainingProgressStatus,
  );
  revalidatePath("/partner/resources");
  revalidatePath("/partner/profile");
  revalidatePath("/admin/partners");
}
