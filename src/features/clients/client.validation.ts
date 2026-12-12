import { z } from "zod";

export const clientConversionSchema = z.object({
  registrationId: z.string().cuid(),
});

export const onboardingTaskSchema = z.object({
  taskId: z.string().cuid(),
  status: z.enum(["TODO", "IN_PROGRESS", "COMPLETED", "SKIPPED"]),
});

export const manualProvisioningSchema = z.object({
  clientId: z.string().cuid(),
  externalSchoolId: z.string().trim().min(1).max(120),
  schoolPortalUrl: z.url().max(2048),
  schoolWebsiteUrl: z.union([z.literal(""), z.url().max(2048)]).optional(),
});

export const activateClientSchema = z.object({
  clientId: z.string().cuid(),
});

export const clientLifecycleSchema = z.object({
  clientId: z.string().cuid(),
  status: z.enum(["SUSPENDED", "EXPIRED", "CANCELLED"]),
  reason: z.string().trim().min(5).max(2000),
});
