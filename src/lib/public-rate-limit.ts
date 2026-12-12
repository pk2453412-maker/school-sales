import "server-only";

import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { getServerEnv } from "@/lib/env";

const WINDOW_MS = 60 * 60 * 1000;
const BLOCK_MS = 15 * 60 * 1000;

export async function consumePublicRateLimit(
  scope: string,
  limit: number,
): Promise<boolean> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  const clientAddress =
    forwarded?.split(",")[0]?.trim() ||
    headerList.get("x-real-ip")?.trim() ||
    "unknown";
  const { AUTH_SECRET } = getServerEnv();
  const keyHash = createHmac("sha256", AUTH_SECRET)
    .update(`public:${scope}:${clientAddress}`)
    .digest("hex");
  const now = new Date();

  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${keyHash}))`;
    const current = await tx.loginRateLimit.findUnique({ where: { keyHash } });
    if (current?.blockedUntil && current.blockedUntil > now) return false;
    if (
      !current ||
      now.getTime() - current.windowStarted.getTime() > WINDOW_MS
    ) {
      await tx.loginRateLimit.upsert({
        where: { keyHash },
        create: { keyHash, attempts: 1, windowStarted: now },
        update: { attempts: 1, windowStarted: now, blockedUntil: null },
      });
      return true;
    }

    const attempts = current.attempts + 1;
    await tx.loginRateLimit.update({
      where: { keyHash },
      data: {
        attempts,
        blockedUntil:
          attempts >= limit ? new Date(now.getTime() + BLOCK_MS) : null,
      },
    });
    return attempts <= limit;
  });
}
