"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/permissions";
import {
  processQueuedAutomationJobs,
  retryFailedAutomationJob,
  runScheduledAutomationSweep,
  saveAutomationConfig,
} from "@/features/automation/automation.service";

export async function saveAutomationConfigAction(
  _prev: unknown,
  formData: FormData,
) {
  const admin = await requireAdmin();
  const demoHours = String(formData.get("demoReminderHoursBefore") ?? "24,1")
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 72);
  const subDays = String(
    formData.get("subscriptionReminderDays") ?? "30,15,7,1",
  )
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 90);

  const res = await saveAutomationConfig(
    {
      followUpRemindersEnabled:
        formData.get("followUpRemindersEnabled") === "on",
      followUpLeadMinutes: formData.get("followUpLeadMinutes") || 15,
      followUpOverdueEnabled: formData.get("followUpOverdueEnabled") === "on",
      demoRemindersEnabled: formData.get("demoRemindersEnabled") === "on",
      demoReminderHoursBefore: demoHours.length ? demoHours : [24, 1],
      leadOwnershipExpiryEnabled:
        formData.get("leadOwnershipExpiryEnabled") === "on",
      leadExpiryWarningDays: formData.get("leadExpiryWarningDays") || 3,
      commissionReconciliationEnabled:
        formData.get("commissionReconciliationEnabled") === "on",
      subscriptionRemindersEnabled:
        formData.get("subscriptionRemindersEnabled") === "on",
      subscriptionReminderDays: subDays.length ? subDays : [30, 15, 7, 1],
      dailySummaryEnabled: formData.get("dailySummaryEnabled") === "on",
      weeklySummaryEnabled: formData.get("weeklySummaryEnabled") === "on",
      dailyReportHourIst: formData.get("dailyReportHourIst") || 9,
      weeklyReportDayIst: formData.get("weeklyReportDayIst") || 1,
      staleLockTimeoutSeconds: formData.get("staleLockTimeoutSeconds") || 300,
    },
    admin.id,
  );
  if (res.kind !== "success") return { error: res.error };

  revalidatePath("/admin/automation");
  revalidatePath("/admin/settings");
  return { success: "Automation settings saved." };
}

export async function retryAutomationJobAction(formData: FormData) {
  const admin = await requireAdmin();
  const jobId = String(formData.get("jobId") ?? "");
  if (!jobId) return;
  await retryFailedAutomationJob(jobId, admin.id);
  revalidatePath("/admin/automation");
}

export async function triggerAutomationCycleNowAction() {
  const admin = await requireAdmin();
  const sweep = await runScheduledAutomationSweep(admin.id);
  const processed = await processQueuedAutomationJobs(
    `admin-manual-${admin.id}`,
    20,
  );
  revalidatePath("/admin/automation");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/payments");
  return { success: true, processed, sweep };
}
