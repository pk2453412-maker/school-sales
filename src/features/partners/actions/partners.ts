"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  AccountStatus,
  AnnouncementAudience,
  AnnouncementPriority,
  PartnerTargetType,
} from "@prisma/client";
import { db } from "@/lib/db";
import { requireAdmin, requireUser } from "@/lib/permissions";
import {
  assignPartnerTarget,
  createAnnouncement,
  updatePartnerAccountStatus,
  updatePartnerProfileInfo,
  updatePartnerProfilePhoto,
} from "@/features/partners/partner.service";

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).optional(),
  city: z.string().trim().max(80).optional(),
  district: z.string().trim().max(80).optional(),
  state: z.string().trim().max(80).optional(),
  marketingOptIn: z.boolean().optional(),
});

export async function updatePartnerProfileAction(
  _prev: unknown,
  formData: FormData,
) {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return { error: "Partner profile not found." };

  const parsed = profileUpdateSchema.safeParse({
    fullName: formData.get("fullName"),
    phone: formData.get("phone") || undefined,
    city: formData.get("city") || undefined,
    district: formData.get("district") || undefined,
    state: formData.get("state") || undefined,
    marketingOptIn: formData.get("marketingOptIn") === "on",
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check profile details.",
    };
  }

  await updatePartnerProfileInfo(parsed.data, user.id, user.salesPartner.id);
  revalidatePath("/partner/profile");
  revalidatePath("/partner/dashboard");
  return { success: "Profile updated." };
}

export async function uploadPartnerPhotoAction(
  _prev: unknown,
  formData: FormData,
) {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return { error: "Partner profile not found." };
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Select a JPG, PNG, or WEBP image under 2 MB." };
  }

  const res = await updatePartnerProfilePhoto(
    { bytes: new Uint8Array(await file.arrayBuffer()), mimeType: file.type },
    user.id,
    user.salesPartner.id,
  );
  if (res.kind !== "success") {
    return { error: "Image must be JPG, PNG, or WEBP under 2 MB." };
  }
  revalidatePath("/partner/profile");
  return { success: "Profile photo updated." };
}

export async function updatePartnerOnboardingAction(formData: FormData) {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return;
  const actionType = String(formData.get("actionType") ?? "");
  const now = new Date();
  if (actionType === "complete") {
    await db.salesPartner.update({
      where: { id: user.salesPartner.id },
      data: { onboardingCompletedAt: now, termsAcceptedAt: now },
    });
  } else if (actionType === "skip") {
    await db.salesPartner.update({
      where: { id: user.salesPartner.id },
      data: { onboardingDismissedAt: now },
    });
  } else if (actionType === "reopen") {
    await db.salesPartner.update({
      where: { id: user.salesPartner.id },
      data: { onboardingDismissedAt: null },
    });
  } else if (actionType === "accept_terms") {
    await db.salesPartner.update({
      where: { id: user.salesPartner.id },
      data: { termsAcceptedAt: now },
    });
  }
  revalidatePath("/partner/dashboard");
  revalidatePath("/partner/profile");
}

export async function updatePartnerStatusAdminAction(
  _prev: unknown,
  formData: FormData,
) {
  const admin = await requireAdmin();
  const partnerId = String(formData.get("partnerId") ?? "");
  const status = String(formData.get("status") ?? "") as AccountStatus;
  const reason = String(formData.get("reason") ?? "").trim();

  if (
    !partnerId ||
    !["ACTIVE", "SUSPENDED", "INACTIVE"].includes(status) ||
    reason.length < 3
  ) {
    return { error: "Select a valid status and provide a brief reason." };
  }

  const res = await updatePartnerAccountStatus(
    partnerId,
    status,
    reason,
    admin.id,
  );
  if (res.kind !== "success") return { error: "Sales partner not found." };

  revalidatePath("/admin/partners");
  revalidatePath(`/admin/partners/${partnerId}`);
  return { success: `Partner account status updated to ${status}.` };
}

export async function updatePartnerTerritoryAdminAction(
  _prev: unknown,
  formData: FormData,
) {
  const admin = await requireAdmin();
  const partnerId = String(formData.get("partnerId") ?? "");
  const city = String(formData.get("city") ?? "").trim() || null;
  const district = String(formData.get("district") ?? "").trim() || null;
  const state = String(formData.get("state") ?? "").trim() || null;
  if (!partnerId) return { error: "Partner ID is required." };

  await db.salesPartner.update({
    where: { id: partnerId },
    data: { city, district, state },
  });
  await db.activityLog.create({
    data: {
      userId: admin.id,
      action: "PARTNER_TERRITORY_UPDATED",
      entityType: "SalesPartner",
      entityId: partnerId,
      metadata: { city, district, state },
    },
  });
  revalidatePath("/admin/partners");
  revalidatePath(`/admin/partners/${partnerId}`);
  return { success: "Partner territory updated." };
}

export async function assignPartnerTargetAction(
  _prev: unknown,
  formData: FormData,
) {
  const admin = await requireAdmin();
  const partnerId = String(formData.get("partnerId") ?? "");
  const targetType = String(
    formData.get("targetType") ?? "",
  ) as PartnerTargetType;
  const targetValue = String(formData.get("targetValue") ?? "").trim();
  const startStr = String(formData.get("periodStart") ?? "");
  const endStr = String(formData.get("periodEnd") ?? "");

  if (
    !partnerId ||
    !["CLIENT_CONVERSIONS", "REVENUE", "LEADS", "DEMOS"].includes(targetType) ||
    !/^\d+(\.\d{1,2})?$/.test(targetValue) ||
    Number(targetValue) <= 0
  ) {
    return { error: "Enter valid target type and positive target value." };
  }

  const periodStart = new Date(`${startStr}T00:00:00.000Z`);
  const periodEnd = new Date(`${endStr}T23:59:59.999Z`);
  if (
    Number.isNaN(periodStart.getTime()) ||
    Number.isNaN(periodEnd.getTime())
  ) {
    return { error: "Enter valid target period dates." };
  }

  const res = await assignPartnerTarget(
    { partnerId, targetType, targetValue, periodStart, periodEnd },
    admin.id,
  );
  if (res.kind !== "success") {
    return { error: "Target end date must be after start date." };
  }

  revalidatePath(`/admin/partners/${partnerId}`);
  revalidatePath("/partner/dashboard");
  return { success: "Partner target assigned." };
}

export async function createAnnouncementAction(
  _prev: unknown,
  formData: FormData,
) {
  const admin = await requireAdmin();
  const title = String(formData.get("title") ?? "").trim();
  const content = String(formData.get("content") ?? "").trim();
  const audience = String(
    formData.get("audience") ?? "ALL_PARTNERS",
  ) as AnnouncementAudience;
  const priority = String(
    formData.get("priority") ?? "NORMAL",
  ) as AnnouncementPriority;
  const expiresAtStr = String(formData.get("expiresAt") ?? "").trim();
  const isPublished = formData.get("isPublished") === "on";
  const recipientPartnerIds = formData
    .getAll("recipientPartnerIds")
    .map(String);

  if (title.length < 3 || content.length < 5) {
    return { error: "Provide an announcement title and message." };
  }
  const expiresAt = expiresAtStr
    ? new Date(`${expiresAtStr}T23:59:59.999Z`)
    : null;
  if (expiresAt && Number.isNaN(expiresAt.getTime())) {
    return { error: "Enter a valid expiration date." };
  }

  await createAnnouncement(
    {
      title,
      content,
      audience,
      priority,
      publishedAt: new Date(),
      expiresAt,
      isPublished,
      recipientPartnerIds,
    },
    admin.id,
  );

  revalidatePath("/admin/announcements");
  revalidatePath("/partner/dashboard");
  return { success: "Announcement saved." };
}

export async function toggleAnnouncementPublishAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("announcementId") ?? "");
  const isPublished = formData.get("isPublished") === "true";
  if (!id) return;
  await db.announcement.update({ where: { id }, data: { isPublished } });
  revalidatePath("/admin/announcements");
  revalidatePath("/partner/dashboard");
}
