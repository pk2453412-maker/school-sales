import { z } from "zod";

export const AUTOMATION_CONFIG_KEY = "automation.config.v1";
export const WORKER_HEARTBEAT_KEY = "worker.heartbeat.v1";

export const automationConfigSchema = z.object({
  followUpRemindersEnabled: z.boolean().default(true),
  followUpLeadMinutes: z.coerce.number().int().min(5).max(120).default(15),
  followUpOverdueEnabled: z.boolean().default(true),
  demoRemindersEnabled: z.boolean().default(true),
  demoReminderHoursBefore: z
    .array(z.coerce.number().int().min(1).max(72))
    .default([24, 1]),
  leadOwnershipExpiryEnabled: z.boolean().default(true),
  leadExpiryWarningDays: z.coerce.number().int().min(1).max(14).default(3),
  commissionReconciliationEnabled: z.boolean().default(true),
  subscriptionRemindersEnabled: z.boolean().default(true),
  subscriptionReminderDays: z
    .array(z.coerce.number().int().min(1).max(90))
    .default([30, 15, 7, 1]),
  dailySummaryEnabled: z.boolean().default(true),
  weeklySummaryEnabled: z.boolean().default(true),
  dailyReportHourIst: z.coerce.number().int().min(0).max(23).default(9),
  weeklyReportDayIst: z.coerce.number().int().min(0).max(6).default(1),
  staleLockTimeoutSeconds: z.coerce
    .number()
    .int()
    .min(60)
    .max(3600)
    .default(300),
});

export type AutomationConfig = z.infer<typeof automationConfigSchema>;

export const DEFAULT_AUTOMATION_CONFIG: AutomationConfig = {
  followUpRemindersEnabled: true,
  followUpLeadMinutes: 15,
  followUpOverdueEnabled: true,
  demoRemindersEnabled: true,
  demoReminderHoursBefore: [24, 1],
  leadOwnershipExpiryEnabled: true,
  leadExpiryWarningDays: 3,
  commissionReconciliationEnabled: true,
  subscriptionRemindersEnabled: true,
  subscriptionReminderDays: [30, 15, 7, 1],
  dailySummaryEnabled: true,
  weeklySummaryEnabled: true,
  dailyReportHourIst: 9,
  weeklyReportDayIst: 1,
  staleLockTimeoutSeconds: 300,
};
