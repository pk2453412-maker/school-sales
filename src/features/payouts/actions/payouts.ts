"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireUser } from "@/lib/permissions";
import {
  payoutAccountSchema,
  payoutRequestInputSchema,
  recordPayoutTransferSchema,
} from "@/features/commissions/commission.validation";
import {
  createPartnerPayoutRequest,
  recordPayoutTransfer,
  revealPayoutAccountForAdmin,
  reviewPartnerPayoutAccount,
  reviewPayoutRequest,
  savePartnerPayoutAccount,
} from "@/features/payouts/payout.service";
import {
  dispatchNotification,
  notifyActiveAdmins,
} from "@/features/notifications/notification.service";
import {
  isMailConfigured,
  sendPortalNotificationEmail,
} from "@/features/auth/mail";

export async function savePartnerPayoutAccountAction(
  _prev: unknown,
  formData: FormData,
) {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return { error: "Sales partner profile not found." };

  const parsed = payoutAccountSchema.safeParse({
    accountHolderName: formData.get("accountHolderName"),
    bankName: formData.get("bankName"),
    accountNumber: formData.get("accountNumber"),
    ifscCode: formData.get("ifscCode"),
    upiId: formData.get("upiId"),
    currentPassword: formData.get("currentPassword"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check bank details." };
  }

  const res = await savePartnerPayoutAccount(
    parsed.data,
    user.salesPartner.id,
    user.id,
  );
  if (res.kind === "encryption_not_configured") {
    return {
      error:
        "Server encryption key (ENCRYPTION_KEY) is not configured yet. Contact your administrator.",
    };
  }
  if (res.kind === "invalid_password") {
    return { error: "Current password is incorrect." };
  }
  if (res.kind !== "success") {
    return { error: "Unable to save payout account." };
  }

  await dispatchNotification({
    recipientUserId: user.id,
    notificationType: "ACCOUNT_SECURITY_NOTICE",
    title: "Payout account updated",
    message:
      "New bank/UPI payout details were saved and submitted for administrator verification.",
    entityType: "PartnerPayoutAccount",
    entityId: res.accountId,
    actionUrl: "/partner/profile",
    priority: "HIGH",
    dedupeKey: `payout-account-saved:${res.accountId}`,
    lockScreenSafeSummary: "Your payout account details were updated.",
  });

  await notifyActiveAdmins({
    notificationType: "ADMIN_PAYOUT_ACCOUNT_REVIEW",
    title: "Payout account verification needed",
    message: `${user.fullName} submitted bank/UPI payout details for verification.`,
    entityType: "PartnerPayoutAccount",
    entityId: res.accountId,
    actionUrl: "/admin/payments?tab=payouts",
    priority: "NORMAL",
    dedupeKey: `admin-payout-acc:${res.accountId}`,
  });

  if (isMailConfigured()) {
    await sendPortalNotificationEmail({
      to: res.email,
      title: "Payout account updated",
      message:
        "Your ArclivoLabs Sales payout bank account was updated. If you did not make this change, contact support immediately.",
      actionUrl: "/partner/profile",
    });
  }

  revalidatePath("/partner/profile");
  revalidatePath("/partner/earnings/payouts");
  revalidatePath("/admin/payments");
  return {
    success:
      "Payout account saved securely and submitted for administrator verification.",
  };
}

export async function reviewPayoutAccountAction(
  _prev: unknown,
  formData: FormData,
) {
  const admin = await requireAdmin();
  const accountId = String(formData.get("accountId") ?? "");
  const decision = String(formData.get("decision") ?? "") as
    "VERIFY" | "REJECT";
  const reason = String(formData.get("reason") ?? "").trim();
  if (!accountId || (decision !== "VERIFY" && decision !== "REJECT")) {
    return { error: "Invalid verification request." };
  }
  if (decision === "REJECT" && reason.length < 3) {
    return { error: "Provide a reason when rejecting bank details." };
  }

  const res = await reviewPartnerPayoutAccount(
    accountId,
    decision,
    reason || "Verified by administrator",
    admin.id,
  );
  if (res.kind === "not_found") return { error: "Payout account not found." };

  await dispatchNotification({
    recipientUserId: res.partnerUserId,
    notificationType: "PAYOUT_STATUS_CHANGED",
    title:
      decision === "VERIFY"
        ? "Payout account verified"
        : "Payout account rejected",
    message:
      decision === "VERIFY"
        ? `Your payout account (${res.bankName}) has been verified and is ready for payout requests.`
        : `Your payout account (${res.bankName}) was rejected: ${reason}.`,
    entityType: "PartnerPayoutAccount",
    entityId: accountId,
    actionUrl: "/partner/profile",
    priority: "HIGH",
    dedupeKey: `payout-acc-reviewed:${accountId}:${res.status}`,
  });

  revalidatePath("/admin/payments");
  revalidatePath("/partner/profile");
  revalidatePath("/partner/earnings/payouts");
  return {
    success:
      decision === "VERIFY"
        ? "Payout account verified."
        : "Payout account rejected.",
  };
}

export async function revealPayoutAccountAction(accountId: string) {
  const admin = await requireAdmin();
  return revealPayoutAccountForAdmin(accountId, admin.id);
}

export async function createPartnerPayoutRequestAction(
  _prev: unknown,
  formData: FormData,
) {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return { error: "Partner profile not found." };

  const parsed = payoutRequestInputSchema.safeParse({
    payoutAccountId: formData.get("payoutAccountId"),
    requestedAmount: formData.get("requestedAmount"),
    idempotencyKey: formData.get("idempotencyKey"),
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check payout request.",
    };
  }

  const res = await createPartnerPayoutRequest(
    parsed.data,
    user.salesPartner.id,
    user.id,
  );
  if (res.kind === "duplicate_submission") {
    return {
      success: `Payout request ${res.payoutCode} was already submitted.`,
    };
  }
  if (res.kind === "account_not_found") {
    return { error: "Select a valid payout account." };
  }
  if (res.kind === "account_not_verified") {
    return {
      error:
        "Selected payout account must be verified by an administrator first.",
    };
  }
  if (res.kind === "account_rejected") {
    return {
      error: "Selected payout account was rejected. Add a valid account.",
    };
  }
  if (res.kind === "below_minimum") {
    return { error: `Minimum payout request amount is ₹${res.minimumAmount}.` };
  }
  if (res.kind === "insufficient_balance") {
    return {
      error: `Requested amount exceeds your available balance (₹${res.availableBalance}).`,
    };
  }
  if (res.kind !== "success") {
    return { error: "Unable to create payout request." };
  }

  await notifyActiveAdmins({
    notificationType: "ADMIN_NEW_PAYOUT_REQUEST",
    title: "New payout request",
    message: `${user.fullName} requested a payout of ₹${res.amount} (${res.payoutCode}).`,
    entityType: "PayoutRequest",
    entityId: res.payoutId,
    actionUrl: "/admin/payments?tab=payouts",
    priority: "HIGH",
    dedupeKey: `new-payout-req:${res.payoutId}`,
  });

  revalidatePath("/partner/earnings");
  revalidatePath("/partner/earnings/payouts");
  revalidatePath("/admin/payments");
  revalidatePath("/admin/dashboard");
  return {
    success: `Payout request ${res.payoutCode} for ₹${res.amount} submitted.`,
  };
}

export async function reviewPayoutRequestAction(
  _prev: unknown,
  formData: FormData,
) {
  const admin = await requireAdmin();
  const payoutRequestId = String(formData.get("payoutRequestId") ?? "");
  const nextStatus = String(formData.get("nextStatus") ?? "") as
    | "UNDER_REVIEW"
    | "APPROVED"
    | "PROCESSING"
    | "REJECTED"
    | "CANCELLED"
    | "FAILED";
  const reason = String(formData.get("reason") ?? "").trim();

  if (
    ["REJECTED", "CANCELLED", "FAILED"].includes(nextStatus) &&
    reason.length < 3
  ) {
    return { error: "Provide a reason for rejecting or cancelling a payout." };
  }

  const res = await reviewPayoutRequest(
    payoutRequestId,
    nextStatus,
    reason || "Updated by administrator",
    admin.id,
  );
  if (res.kind === "not_found") return { error: "Payout request not found." };
  if (res.kind === "invalid_status" || res.kind === "conflict") {
    return { error: "Payout status transition is invalid or conflicted." };
  }

  await dispatchNotification({
    recipientUserId: res.partnerUserId,
    notificationType: "PAYOUT_STATUS_CHANGED",
    title: `Payout ${res.payoutCode} updated`,
    message: `Your payout request ${res.payoutCode} (${res.amount} ${res.currency}) is now ${nextStatus.replaceAll("_", " ").toLowerCase()}.`,
    entityType: "PayoutRequest",
    entityId: payoutRequestId,
    actionUrl: "/partner/earnings/payouts",
    priority: "HIGH",
    dedupeKey: `payout-status:${payoutRequestId}:${nextStatus}`,
    lockScreenSafeSummary: "Your payout request status has changed.",
  });

  revalidatePath("/admin/payments");
  revalidatePath("/admin/dashboard");
  revalidatePath("/partner/earnings");
  revalidatePath("/partner/earnings/payouts");
  return { success: `Payout ${res.payoutCode} marked ${nextStatus}.` };
}

export async function recordPayoutTransferAction(
  _prev: unknown,
  formData: FormData,
) {
  const admin = await requireAdmin();
  const parsed = recordPayoutTransferSchema.safeParse({
    payoutRequestId: formData.get("payoutRequestId"),
    paymentMethod: formData.get("paymentMethod"),
    transactionReference: formData.get("transactionReference"),
    paidAt: formData.get("paidAt"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check transfer details.",
    };
  }

  const paidAt = new Date(`${parsed.data.paidAt}T00:00:00.000Z`);
  if (Number.isNaN(paidAt.getTime())) {
    return { error: "Enter a valid payment date." };
  }

  const res = await recordPayoutTransfer(
    {
      payoutRequestId: parsed.data.payoutRequestId,
      paymentMethod: parsed.data.paymentMethod,
      transactionReference: parsed.data.transactionReference,
      paidAt,
      notes: parsed.data.notes,
    },
    admin.id,
  );
  if (res.kind === "not_found") return { error: "Payout request not found." };
  if (res.kind === "invalid_date") {
    return { error: "Payment date cannot be in the future." };
  }
  if (res.kind === "unsupported_method") {
    return {
      error: "Selected payment method is not allowed by payout policy.",
    };
  }
  if (res.kind === "invalid_status" || res.kind === "conflict") {
    return {
      error:
        "Payout must be APPROVED or PROCESSING and cannot already have a recorded transfer.",
    };
  }

  await dispatchNotification({
    recipientUserId: res.partnerUserId,
    notificationType: "PAYOUT_STATUS_CHANGED",
    title: `Payout ${res.payoutCode} paid`,
    message: `Transfer of ${res.amount} ${res.currency} for ${res.payoutCode} was recorded (Ref: ${res.transactionReference}).`,
    entityType: "PayoutRequest",
    entityId: parsed.data.payoutRequestId,
    actionUrl: "/partner/earnings/history",
    priority: "HIGH",
    dedupeKey: `payout-paid:${parsed.data.payoutRequestId}`,
    lockScreenSafeSummary: "A payout transfer was recorded in your portal.",
  });

  revalidatePath("/admin/payments");
  revalidatePath("/admin/dashboard");
  revalidatePath("/partner/earnings");
  revalidatePath("/partner/earnings/payouts");
  revalidatePath("/partner/earnings/history");
  revalidatePath("/partner/earnings/commissions");
  revalidatePath("/partner/dashboard");
  return {
    success: `Recorded transfer for ${res.payoutCode} (Ref: ${res.transactionReference}).`,
  };
}
