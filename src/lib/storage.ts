import { randomUUID } from "node:crypto";
import {
  access,
  mkdir,
  readFile,
  rename,
  unlink,
  writeFile,
} from "node:fs/promises";
import { constants } from "node:fs";
import { basename, join, resolve } from "node:path";
import { getServerEnv } from "@/lib/env";

export type PrivateStorageBucket =
  | "payment-evidence"
  | "resources"
  | "support-attachments"
  | "profile-images"
  | "commission-statements";

export type AllowedFileRule = {
  mimeType: string;
  extension: string;
};

const FILE_KEY_PATTERN = /^[a-f0-9-]{36}\.(jpg|png|webp|pdf)$/i;

export function getPrivateStorageRoot(): string {
  const configured = getServerEnv().PRIVATE_STORAGE_DIR;
  return resolve(/*turbopackIgnore: true*/ process.cwd(), configured);
}

export function getBucketDirectory(bucket: PrivateStorageBucket): string {
  return resolve(/*turbopackIgnore: true*/ getPrivateStorageRoot(), bucket);
}

export function resolveSafeStoragePath(
  bucket: PrivateStorageBucket,
  storageKey: string,
): string {
  if (!FILE_KEY_PATTERN.test(storageKey)) {
    throw new Error("Storage key format is invalid.");
  }
  const dir = getBucketDirectory(bucket);
  const cleanName = basename(storageKey);
  const filePath = resolve(/*turbopackIgnore: true*/ dir, cleanName);
  if (filePath !== join(/*turbopackIgnore: true*/ dir, cleanName)) {
    throw new Error("Storage path traversal blocked.");
  }
  return filePath;
}

export function inspectUploadedFile(input: {
  bytes: Uint8Array;
  declaredMimeType: string;
  maxBytes: number;
  allowedTypes: (
    "image/jpeg" | "image/png" | "image/webp" | "application/pdf"
  )[];
}): AllowedFileRule | null {
  if (input.bytes.byteLength < 8 || input.bytes.byteLength > input.maxBytes) {
    return null;
  }
  if (!input.allowedTypes.includes(input.declaredMimeType as never)) {
    return null;
  }
  const prefix = Buffer.from(input.bytes.subarray(0, 12));

  // Reject executable headers immediately
  if (
    (prefix[0] === 0x4d && prefix[1] === 0x5a) || // PE/MZ
    (prefix[0] === 0x7f &&
      prefix[1] === 0x45 &&
      prefix[2] === 0x4c &&
      prefix[3] === 0x46) || // ELF
    prefix.subarray(0, 2).toString("ascii") === "#!" // Shebang script
  ) {
    return null;
  }

  if (
    input.declaredMimeType === "image/jpeg" &&
    prefix[0] === 0xff &&
    prefix[1] === 0xd8 &&
    prefix[2] === 0xff
  ) {
    return { mimeType: "image/jpeg", extension: "jpg" };
  }

  if (
    input.declaredMimeType === "image/png" &&
    prefix
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return { mimeType: "image/png", extension: "png" };
  }

  if (
    input.declaredMimeType === "image/webp" &&
    prefix.subarray(0, 4).toString("ascii") === "RIFF" &&
    prefix.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mimeType: "image/webp", extension: "webp" };
  }

  if (
    input.declaredMimeType === "application/pdf" &&
    prefix.subarray(0, 5).toString("ascii") === "%PDF-"
  ) {
    return { mimeType: "application/pdf", extension: "pdf" };
  }

  return null;
}

export function sanitizeOriginalFileName(
  value: string,
  fallback = "document",
): string {
  const cleaned = basename(value.replace(/\\/g, "/"))
    .replace(/[^\w.-]/g, "_")
    .slice(0, 160);
  return cleaned || fallback;
}

export async function savePrivateFile(input: {
  bucket: PrivateStorageBucket;
  bytes: Uint8Array;
  extension: string;
}): Promise<{ storageKey: string; filePath: string }> {
  const dir = getBucketDirectory(input.bucket);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const storageKey = `${randomUUID()}.${input.extension}`;
  const filePath = resolveSafeStoragePath(input.bucket, storageKey);
  const tempPath = `${filePath}.tmp`;
  try {
    await writeFile(tempPath, input.bytes, { flag: "wx", mode: 0o600 });
    await rename(tempPath, filePath);
    return { storageKey, filePath };
  } catch (error) {
    await unlink(tempPath).catch(() => undefined);
    throw error;
  }
}

export async function readPrivateFile(
  bucket: PrivateStorageBucket,
  storageKey: string,
): Promise<Buffer> {
  const filePath = resolveSafeStoragePath(bucket, storageKey);
  return readFile(filePath);
}

export async function deletePrivateFile(
  bucket: PrivateStorageBucket,
  storageKey: string,
): Promise<void> {
  const filePath = resolveSafeStoragePath(bucket, storageKey);
  await unlink(filePath).catch((error) => {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return;
    }
    throw error;
  });
}

export async function checkPrivateStorageWritable(): Promise<boolean> {
  try {
    const root = getPrivateStorageRoot();
    await mkdir(root, { recursive: true, mode: 0o700 });
    await access(root, constants.R_OK | constants.W_OK);
    return true;
  } catch {
    return false;
  }
}
