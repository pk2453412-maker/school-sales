import { PrismaClient } from "@prisma/client";
import { unlink } from "node:fs/promises";
import { basename, resolve } from "node:path";

const retentionValue = process.env.PAYMENT_EVIDENCE_RETENTION_DAYS ?? "2555";
const retentionDays = Number(retentionValue);
if (
  !Number.isInteger(retentionDays) ||
  retentionDays < 365 ||
  retentionDays > 36500
) {
  throw new Error(
    "PAYMENT_EVIDENCE_RETENTION_DAYS must be an integer from 365 to 36500.",
  );
}

const evidenceDirectory = resolve(
  process.cwd(),
  "storage",
  "private",
  "payment-evidence",
);
const prisma = new PrismaClient();

async function main() {
  const cutoff = new Date(Date.now() - retentionDays * 86400000);
  const expired = await prisma.paymentEvidence.findMany({
    where: {
      deletedAt: null,
      payment: { paymentDate: { lt: cutoff } },
    },
    select: { id: true, storageKey: true },
    take: 500,
    orderBy: { createdAt: "asc" },
  });
  let deleted = 0;
  let failures = 0;
  for (const evidence of expired) {
    if (!/^[a-f0-9-]{36}\.(jpg|png|pdf)$/i.test(evidence.storageKey)) {
      console.error("Skipped payment evidence with an invalid storage key.");
      failures += 1;
      continue;
    }
    const path = resolve(evidenceDirectory, basename(evidence.storageKey));
    if (path !== resolve(evidenceDirectory, evidence.storageKey)) {
      console.error("Skipped payment evidence with an unsafe path.");
      failures += 1;
      continue;
    }
    try {
      await unlink(path);
    } catch (error) {
      if (!(
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === "ENOENT"
      )) {
        console.error("Unable to remove an expired payment evidence file.");
        failures += 1;
        continue;
      }
    }
    const updated = await prisma.paymentEvidence.updateMany({
      where: { id: evidence.id, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    deleted += updated.count;
  }
  console.info(
    `Payment evidence retention run finished: ${deleted} deleted, ${failures} failures.`,
  );
  if (failures > 0) process.exitCode = 1;
}

main()
  .catch((error: unknown) => {
    const errorType = error instanceof Error ? error.name : "UnknownError";
    console.error(`Payment evidence retention failed (${errorType}).`);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
