import { SalesResourceType, TrainingProgressStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import {
  deletePrivateFile,
  inspectUploadedFile,
  readPrivateFile,
  sanitizeOriginalFileName,
  savePrivateFile,
} from "@/lib/storage";

export const SUGGESTED_TRAINING_MODULES = [
  {
    title: "1. Getting started with ArclivoLabs",
    description:
      "How the independent sales partner program works, your territory responsibilities, and code of conduct.",
    estimatedDuration: 10,
    sortOrder: 1,
    content:
      "Welcome to the ArclivoLabs Sales Partner Portal. Partners primarily generate and nurture their own school leads; company-provided leads are optional and not guaranteed. Always represent product capabilities, timelines, and pricing accurately using administrator-approved quotations.",
  },
  {
    title: "2. Understanding School ERP",
    description:
      "Core capabilities across school administration, academics, fees, attendance, and parent communication.",
    estimatedDuration: 15,
    sortOrder: 2,
    content:
      "ArclivoLabs School ERP centralizes admissions, student profiles, fee tracking, attendance, examinations, timetable management, and parent/teacher portals. Demonstrate only the live environments approved by your administrator.",
  },
  {
    title: "3. Finding potential schools",
    description:
      "Practical ways to identify local K-12 schools, check duplicate protection, and organize territory outreach.",
    estimatedDuration: 12,
    sortOrder: 3,
    content:
      "Start with private, trust-managed, and CBSE/ICSE/State-board schools in your district. Before reaching out, add the school in My Leads with school name, primary phone, and city so duplicate protection verifies ownership cleanly.",
  },
  {
    title: "4. Approaching school directors",
    description:
      "Respectful outreach strategies for principals, trustees, and school administrators.",
    estimatedDuration: 12,
    sortOrder: 4,
    content:
      "Focus on solving concrete operational pain points—fee reconciliation delays, parent communication gaps, and manual attendance registers. Always respect opt-out requests immediately and log every call outcome accurately.",
  },
  {
    title: "5. Explaining product benefits",
    description:
      "Translating ERP modules into measurable daily time savings for school staff and parents.",
    estimatedDuration: 15,
    sortOrder: 5,
    content:
      "Adapt your conversation to school size: smaller schools prioritize simple fee receipts and parent SMS/WhatsApp updates, while larger campuses value role-based staff permissions, transport tracking, and multi-wing reporting.",
  },
  {
    title: "6. Conducting a live demo",
    description:
      "Structuring a clear 30-minute product walkthrough using approved demo environments.",
    estimatedDuration: 20,
    sortOrder: 6,
    content:
      "Book every confirmed demo through the Demos tab so reminders and follow-ups stay synchronized. Walk through the School Admin Panel first, then show Teacher and Parent views.",
  },
  {
    title: "7. Preparing quotations",
    description:
      "Using the Pricing Calculator and issuing official PDF quotations with approved terms.",
    estimatedDuration: 10,
    sortOrder: 7,
    content:
      "Never quote informal discounts or custom terms in chat. Use the Pricing Calculator to verify per-student or flat packages and generate an official quotation PDF with an expiring share link.",
  },
  {
    title: "8. Handling pricing objections",
    description:
      "Addressing budget questions, existing software switching concerns, and annual vs. monthly billing.",
    estimatedDuration: 15,
    sortOrder: 8,
    content:
      "Compare the per-student monthly cost against administrative hours saved and fee leakage prevented. When an authorized discount is needed, submit a discount review request for administrator approval.",
  },
  {
    title: "9. Closing school deals",
    description:
      "Guiding schools from verbal acceptance to formal registration, payment reporting, and onboarding.",
    estimatedDuration: 15,
    sortOrder: 9,
    content:
      "After quotation acceptance, share the private school registration link. Remember that a school registration or uploaded payment receipt is verified independently by administration before the ERP account is activated.",
  },
  {
    title: "10. Understanding commissions and payouts",
    description:
      "How commission rates, payment verification, approvals, bank verification, and payouts work.",
    estimatedDuration: 10,
    sortOrder: 10,
    content:
      "Commissions are calculated strictly on verified non-reversed payments according to active administrator rules (excluding applicable taxes when configured). Approved commissions become withdrawable once your bank/UPI payout account is verified.",
  },
];

export function isValidHttpsOrRelativeUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export async function createSalesResource(
  input: {
    title: string;
    description?: string;
    resourceType: SalesResourceType;
    category: string;
    externalUrl?: string;
    content?: string;
    isPublished: boolean;
    sortOrder: number;
  },
  adminId: string,
  file?: { bytes: Uint8Array; originalName: string; mimeType: string },
) {
  let storedFile:
    | {
        storageKey: string;
        originalFileName: string;
        mimeType: string;
        fileSize: number;
      }
    | undefined;

  if (file) {
    const maxBytes = getServerEnv().RESOURCE_MAX_BYTES;
    const inspected = inspectUploadedFile({
      bytes: file.bytes,
      declaredMimeType: file.mimeType,
      maxBytes,
      allowedTypes: [
        "application/pdf",
        "image/jpeg",
        "image/png",
        "image/webp",
      ],
    });
    if (!inspected) {
      return { kind: "invalid_file" as const };
    }
    const saved = await savePrivateFile({
      bucket: "resources",
      bytes: file.bytes,
      extension: inspected.extension,
    });
    storedFile = {
      storageKey: saved.storageKey,
      originalFileName: sanitizeOriginalFileName(file.originalName, "resource"),
      mimeType: inspected.mimeType,
      fileSize: file.bytes.byteLength,
    };
  }

  try {
    const resource = await db.salesResource.create({
      data: {
        title: input.title.trim(),
        description: input.description?.trim() || null,
        resourceType: input.resourceType,
        category: input.category.trim(),
        storageKey: storedFile?.storageKey ?? null,
        originalFileName: storedFile?.originalFileName ?? null,
        mimeType: storedFile?.mimeType ?? null,
        fileSize: storedFile?.fileSize ?? null,
        externalUrl: input.externalUrl?.trim() || null,
        content: input.content?.trim() || null,
        isPublished: input.isPublished,
        sortOrder: input.sortOrder,
        createdById: adminId,
      },
      select: { id: true },
    });

    await db.activityLog.create({
      data: {
        userId: adminId,
        action: "SALES_RESOURCE_CREATED",
        entityType: "SalesResource",
        entityId: resource.id,
        metadata: {
          title: input.title.trim(),
          resourceType: input.resourceType,
          isPublished: input.isPublished,
        },
      },
    });
    return { kind: "success" as const, id: resource.id };
  } catch (error) {
    if (storedFile) {
      await deletePrivateFile("resources", storedFile.storageKey).catch(
        () => undefined,
      );
    }
    throw error;
  }
}

export async function toggleSalesResourcePublish(
  resourceId: string,
  isPublished: boolean,
  adminId: string,
) {
  const updated = await db.salesResource.updateMany({
    where: { id: resourceId },
    data: { isPublished },
  });
  if (updated.count !== 1) return { kind: "not_found" as const };
  await db.activityLog.create({
    data: {
      userId: adminId,
      action: isPublished
        ? "SALES_RESOURCE_PUBLISHED"
        : "SALES_RESOURCE_UNPUBLISHED",
      entityType: "SalesResource",
      entityId: resourceId,
    },
  });
  return { kind: "success" as const };
}

export async function deleteSalesResource(resourceId: string, adminId: string) {
  const resource = await db.salesResource.findUnique({
    where: { id: resourceId },
    select: { id: true, storageKey: true, title: true },
  });
  if (!resource) return { kind: "not_found" as const };

  await db.salesResource.delete({ where: { id: resource.id } });
  if (resource.storageKey) {
    await deletePrivateFile("resources", resource.storageKey).catch(
      () => undefined,
    );
  }
  await db.activityLog.create({
    data: {
      userId: adminId,
      action: "SALES_RESOURCE_DELETED",
      entityType: "SalesResource",
      entityId: resource.id,
      metadata: { title: resource.title },
    },
  });
  return { kind: "success" as const };
}

export async function getAuthorizedResourceFile(
  resourceId: string,
  role: "ADMIN" | "SALES_PARTNER",
) {
  const resource = await db.salesResource.findFirst({
    where: {
      id: resourceId,
      storageKey: { not: null },
      ...(role === "ADMIN" ? {} : { isPublished: true }),
    },
    select: {
      storageKey: true,
      originalFileName: true,
      mimeType: true,
    },
  });
  if (!resource?.storageKey) return null;
  const bytes = await readPrivateFile("resources", resource.storageKey);
  return {
    bytes,
    fileName: resource.originalFileName || "arclivolabs-resource",
    mimeType: resource.mimeType || "application/octet-stream",
  };
}

export async function initializeSuggestedTrainingModules(adminId: string) {
  const count = await db.trainingModule.count();
  if (count > 0) return { kind: "already_exists" as const, created: 0 };

  await db.trainingModule.createMany({
    data: SUGGESTED_TRAINING_MODULES.map((m) => ({
      ...m,
      isRequired: false,
      isPublished: true,
      createdById: adminId,
    })),
  });
  await db.activityLog.create({
    data: {
      userId: adminId,
      action: "TRAINING_MODULES_INITIALIZED",
      entityType: "TrainingModule",
      metadata: { count: SUGGESTED_TRAINING_MODULES.length },
    },
  });
  return {
    kind: "success" as const,
    created: SUGGESTED_TRAINING_MODULES.length,
  };
}

export async function createTrainingModule(
  input: {
    title: string;
    description: string;
    videoUrl?: string;
    content: string;
    estimatedDuration: number;
    sortOrder: number;
    isRequired: boolean;
    isPublished: boolean;
  },
  adminId: string,
) {
  const mod = await db.trainingModule.create({
    data: {
      title: input.title.trim(),
      description: input.description.trim(),
      videoUrl: input.videoUrl?.trim() || null,
      content: input.content.trim(),
      estimatedDuration: input.estimatedDuration,
      sortOrder: input.sortOrder,
      isRequired: input.isRequired,
      isPublished: input.isPublished,
      createdById: adminId,
    },
    select: { id: true },
  });
  await db.activityLog.create({
    data: {
      userId: adminId,
      action: "TRAINING_MODULE_CREATED",
      entityType: "TrainingModule",
      entityId: mod.id,
      metadata: { title: input.title.trim() },
    },
  });
  return mod.id;
}

export async function toggleTrainingModulePublish(
  moduleId: string,
  isPublished: boolean,
  adminId: string,
) {
  const res = await db.trainingModule.updateMany({
    where: { id: moduleId },
    data: { isPublished },
  });
  if (res.count !== 1) return false;
  await db.activityLog.create({
    data: {
      userId: adminId,
      action: isPublished
        ? "TRAINING_MODULE_PUBLISHED"
        : "TRAINING_MODULE_UNPUBLISHED",
      entityType: "TrainingModule",
      entityId: moduleId,
    },
  });
  return true;
}

export async function updatePartnerTrainingProgress(
  partnerId: string,
  trainingModuleId: string,
  status: TrainingProgressStatus,
) {
  const mod = await db.trainingModule.findFirst({
    where: { id: trainingModuleId, isPublished: true },
    select: { id: true },
  });
  if (!mod) return false;

  await db.trainingProgress.upsert({
    where: {
      partnerId_trainingModuleId: { partnerId, trainingModuleId },
    },
    create: {
      partnerId,
      trainingModuleId,
      status,
      completedAt: status === "COMPLETED" ? new Date() : null,
    },
    update: {
      status,
      completedAt: status === "COMPLETED" ? new Date() : null,
    },
  });
  return true;
}
