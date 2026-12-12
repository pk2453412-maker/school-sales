type LogLevel = "info" | "warn" | "error";

const REDACTED_KEYS = new Set([
  "password",
  "passwordhash",
  "secret",
  "auth_secret",
  "encryption_key",
  "token",
  "accountnumber",
  "encryptedaccountnumber",
  "upi",
  "upiid",
  "encryptedupiid",
  "cvv",
  "otp",
  "cookie",
  "authorization",
  "vapid_private_key",
  "smtp_password",
  "school_erp_api_key",
]);

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[truncated]";
  if (value === null || value === undefined) return value;
  if (value instanceof Error) {
    return { name: value.name, message: value.message };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (REDACTED_KEYS.has(key.toLowerCase())) {
        output[key] = "[REDACTED]";
      } else {
        output[key] = sanitizeValue(entry, depth + 1);
      }
    }
    return output;
  }
  return value;
}

export function logEvent(
  level: LogLevel,
  event: string,
  details?: Record<string, unknown>,
): void {
  const payload = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(details ? (sanitizeValue(details) as Record<string, unknown>) : {}),
  };
  const line = JSON.stringify(payload);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}
