import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { checkPrivateStorageWritable } from "@/lib/storage";
import { getWorkerHealthSummary } from "@/features/automation/automation.service";
import { logEvent } from "@/lib/logger";

export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    const [storageReady, worker] = await Promise.all([
      checkPrivateStorageWritable(),
      getWorkerHealthSummary(),
    ]);

    return NextResponse.json(
      {
        status: storageReady ? "ok" : "degraded",
        database: "connected",
        storage: storageReady ? "writable" : "unavailable",
        worker: worker.status,
      },
      {
        status: storageReady ? 200 : 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    logEvent("error", "health.check_failed", { error });
    return NextResponse.json(
      { status: "error", database: "unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
