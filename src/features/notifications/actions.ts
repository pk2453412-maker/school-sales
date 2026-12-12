"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/permissions";
import {
  ADMIN_NOTIFICATION_TYPES,
  PARTNER_NOTIFICATION_TYPES,
} from "@/features/notifications/notification.constants";

export async function saveNotificationPreferencesAction(
  _prev: unknown,
  formData: FormData,
) {
  const user = await requireUser();
  const types =
    user.role === "ADMIN"
      ? ADMIN_NOTIFICATION_TYPES
      : PARTNER_NOTIFICATION_TYPES;

  await db.$transaction(
    types.map((t) => {
      const inAppEnabled = formData.get(`inApp:${t.key}`) === "on";
      const emailEnabled = formData.get(`email:${t.key}`) === "on";
      const pushEnabled = formData.get(`push:${t.key}`) === "on";
      return db.notificationPreference.upsert({
        where: {
          userId_notificationType: { userId: user.id, notificationType: t.key },
        },
        create: {
          userId: user.id,
          notificationType: t.key,
          inAppEnabled,
          emailEnabled,
          pushEnabled,
        },
        update: {
          inAppEnabled,
          emailEnabled,
          pushEnabled,
        },
      });
    }),
  );

  revalidatePath("/partner/profile");
  revalidatePath("/admin/settings");
  return { success: "Notification preferences updated." };
}
