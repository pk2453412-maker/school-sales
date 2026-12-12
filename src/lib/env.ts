import { z } from "zod";

const optionalEmail = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().email().optional(),
);
const optionalNonEmptyString = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().min(1).optional(),
);
const optionalString = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().optional(),
);
const optionalUrl = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().url().optional(),
);

const serverEnvSchema = z
  .object({
    DATABASE_URL: z
      .string()
      .url()
      .refine((value) => !value.includes("YOUR_PASSWORD"), {
        message: "Replace the database password placeholder.",
      }),
    AUTH_SECRET: z
      .string()
      .min(32)
      .refine((value) => !value.startsWith("REPLACE_WITH_"), {
        message: "Generate a random Auth.js secret before starting the app.",
      }),
    ENCRYPTION_KEY: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z
        .string()
        .min(32)
        .refine((value) => !value.startsWith("REPLACE_WITH_"), {
          message:
            "Generate a random encryption key before using encrypted storage.",
        })
        .optional(),
    ),
    APP_BASE_URL: z.string().url().default("http://localhost:3000"),
    APP_NAME: z.string().min(1).default("ArclivoLabs Sales"),
    BUSINESS_TIMEZONE: z.string().min(1).default("Asia/Kolkata"),
    PRIVATE_STORAGE_DIR: z.string().min(1).default("storage/private"),
    EMAIL_FROM: optionalEmail,
    SMTP_HOST: optionalNonEmptyString,
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_USER: optionalString,
    SMTP_PASSWORD: optionalString,
    PAYMENT_EVIDENCE_RETENTION_DAYS: z.coerce
      .number()
      .int()
      .min(365)
      .max(36500)
      .default(2555),
    RESOURCE_MAX_BYTES: z.coerce
      .number()
      .int()
      .min(1024)
      .max(52428800)
      .default(10 * 1024 * 1024),
    SUPPORT_ATTACHMENT_MAX_BYTES: z.coerce
      .number()
      .int()
      .min(1024)
      .max(20971520)
      .default(5 * 1024 * 1024),
    WORKER_POLL_INTERVAL_MS: z.coerce
      .number()
      .int()
      .min(2000)
      .max(3600000)
      .default(15000),
    VAPID_PUBLIC_KEY: optionalNonEmptyString,
    VAPID_PRIVATE_KEY: optionalNonEmptyString,
    VAPID_SUBJECT: optionalNonEmptyString,
    BACKUP_DIR: optionalNonEmptyString,
    BACKUP_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(14),
    SCHOOL_ERP_API_URL: optionalUrl,
    SCHOOL_ERP_API_KEY: optionalNonEmptyString,
  })
  .superRefine((env, context) => {
    if (Boolean(env.SMTP_HOST) !== Boolean(env.EMAIL_FROM)) {
      context.addIssue({
        code: "custom",
        message:
          "SMTP_HOST and EMAIL_FROM must both be configured to deliver email.",
        path: ["SMTP_HOST"],
      });
    }
    if (Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASSWORD)) {
      context.addIssue({
        code: "custom",
        message: "SMTP_USER and SMTP_PASSWORD must be configured together.",
        path: ["SMTP_USER"],
      });
    }
    if (Boolean(env.VAPID_PUBLIC_KEY) !== Boolean(env.VAPID_PRIVATE_KEY)) {
      context.addIssue({
        code: "custom",
        message:
          "VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY must be configured together.",
        path: ["VAPID_PUBLIC_KEY"],
      });
    }
    if (Boolean(env.SCHOOL_ERP_API_URL) !== Boolean(env.SCHOOL_ERP_API_KEY)) {
      context.addIssue({
        code: "custom",
        message:
          "SCHOOL_ERP_API_URL and SCHOOL_ERP_API_KEY must be configured together.",
        path: ["SCHOOL_ERP_API_URL"],
      });
    }
    if (process.env.NODE_ENV === "production") {
      const appUrl = new URL(env.APP_BASE_URL);
      const isLoopback =
        appUrl.hostname === "localhost" ||
        appUrl.hostname === "127.0.0.1" ||
        appUrl.hostname === "::1" ||
        appUrl.hostname === "[::1]";
      if (appUrl.protocol !== "https:" && !isLoopback) {
        context.addIssue({
          code: "custom",
          message: "APP_BASE_URL must use HTTPS in production.",
          path: ["APP_BASE_URL"],
        });
      }
    }
  });

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function getServerEnv(): ServerEnv {
  return serverEnvSchema.parse(process.env);
}

export function validateServerEnv(source: Record<string, string | undefined>) {
  return serverEnvSchema.parse(source);
}

export function getIntegrationStatus(env: ServerEnv = getServerEnv()) {
  return {
    smtpConfigured: Boolean(env.SMTP_HOST && env.EMAIL_FROM),
    encryptionConfigured: Boolean(env.ENCRYPTION_KEY),
    webPushConfigured: Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY),
    schoolErpConfigured: Boolean(
      env.SCHOOL_ERP_API_URL && env.SCHOOL_ERP_API_KEY,
    ),
    backupDirConfigured: Boolean(env.BACKUP_DIR),
  };
}
