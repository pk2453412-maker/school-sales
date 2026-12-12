import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { getServerEnv } from "@/lib/env";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

function deriveEncryptionKey(secret: string): Buffer {
  return createHash("sha256")
    .update(`arclivolabs:field-encryption:v1:${secret}`)
    .digest();
}

function getKeyBuffer(): Buffer {
  const env = getServerEnv();
  const raw = env.ENCRYPTION_KEY;
  if (!raw) {
    throw new Error(
      "ENCRYPTION_KEY must be configured (minimum 32 characters) before storing or reading sensitive payout details.",
    );
  }
  return deriveEncryptionKey(raw);
}

export function isEncryptionConfigured(): boolean {
  try {
    return Boolean(getServerEnv().ENCRYPTION_KEY);
  } catch {
    return false;
  }
}

export function encryptSensitiveText(
  plaintext: string,
  explicitKey?: string,
): string {
  const key = explicitKey ? deriveEncryptionKey(explicitKey) : getKeyBuffer();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptSensitiveText(
  ciphertext: string,
  explicitKey?: string,
): string {
  const parts = ciphertext.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Encrypted payload format is invalid.");
  }
  const [, ivB64, tagB64, dataB64] = parts;
  const key = explicitKey ? deriveEncryptionKey(explicitKey) : getKeyBuffer();
  const iv = Buffer.from(ivB64, "base64url");
  const tag = Buffer.from(tagB64, "base64url");
  const encrypted = Buffer.from(dataB64, "base64url");
  if (iv.length !== IV_LENGTH || tag.length !== AUTH_TAG_LENGTH) {
    throw new Error("Encrypted payload metadata is invalid.");
  }
  const decipher = createDecipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function maskBankAccountNumber(accountNumber: string): string {
  const cleaned = accountNumber.replace(/\s+/g, "");
  if (cleaned.length <= 4) return "••••";
  return `••••${cleaned.slice(-4)}`;
}

export function maskUpiId(upiId: string): string {
  const trimmed = upiId.trim();
  const atIndex = trimmed.indexOf("@");
  if (atIndex <= 1) return "***";
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${"*".repeat(Math.max(2, local.length - visible.length))}${domain}`;
}
