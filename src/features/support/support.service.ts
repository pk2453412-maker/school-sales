import {
  LeadPriority,
  SupportCategory,
  SupportTicketStatus,
} from "@prisma/client";
import { db } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import {
  deletePrivateFile,
  inspectUploadedFile,
  readPrivateFile,
  sanitizeOriginalFileName,
  savePrivateFile,
} from "@/lib/storage";
import {
  dispatchNotification,
  notifyActiveAdmins,
} from "@/features/notifications/notification.service";

export async function createSupportTicket(
  input: {
    subject: string;
    category: SupportCategory;
    priority: LeadPriority;
    message: string;
  },
  partnerId: string,
  userId: string,
  partnerName: string,
  attachment?: { bytes: Uint8Array; originalName: string; mimeType: string },
) {
  let savedFile:
    | {
        storageKey: string;
        originalFileName: string;
        mimeType: string;
        fileSize: number;
      }
    | undefined;

  if (attachment) {
    const maxBytes = getServerEnv().SUPPORT_ATTACHMENT_MAX_BYTES;
    const inspected = inspectUploadedFile({
      bytes: attachment.bytes,
      declaredMimeType: attachment.mimeType,
      maxBytes,
      allowedTypes: [
        "application/pdf",
        "image/jpeg",
        "image/png",
        "image/webp",
      ],
    });
    if (!inspected) return { kind: "invalid_attachment" as const };
    const saved = await savePrivateFile({
      bucket: "support-attachments",
      bytes: attachment.bytes,
      extension: inspected.extension,
    });
    savedFile = {
      storageKey: saved.storageKey,
      originalFileName: sanitizeOriginalFileName(
        attachment.originalName,
        "attachment",
      ),
      mimeType: inspected.mimeType,
      fileSize: attachment.bytes.byteLength,
    };
  }

  try {
    const ticket = await db.$transaction(async (tx) => {
      const seqRows = await tx.$queryRaw<{ value: bigint }[]>`
        SELECT nextval('support_ticket_code_seq') AS value
      `;
      const seqVal = seqRows[0]?.value;
      if (seqVal === undefined) {
        throw new Error("Support ticket sequence returned no value.");
      }
      const now = new Date();
      const ticketCode = `SUP-${now.getUTCFullYear()}-${seqVal
        .toString()
        .padStart(6, "0")}`;

      const created = await tx.supportTicket.create({
        data: {
          ticketCode,
          partnerId,
          subject: input.subject.trim(),
          category: input.category,
          priority: input.priority,
          status: "OPEN",
          messages: {
            create: {
              senderId: userId,
              message: input.message.trim(),
              attachmentStorageKey: savedFile?.storageKey ?? null,
              attachmentFileName: savedFile?.originalFileName ?? null,
              attachmentMimeType: savedFile?.mimeType ?? null,
              attachmentSize: savedFile?.fileSize ?? null,
              createdAt: now,
            },
          },
          createdAt: now,
        },
        select: { id: true, ticketCode: true },
      });

      await tx.activityLog.create({
        data: {
          userId,
          action: "SUPPORT_TICKET_CREATED",
          entityType: "SupportTicket",
          entityId: created.id,
          metadata: {
            ticketCode,
            category: input.category,
            priority: input.priority,
          },
          createdAt: now,
        },
      });

      await notifyActiveAdmins(
        {
          notificationType: "ADMIN_NEW_SUPPORT_TICKET",
          title: `New support ticket ${ticketCode}`,
          message: `${partnerName}: ${input.subject.trim()} (${input.category.replaceAll("_", " ")})`,
          entityType: "SupportTicket",
          entityId: created.id,
          actionUrl: `/admin/support?ticket=${created.id}`,
          priority: input.priority === "HIGH" ? "HIGH" : "NORMAL",
          dedupeKey: `new-support:${created.id}`,
        },
        tx,
      );

      return created;
    });

    return { kind: "success" as const, ticket };
  } catch (error) {
    if (savedFile) {
      await deletePrivateFile(
        "support-attachments",
        savedFile.storageKey,
      ).catch(() => undefined);
    }
    throw error;
  }
}

export async function replyToSupportTicket(
  input: {
    ticketId: string;
    message: string;
    nextStatus?: SupportTicketStatus;
  },
  actor: { id: string; role: "ADMIN" | "SALES_PARTNER"; partnerId?: string },
  attachment?: { bytes: Uint8Array; originalName: string; mimeType: string },
) {
  let savedFile:
    | {
        storageKey: string;
        originalFileName: string;
        mimeType: string;
        fileSize: number;
      }
    | undefined;

  if (attachment) {
    const maxBytes = getServerEnv().SUPPORT_ATTACHMENT_MAX_BYTES;
    const inspected = inspectUploadedFile({
      bytes: attachment.bytes,
      declaredMimeType: attachment.mimeType,
      maxBytes,
      allowedTypes: [
        "application/pdf",
        "image/jpeg",
        "image/png",
        "image/webp",
      ],
    });
    if (!inspected) return { kind: "invalid_attachment" as const };
    const saved = await savePrivateFile({
      bucket: "support-attachments",
      bytes: attachment.bytes,
      extension: inspected.extension,
    });
    savedFile = {
      storageKey: saved.storageKey,
      originalFileName: sanitizeOriginalFileName(
        attachment.originalName,
        "attachment",
      ),
      mimeType: inspected.mimeType,
      fileSize: attachment.bytes.byteLength,
    };
  }

  try {
    const outcome = await db.$transaction(async (tx) => {
      const ticket = await tx.supportTicket.findFirst({
        where:
          actor.role === "ADMIN"
            ? { id: input.ticketId }
            : { id: input.ticketId, partnerId: actor.partnerId ?? "__none__" },
        select: {
          id: true,
          ticketCode: true,
          subject: true,
          status: true,
          partner: { select: { userId: true } },
        },
      });
      if (!ticket) return { kind: "not_found" as const };
      if (ticket.status === "CLOSED" && actor.role === "SALES_PARTNER") {
        return { kind: "ticket_closed" as const };
      }

      const now = new Date();
      const targetStatus: SupportTicketStatus =
        actor.role === "ADMIN"
          ? (input.nextStatus ?? "WAITING_FOR_PARTNER")
          : ticket.status === "WAITING_FOR_PARTNER" ||
              ticket.status === "RESOLVED"
            ? "OPEN"
            : ticket.status;

      const msg = await tx.supportMessage.create({
        data: {
          ticketId: ticket.id,
          senderId: actor.id,
          message: input.message.trim(),
          attachmentStorageKey: savedFile?.storageKey ?? null,
          attachmentFileName: savedFile?.originalFileName ?? null,
          attachmentMimeType: savedFile?.mimeType ?? null,
          attachmentSize: savedFile?.fileSize ?? null,
          createdAt: now,
        },
        select: { id: true },
      });

      await tx.supportTicket.update({
        where: { id: ticket.id },
        data: {
          status: targetStatus,
          ...(actor.role === "ADMIN" ? { assignedAdminId: actor.id } : {}),
          resolvedAt:
            targetStatus === "RESOLVED" || targetStatus === "CLOSED"
              ? now
              : null,
          updatedAt: now,
        },
      });

      await tx.activityLog.create({
        data: {
          userId: actor.id,
          action: "SUPPORT_TICKET_REPLIED",
          entityType: "SupportTicket",
          entityId: ticket.id,
          metadata: {
            ticketCode: ticket.ticketCode,
            status: targetStatus,
          },
          createdAt: now,
        },
      });

      if (actor.role === "ADMIN") {
        await dispatchNotification(
          {
            recipientUserId: ticket.partner.userId,
            notificationType: "SUPPORT_TICKET_REPLY",
            title: `Support reply on ${ticket.ticketCode}`,
            message: `Administrator replied to "${ticket.subject}". Status: ${targetStatus.replaceAll("_", " ")}.`,
            entityType: "SupportTicket",
            entityId: ticket.id,
            actionUrl: `/partner/profile/support?ticket=${ticket.id}`,
            priority: "HIGH",
            dedupeKey: `support-reply:${msg.id}`,
            lockScreenSafeSummary: "You have a reply on your support ticket.",
          },
          tx,
        );
      } else {
        await notifyActiveAdmins(
          {
            notificationType: "ADMIN_NEW_SUPPORT_TICKET",
            title: `Partner reply on ${ticket.ticketCode}`,
            message: `Partner replied to "${ticket.subject}".`,
            entityType: "SupportTicket",
            entityId: ticket.id,
            actionUrl: `/admin/support?ticket=${ticket.id}`,
            priority: "NORMAL",
            dedupeKey: `support-reply-admin:${msg.id}`,
          },
          tx,
        );
      }

      return { kind: "success" as const };
    });

    if (outcome.kind !== "success" && savedFile) {
      await deletePrivateFile(
        "support-attachments",
        savedFile.storageKey,
      ).catch(() => undefined);
    }
    return outcome;
  } catch (error) {
    if (savedFile) {
      await deletePrivateFile(
        "support-attachments",
        savedFile.storageKey,
      ).catch(() => undefined);
    }
    throw error;
  }
}

export async function getAuthorizedSupportAttachment(
  messageId: string,
  actor: { id: string; role: "ADMIN" | "SALES_PARTNER"; partnerId?: string },
) {
  const message = await db.supportMessage.findFirst({
    where: {
      id: messageId,
      attachmentStorageKey: { not: null },
      ...(actor.role === "ADMIN"
        ? {}
        : { ticket: { partnerId: actor.partnerId ?? "__none__" } }),
    },
    select: {
      attachmentStorageKey: true,
      attachmentFileName: true,
      attachmentMimeType: true,
    },
  });
  if (!message?.attachmentStorageKey) return null;

  const bytes = await readPrivateFile(
    "support-attachments",
    message.attachmentStorageKey,
  );
  return {
    bytes,
    fileName: message.attachmentFileName || "support-attachment",
    mimeType: message.attachmentMimeType || "application/octet-stream",
  };
}
