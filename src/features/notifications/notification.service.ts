import { NotificationPriority, Prisma } from "@prisma/client";
import { sendNotification, setVapidDetails } from "web-push";
import { db } from "@/lib/db";
import {
  decryptSensitiveText,
  encryptSensitiveText,
  isEncryptionConfigured,
} from "@/lib/crypto";
import { getServerEnv } from "@/lib/env";
import { logEvent } from "@/lib/logger";
import {
  isMailConfigured,
  sendPortalNotificationEmail,
} from "@/features/auth/mail";
import { ALL_NOTIFICATION_TYPE_DEFAULTS } from "./notification.constants";

export function isWebPushConfigured(): boolean {
  try {
    const env = getServerEnv();
    return Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
  } catch {
    return false;
  }
}

export function getPublicVapidKey(): string | null {
  try {
    return getServerEnv().VAPID_PUBLIC_KEY ?? null;
  } catch {
    return null;
  }
}

export type CreateNotificationInput = {
  recipientUserId: string;
  notificationType: string;
  title: string;
  message: string;
  entityType?: string;
  entityId?: string;
  actionUrl?: string;
  priority?: NotificationPriority;
  dedupeKey?: string;
  lockScreenSafeSummary?: string;
};

export async function getEffectiveNotificationPreference(
  client: typeof db | Prisma.TransactionClient,
  userId: string,
  notificationType: string,
) {
  const pref = await client.notificationPreference.findUnique({
    where: { userId_notificationType: { userId, notificationType } },
    select: { inAppEnabled: true, emailEnabled: true, pushEnabled: true },
  });
  if (pref) return pref;

  const meta = ALL_NOTIFICATION_TYPE_DEFAULTS.get(notificationType);
  return {
    inAppEnabled: true,
    emailEnabled: meta?.defaultEmail ?? false,
    pushEnabled: meta?.defaultPush ?? true,
  };
}

export async function dispatchNotification(
  input: CreateNotificationInput,
  client: typeof db | Prisma.TransactionClient = db,
) {
  const pref = await getEffectiveNotificationPreference(
    client,
    input.recipientUserId,
    input.notificationType,
  );

  if (!pref.inAppEnabled && !pref.emailEnabled && !pref.pushEnabled) {
    return { kind: "muted_by_preference" as const };
  }

  let notificationId: string | null = null;
  if (pref.inAppEnabled) {
    if (input.dedupeKey) {
      const existing = await client.notification.findUnique({
        where: { dedupeKey: input.dedupeKey },
        select: { id: true },
      });
      if (existing) {
        return { kind: "deduplicated" as const, notificationId: existing.id };
      }
    }

    try {
      const created = await client.notification.create({
        data: {
          recipientUserId: input.recipientUserId,
          notificationType: input.notificationType,
          title: input.title.slice(0, 160),
          message: input.message.slice(0, 1000),
          entityType: input.entityType ?? null,
          entityId: input.entityId ?? null,
          actionUrl: input.actionUrl ?? null,
          priority: input.priority ?? "NORMAL",
          dedupeKey: input.dedupeKey ?? null,
        },
        select: { id: true },
      });
      notificationId = created.id;
      await client.notificationDelivery.create({
        data: {
          notificationId: created.id,
          channel: "IN_APP",
          status: "SENT",
          deliveredAt: new Date(),
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        return { kind: "deduplicated" as const };
      }
      throw error;
    }
  }

  if (notificationId && (pref.emailEnabled || pref.pushEnabled)) {
    const jobKey = `notify-delivery:${notificationId}`;
    await client.automationJob.upsert({
      where: { idempotencyKey: jobKey },
      create: {
        jobType: "DELIVER_NOTIFICATION_CHANNELS",
        payload: {
          notificationId,
          deliverEmail: pref.emailEnabled,
          deliverPush: pref.pushEnabled,
          lockScreenSafeSummary:
            input.lockScreenSafeSummary ??
            "Open ArclivoLabs Sales to review this update.",
        },
        scheduledAt: new Date(),
        status: "PENDING",
        maxAttempts: 3,
        idempotencyKey: jobKey,
      },
      update: {},
    });
  }

  return { kind: "created" as const, notificationId };
}

export async function notifyActiveAdmins(
  input: Omit<CreateNotificationInput, "recipientUserId">,
  client: typeof db | Prisma.TransactionClient = db,
) {
  const admins = await client.user.findMany({
    where: { role: "ADMIN", status: "ACTIVE" },
    select: { id: true },
  });
  for (const admin of admins) {
    await dispatchNotification(
      {
        ...input,
        recipientUserId: admin.id,
        dedupeKey: input.dedupeKey
          ? `${input.dedupeKey}:admin:${admin.id}`
          : undefined,
      },
      client,
    );
  }
}

export async function deliverExternalChannelsForNotification(payload: {
  notificationId: string;
  deliverEmail: boolean;
  deliverPush: boolean;
  lockScreenSafeSummary?: string;
}) {
  const notification = await db.notification.findUnique({
    where: { id: payload.notificationId },
    select: {
      id: true,
      recipientUserId: true,
      notificationType: true,
      title: true,
      message: true,
      actionUrl: true,
      recipient: { select: { email: true, status: true } },
    },
  });
  if (!notification || notification.recipient.status !== "ACTIVE") {
    return { skipped: "recipient_inactive" };
  }

  const results: Record<string, unknown> = {};

  if (payload.deliverEmail) {
    if (!isMailConfigured()) {
      await db.notificationDelivery.create({
        data: {
          notificationId: notification.id,
          channel: "EMAIL",
          status: "SKIPPED",
          errorSummary: "SMTP is not configured.",
        },
      });
      results.email = "skipped_unconfigured";
    } else {
      const outcome = await sendPortalNotificationEmail({
        to: notification.recipient.email,
        title: notification.title,
        message: notification.message,
        actionUrl: notification.actionUrl ?? undefined,
      });
      await db.notificationDelivery.create({
        data: {
          notificationId: notification.id,
          channel: "EMAIL",
          status: outcome.delivered ? "SENT" : "FAILED",
          deliveredAt: outcome.delivered ? new Date() : null,
          providerReference: outcome.providerReference ?? null,
          errorSummary: outcome.errorSummary ?? null,
        },
      });
      results.email = outcome.delivered ? "sent" : "failed";
    }
  }

  if (payload.deliverPush) {
    if (!isWebPushConfigured()) {
      await db.notificationDelivery.create({
        data: {
          notificationId: notification.id,
          channel: "WEB_PUSH",
          status: "SKIPPED",
          errorSummary: "VAPID credentials are not configured.",
        },
      });
      results.push = "skipped_unconfigured";
    } else {
      const env = getServerEnv();
      setVapidDetails(
        env.VAPID_SUBJECT || env.EMAIL_FROM || "mailto:support@arclivolabs.com",
        env.VAPID_PUBLIC_KEY!,
        env.VAPID_PRIVATE_KEY!,
      );
      const subscriptions = await db.pushSubscription.findMany({
        where: { userId: notification.recipientUserId, isActive: true },
        select: { id: true, endpoint: true, encryptionKeys: true },
      });

      if (!subscriptions.length) {
        await db.notificationDelivery.create({
          data: {
            notificationId: notification.id,
            channel: "WEB_PUSH",
            status: "SKIPPED",
            errorSummary: "No active browser push subscriptions for user.",
          },
        });
        results.push = "no_subscriptions";
      } else {
        let sentCount = 0;
        let failedCount = 0;
        const safeBody =
          payload.lockScreenSafeSummary ??
          "You have a new update in ArclivoLabs Sales.";

        for (const sub of subscriptions) {
          try {
            const rawKeys = sub.encryptionKeys as Record<string, unknown>;
            const p256dh =
              typeof rawKeys.encryptedP256dh === "string"
                ? decryptSensitiveText(rawKeys.encryptedP256dh)
                : typeof rawKeys.p256dh === "string"
                  ? rawKeys.p256dh
                  : "";
            const auth =
              typeof rawKeys.encryptedAuth === "string"
                ? decryptSensitiveText(rawKeys.encryptedAuth)
                : typeof rawKeys.auth === "string"
                  ? rawKeys.auth
                  : "";
            if (!p256dh || !auth) continue;

            const pushRes = await sendNotification(
              {
                endpoint: sub.endpoint,
                keys: { p256dh, auth },
              },
              JSON.stringify({
                title: notification.title,
                body: safeBody,
                url: notification.actionUrl || "/",
                tag: notification.notificationType,
              }),
            );
            sentCount += 1;
            await db.pushSubscription.update({
              where: { id: sub.id },
              data: { lastUsedAt: new Date() },
            });
            await db.notificationDelivery.create({
              data: {
                notificationId: notification.id,
                channel: "WEB_PUSH",
                status: "SENT",
                deliveredAt: new Date(),
                providerReference: `http:${pushRes.statusCode}`,
              },
            });
          } catch (error) {
            failedCount += 1;
            const statusCode =
              error && typeof error === "object" && "statusCode" in error
                ? Number((error as { statusCode?: unknown }).statusCode)
                : undefined;
            if (statusCode === 404 || statusCode === 410) {
              await db.pushSubscription.update({
                where: { id: sub.id },
                data: { isActive: false },
              });
            }
            const errMsg =
              error instanceof Error
                ? error.message.slice(0, 300)
                : "Push error";
            await db.notificationDelivery.create({
              data: {
                notificationId: notification.id,
                channel: "WEB_PUSH",
                status: "FAILED",
                errorSummary: errMsg,
              },
            });
            logEvent("warn", "push.delivery_failed", {
              subscriptionId: sub.id,
              statusCode,
            });
          }
        }
        results.push = { sentCount, failedCount };
      }
    }
  }

  return results;
}

export async function savePushSubscription(input: {
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  deviceLabel?: string;
}) {
  const encryptionKeys: Prisma.InputJsonObject = isEncryptionConfigured()
    ? {
        encryptedP256dh: encryptSensitiveText(input.p256dh),
        encryptedAuth: encryptSensitiveText(input.auth),
      }
    : {
        p256dh: input.p256dh,
        auth: input.auth,
      };

  return db.pushSubscription.upsert({
    where: { endpoint: input.endpoint },
    create: {
      userId: input.userId,
      endpoint: input.endpoint,
      encryptionKeys,
      deviceLabel: input.deviceLabel?.slice(0, 120) || null,
      isActive: true,
    },
    update: {
      userId: input.userId,
      encryptionKeys,
      deviceLabel: input.deviceLabel?.slice(0, 120) || null,
      isActive: true,
    },
    select: { id: true },
  });
}

export async function deactivatePushSubscription(
  userId: string,
  endpoint: string,
) {
  await db.pushSubscription.updateMany({
    where: { userId, endpoint },
    data: { isActive: false },
  });
}

export async function getUserNotifications(userId: string, limit = 30) {
  const [items, unreadCount] = await Promise.all([
    db.notification.findMany({
      where: { recipientUserId: userId },
      select: {
        id: true,
        notificationType: true,
        title: true,
        message: true,
        entityType: true,
        entityId: true,
        actionUrl: true,
        priority: true,
        readAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
    db.notification.count({
      where: { recipientUserId: userId, readAt: null },
    }),
  ]);
  return { items, unreadCount };
}

export async function markNotificationRead(
  userId: string,
  notificationId: string,
) {
  await db.notification.updateMany({
    where: { id: notificationId, recipientUserId: userId, readAt: null },
    data: { readAt: new Date() },
  });
}

export async function markAllNotificationsRead(userId: string) {
  await db.notification.updateMany({
    where: { recipientUserId: userId, readAt: null },
    data: { readAt: new Date() },
  });
}
