"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/permissions";
import {
  createCommissionRule,
  createManualCommissionAdjustment,
  initializeSuggestedCommissionRules,
  reconcileCommissions,
  reviewCommissionTransaction,
  saveCommissionPolicy,
  toggleCommissionRuleActive,
} from "@/features/commissions/commission.service";
import {
  commissionAdjustmentInputSchema,
  commissionRuleInputSchema,
} from "@/features/commissions/commission.validation";
import { dispatchNotification } from "@/features/notifications/notification.service";

export async function saveCommissionPolicyAction(
  _prev: unknown,
  formData: FormData,
) {
  const admin = await requireAdmin();
  const methods = formData.getAll("supportedPayoutMethods").map(String);
  const result = await saveCommissionPolicy(
    {
      renewalCommissionEnabled:
        formData.get("renewalCommissionEnabled") === "on",
      excludeTaxesFromCommission:
        formData.get("excludeTaxesFromCommission") === "on",
      autoApproveCommissions: formData.get("autoApproveCommissions") === "on",
      minimumPayoutAmount: String(
        formData.get("minimumPayoutAmount") ?? "1000.00",
      ),
      payoutScheduleNote: String(
        formData.get("payoutScheduleNote") ??
          "Payout requests are reviewed and processed manually by administration after bank account verification.",
      ),
      supportedPayoutMethods: methods.length
        ? methods
        : ["BANK_TRANSFER", "UPI", "NEFT", "IMPS"],
      requireVerifiedPayoutAccount:
        formData.get("requireVerifiedPayoutAccount") === "on",
    },
    admin.id,
  );
  if (result.kind !== "success") return { error: result.error };
  revalidatePath("/admin/payments");
  revalidatePath("/admin/settings");
  revalidatePath("/partner/earnings/payouts");
  return { success: "Commission and payout policy updated." };
}

export async function initializeDefaultCommissionRulesAction() {
  const admin = await requireAdmin();
  const res = await initializeSuggestedCommissionRules(admin.id);
  revalidatePath("/admin/payments");
  revalidatePath("/admin/settings");
  if (res.kind === "already_exists") {
    return { error: "Commission rules already exist." };
  }
  return { success: `Initialized ${res.created} suggested commission rules.` };
}

export async function createCommissionRuleAction(
  _prev: unknown,
  formData: FormData,
) {
  const admin = await requireAdmin();
  const parsed = commissionRuleInputSchema.safeParse({
    name: formData.get("name"),
    leadSource: formData.get("leadSource") || null,
    partnerId: formData.get("partnerId") || null,
    pricingPlanId: formData.get("pricingPlanId") || null,
    rate: formData.get("rate"),
    priority: formData.get("priority") || 100,
    applicablePaymentType: formData.get("applicablePaymentType") || "INITIAL",
    effectiveFrom: formData.get("effectiveFrom"),
    effectiveUntil: formData.get("effectiveUntil") || null,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check rule details." };
  }

  const effectiveFrom = new Date(`${parsed.data.effectiveFrom}T00:00:00.000Z`);
  const effectiveUntil = parsed.data.effectiveUntil
    ? new Date(`${parsed.data.effectiveUntil}T23:59:59.999Z`)
    : null;
  if (
    Number.isNaN(effectiveFrom.getTime()) ||
    (effectiveUntil && Number.isNaN(effectiveUntil.getTime()))
  ) {
    return { error: "Enter valid effective dates." };
  }

  const res = await createCommissionRule(
    {
      name: parsed.data.name,
      leadSource: parsed.data.leadSource ?? null,
      partnerId: parsed.data.partnerId ?? null,
      pricingPlanId: parsed.data.pricingPlanId ?? null,
      rate: parsed.data.rate,
      priority: parsed.data.priority,
      applicablePaymentType: parsed.data.applicablePaymentType,
      effectiveFrom,
      effectiveUntil,
    },
    admin.id,
  );
  if (res.kind === "invalid_dates") {
    return { error: "Effective end date must be after the start date." };
  }
  if (res.kind === "overlapping_rule") {
    return {
      error: `Overlaps with existing active rule "${res.conflictingRuleName}" for the same scope.`,
    };
  }
  revalidatePath("/admin/payments");
  revalidatePath("/admin/settings");
  return { success: "Commission rule created." };
}

export async function toggleCommissionRuleAction(
  formData: FormData,
): Promise<void> {
  const admin = await requireAdmin();
  const ruleId = String(formData.get("ruleId") ?? "");
  const isActive = formData.get("isActive") === "true";
  await toggleCommissionRuleActive(ruleId, isActive, admin.id);
  revalidatePath("/admin/payments");
  revalidatePath("/admin/settings");
}

export async function reviewCommissionAction(
  _prev: unknown,
  formData: FormData,
) {
  const admin = await requireAdmin();
  const commissionId = String(formData.get("commissionId") ?? "");
  const decision = String(formData.get("decision") ?? "") as
    "APPROVE" | "REJECT";
  const reason = String(formData.get("reason") ?? "").trim();
  if (!commissionId || (decision !== "APPROVE" && decision !== "REJECT")) {
    return { error: "Invalid commission decision." };
  }
  if (decision === "REJECT" && reason.length < 3) {
    return { error: "Provide a brief reason for rejection." };
  }

  const res = await reviewCommissionTransaction(
    commissionId,
    decision,
    reason || "Verified by administrator",
    admin.id,
  );
  if (res.kind === "not_found")
    return { error: "Commission record not found." };
  if (res.kind === "invalid_status") {
    return { error: "Commission is no longer pending approval." };
  }

  await dispatchNotification({
    recipientUserId: res.partnerUserId,
    notificationType: "COMMISSION_APPROVED",
    title:
      decision === "APPROVE" ? "Commission approved" : "Commission rejected",
    message:
      decision === "APPROVE"
        ? `Commission ${res.commissionCode} (${res.amount} ${res.currency}) for ${res.schoolName} was approved.`
        : `Commission ${res.commissionCode} for ${res.schoolName} was rejected: ${reason}.`,
    entityType: "CommissionTransaction",
    entityId: commissionId,
    actionUrl: "/partner/earnings/commissions",
    priority: "HIGH",
    dedupeKey: `commission-reviewed:${commissionId}:${decision}`,
    lockScreenSafeSummary: "Your commission status was updated.",
  });

  revalidatePath("/admin/payments");
  revalidatePath("/admin/dashboard");
  revalidatePath("/partner/earnings");
  revalidatePath("/partner/earnings/commissions");
  revalidatePath("/partner/dashboard");
  return {
    success:
      decision === "APPROVE"
        ? `Approved ${res.commissionCode}.`
        : `Rejected ${res.commissionCode}.`,
  };
}

export async function createCommissionAdjustmentAction(
  _prev: unknown,
  formData: FormData,
) {
  const admin = await requireAdmin();
  const parsed = commissionAdjustmentInputSchema.safeParse({
    commissionTransactionId: formData.get("commissionTransactionId"),
    adjustmentAmount: formData.get("adjustmentAmount"),
    adjustmentType: formData.get("adjustmentType"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check adjustment fields.",
    };
  }
  const res = await createManualCommissionAdjustment(parsed.data, admin.id);
  if (res.kind === "not_found")
    return { error: "Commission record not found." };
  if (res.kind === "invalid_status") {
    return { error: "Rejected commissions cannot be adjusted." };
  }
  if (res.kind === "exceeds_commission") {
    return {
      error:
        "Negative adjustment exceeds net commission unless marked RECOVERY.",
    };
  }
  revalidatePath("/admin/payments");
  revalidatePath("/partner/earnings");
  revalidatePath("/partner/earnings/commissions");
  return { success: "Commission adjustment recorded." };
}

export async function runCommissionReconciliationAction() {
  const admin = await requireAdmin();
  const report = await reconcileCommissions(admin.id);
  revalidatePath("/admin/payments");
  revalidatePath("/admin/dashboard");
  revalidatePath("/partner/earnings");
  return { success: true, report };
}
