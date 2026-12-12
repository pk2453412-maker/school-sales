"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  LeadPriority,
  SupportCategory,
  SupportTicketStatus,
} from "@prisma/client";
import { requireAdmin, requireUser } from "@/lib/permissions";
import {
  createSupportTicket,
  replyToSupportTicket,
} from "@/features/support/support.service";
import { db } from "@/lib/db";

const createTicketSchema = z.object({
  subject: z.string().trim().min(4).max(160),
  category: z.nativeEnum(SupportCategory),
  priority: z.nativeEnum(LeadPriority).default("MEDIUM"),
  message: z.string().trim().min(5).max(5000),
});

export async function createSupportTicketAction(
  _prev: unknown,
  formData: FormData,
) {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return { error: "Partner profile not found." };

  const parsed = createTicketSchema.safeParse({
    subject: formData.get("subject"),
    category: formData.get("category"),
    priority: formData.get("priority") || "MEDIUM",
    message: formData.get("message"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check ticket fields." };
  }

  const uploaded = formData.get("attachment");
  let attachment:
    { bytes: Uint8Array; originalName: string; mimeType: string } | undefined;
  if (uploaded instanceof File && uploaded.size > 0) {
    attachment = {
      bytes: new Uint8Array(await uploaded.arrayBuffer()),
      originalName: uploaded.name,
      mimeType: uploaded.type,
    };
  }

  const res = await createSupportTicket(
    parsed.data,
    user.salesPartner.id,
    user.id,
    user.fullName,
    attachment,
  );
  if (res.kind === "invalid_attachment") {
    return {
      error: "Attachment must be a valid PDF, JPG, PNG, or WEBP under 5 MB.",
    };
  }

  revalidatePath("/partner/profile/support");
  revalidatePath("/admin/support");
  revalidatePath("/admin/dashboard");
  return { success: `Support ticket ${res.ticket.ticketCode} submitted.` };
}

export async function replyPartnerSupportTicketAction(
  _prev: unknown,
  formData: FormData,
) {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return { error: "Partner profile not found." };

  const ticketId = String(formData.get("ticketId") ?? "");
  const message = String(formData.get("message") ?? "").trim();
  if (!ticketId || message.length < 2) {
    return { error: "Enter a reply message." };
  }

  const uploaded = formData.get("attachment");
  let attachment:
    { bytes: Uint8Array; originalName: string; mimeType: string } | undefined;
  if (uploaded instanceof File && uploaded.size > 0) {
    attachment = {
      bytes: new Uint8Array(await uploaded.arrayBuffer()),
      originalName: uploaded.name,
      mimeType: uploaded.type,
    };
  }

  const res = await replyToSupportTicket(
    { ticketId, message },
    { id: user.id, role: "SALES_PARTNER", partnerId: user.salesPartner.id },
    attachment,
  );
  if (res.kind === "invalid_attachment") {
    return {
      error: "Attachment must be a valid PDF, JPG, PNG, or WEBP under 5 MB.",
    };
  }
  if (res.kind === "ticket_closed") {
    return { error: "Closed tickets cannot receive new partner replies." };
  }
  if (res.kind !== "success") {
    return { error: "Support ticket not found." };
  }

  revalidatePath("/partner/profile/support");
  revalidatePath("/admin/support");
  return { success: "Reply sent." };
}

export async function replyAdminSupportTicketAction(
  _prev: unknown,
  formData: FormData,
) {
  const admin = await requireAdmin();
  const ticketId = String(formData.get("ticketId") ?? "");
  const message = String(formData.get("message") ?? "").trim();
  const nextStatusRaw = String(formData.get("status") ?? "WAITING_FOR_PARTNER");
  const nextStatus = [
    "OPEN",
    "IN_PROGRESS",
    "WAITING_FOR_PARTNER",
    "RESOLVED",
    "CLOSED",
  ].includes(nextStatusRaw)
    ? (nextStatusRaw as SupportTicketStatus)
    : "WAITING_FOR_PARTNER";

  if (!ticketId || message.length < 2) {
    return { error: "Enter a reply message." };
  }

  const res = await replyToSupportTicket(
    { ticketId, message, nextStatus },
    { id: admin.id, role: "ADMIN" },
  );
  if (res.kind !== "success") return { error: "Support ticket not found." };

  revalidatePath("/admin/support");
  revalidatePath("/admin/dashboard");
  revalidatePath("/partner/profile/support");
  return { success: "Reply sent and ticket status updated." };
}

export async function updateSupportTicketStatusAction(formData: FormData) {
  const admin = await requireAdmin();
  const ticketId = String(formData.get("ticketId") ?? "");
  const status = String(formData.get("status") ?? "");
  if (
    !ticketId ||
    ![
      "OPEN",
      "IN_PROGRESS",
      "WAITING_FOR_PARTNER",
      "RESOLVED",
      "CLOSED",
    ].includes(status)
  ) {
    return;
  }
  const now = new Date();
  await db.supportTicket.update({
    where: { id: ticketId },
    data: {
      status: status as SupportTicketStatus,
      assignedAdminId: admin.id,
      resolvedAt: status === "RESOLVED" || status === "CLOSED" ? now : null,
      updatedAt: now,
    },
  });
  revalidatePath("/admin/support");
  revalidatePath("/admin/dashboard");
  revalidatePath("/partner/profile/support");
}
