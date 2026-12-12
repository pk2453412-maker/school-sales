"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/permissions";
import { logEvent } from "@/lib/logger";

const systemPoliciesSchema = z.object({
  timezone: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .refine((tz) => {
      try {
        Intl.DateTimeFormat("en-US", { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }, "Enter a valid IANA timezone (e.g. Asia/Kolkata)."),
  ownershipDays: z.coerce.number().int().min(1).max(365),
  attributionWindowDays: z.coerce.number().int().min(1).max(365),
  maxImportRows: z.coerce.number().int().min(1).max(2000),
  maxImportFileKb: z.coerce.number().int().min(10).max(5120),
  paymentInstructions: z.string().trim().max(2000).optional(),
  allowedPaymentMethods: z
    .array(z.enum(["UPI", "BANK_TRANSFER", "CHEQUE", "CASH", "OTHER"]))
    .min(1, "Select at least one school payment method."),
});

export async function saveAdminSystemPoliciesAction(
  _prev: unknown,
  formData: FormData,
) {
  const admin = await requireAdmin();
  const allowedPaymentMethods = formData
    .getAll("allowedPaymentMethods")
    .map(String);

  const parsed = systemPoliciesSchema.safeParse({
    timezone: formData.get("timezone"),
    ownershipDays: formData.get("ownershipDays"),
    attributionWindowDays: formData.get("attributionWindowDays"),
    maxImportRows: formData.get("maxImportRows"),
    maxImportFileKb: formData.get("maxImportFileKb"),
    paymentInstructions: formData.get("paymentInstructions") || "",
    allowedPaymentMethods,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check settings." };
  }

  const data = parsed.data;
  const maxImportBytes = data.maxImportFileKb * 1024;

  await db.$transaction(async (tx) => {
    const entries: { key: string; value: unknown }[] = [
      { key: "business.timezone", value: data.timezone },
      { key: "leads.ownershipDays", value: data.ownershipDays },
      {
        key: "referral.attributionWindowDays",
        value: data.attributionWindowDays,
      },
      { key: "leads.maxImportRows", value: data.maxImportRows },
      { key: "leads.maxImportFileBytes", value: maxImportBytes },
      { key: "payments.allowedMethods", value: data.allowedPaymentMethods },
      {
        key: "payments.instructions",
        value: data.paymentInstructions ?? "",
      },
    ];

    for (const entry of entries) {
      await tx.systemSetting.upsert({
        where: { key: entry.key },
        create: { key: entry.key, value: entry.value as never },
        update: { value: entry.value as never },
      });
    }

    await tx.activityLog.create({
      data: {
        userId: admin.id,
        action: "ADMIN_SYSTEM_SETTINGS_UPDATED",
        entityType: "SystemSetting",
        metadata: {
          timezone: data.timezone,
          ownershipDays: data.ownershipDays,
          attributionWindowDays: data.attributionWindowDays,
          maxImportRows: data.maxImportRows,
          allowedPaymentMethods: data.allowedPaymentMethods,
        },
      },
    });
  });

  logEvent("info", "admin.system_settings_updated", { adminId: admin.id });

  revalidatePath("/admin/settings");
  revalidatePath("/admin/automation");
  revalidatePath("/partner/leads");
  return { success: "Operational system settings saved." };
}
