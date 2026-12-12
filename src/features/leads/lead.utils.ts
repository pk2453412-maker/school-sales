import type { LeadStatus } from "@prisma/client";
import { LEAD_STATUS_LABELS } from "@/features/leads/lead.constants";

export function normalizeIdentityText(value: string): string {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase("en-IN")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function normalizeIndianPhone(value: string): string | null {
  let digits = value.replace(/\D/g, "");

  if (digits.startsWith("0091") && digits.length === 14) {
    digits = digits.slice(4);
  } else if (digits.startsWith("91") && digits.length === 12) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0") && digits.length === 11) {
    digits = digits.slice(1);
  }

  return /^[1-9]\d{9}$/.test(digits) ? digits : null;
}

export function toIndianE164(value: string): string | null {
  const normalized = normalizeIndianPhone(value);
  return normalized ? `+91${normalized}` : null;
}

export function isIndianMobile(value: string): boolean {
  const normalized = normalizeIndianPhone(value);
  return normalized !== null && /^[6-9]\d{9}$/.test(normalized);
}

export function normalizeUdiseCode(value: string): string {
  return value.replace(/\s+/g, "").toUpperCase();
}

export function normalizeWebsite(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;

  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

export function getWebsiteDomain(
  value: string | undefined,
): string | undefined {
  const normalized = value ? normalizeWebsite(value) : undefined;
  if (!normalized) return undefined;
  return new URL(normalized).hostname.toLowerCase().replace(/^www\./, "");
}

export function getLeadStatusLabel(status: LeadStatus): string {
  return LEAD_STATUS_LABELS[status];
}

export function normalizeCsvExportCell(value: string): string {
  const safeValue = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replace(/"/g, '""')}"`;
}

export function toLeadCode(sequence: bigint | number): string {
  return `LEAD-${String(sequence).padStart(6, "0")}`;
}
