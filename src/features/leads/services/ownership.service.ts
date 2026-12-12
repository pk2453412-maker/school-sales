import "server-only";
import type { Prisma } from "@prisma/client";

const DEFAULT_OWNERSHIP_DAYS = 30;
const MAX_OWNERSHIP_DAYS = 365;

export async function getConfiguredOwnershipDays(
  tx: Prisma.TransactionClient,
): Promise<number> {
  const setting = await tx.systemSetting.findUnique({
    where: { key: "leads.ownershipDays" },
    select: { value: true },
  });
  const value = setting?.value;

  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MAX_OWNERSHIP_DAYS
    ? value
    : DEFAULT_OWNERSHIP_DAYS;
}

export async function recordOwnershipChange(
  tx: Prisma.TransactionClient,
  input: {
    leadId: string;
    previousPartnerId: string | null;
    newPartnerId: string | null;
    changedById: string;
    reason: string;
  },
): Promise<void> {
  await tx.leadOwnershipHistory.create({ data: input });
}

export function ownershipExpiry(start: Date, days: number): Date {
  return new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
}
