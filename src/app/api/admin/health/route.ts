import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/permissions";
import { getIntegrationStatus } from "@/lib/env";
import { checkPrivateStorageWritable } from "@/lib/storage";
import { getWorkerHealthSummary } from "@/features/automation/automation.service";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || user.status !== "ACTIVE" || user.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const [
      dbOk,
      storageReady,
      worker,
      failedJobs,
      pendingJobs,
      failedDeliveries,
    ] = await Promise.all([
      db.$queryRaw`SELECT 1`.then(() => true).catch(() => false),
      checkPrivateStorageWritable(),
      getWorkerHealthSummary().catch(() => ({
        status: "stale" as const,
        lastSeenAt: null,
        workerId: null,
      })),
      db.automationJob.count({ where: { status: "FAILED" } }).catch(() => -1),
      db.automationJob
        .count({ where: { status: { in: ["PENDING", "RUNNING"] } } })
        .catch(() => -1),
      db.notificationDelivery
        .count({
          where: {
            status: "FAILED",
            attemptedAt: { gte: new Date(Date.now() - 24 * 3600_000) },
          },
        })
        .catch(() => -1),
    ]);

    return NextResponse.json(
      {
        status: dbOk && storageReady ? "ok" : "degraded",
        database: dbOk ? "connected" : "unavailable",
        storage: storageReady ? "writable" : "unavailable",
        worker,
        queue: {
          pendingOrRunning: pendingJobs,
          failed: failedJobs,
          failedDeliveriesLast24h: failedDeliveries,
        },
        integrations: getIntegrationStatus(),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { status: "degraded", database: "unavailable" },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
