import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import { logEvent } from "@/lib/logger";
import {
  processQueuedAutomationJobs,
  recordWorkerHeartbeat,
  runScheduledAutomationSweep,
} from "@/features/automation/automation.service";

const workerId = `worker-${process.pid}-${randomUUID().slice(0, 8)}`;
let stopping = false;

async function runCycle() {
  await recordWorkerHeartbeat(workerId);
  const processed = await processQueuedAutomationJobs(workerId, 20);
  const sweep = await runScheduledAutomationSweep();
  logEvent("info", "worker.cycle_completed", {
    workerId,
    queuedJobsProcessed: processed,
    sweep,
  });
}

async function main() {
  const once = process.argv.includes("--once");
  const env = getServerEnv();
  logEvent("info", "worker.started", {
    workerId,
    once,
    pollIntervalMs: env.WORKER_POLL_INTERVAL_MS,
  });

  if (once) {
    await runCycle();
    await db.$disconnect();
    return;
  }

  process.on("SIGINT", () => {
    stopping = true;
  });
  process.on("SIGTERM", () => {
    stopping = true;
  });

  while (!stopping) {
    try {
      await runCycle();
    } catch (error) {
      logEvent("error", "worker.cycle_error", { workerId, error });
    }
    if (stopping) break;
    await new Promise((resolve) =>
      setTimeout(resolve, env.WORKER_POLL_INTERVAL_MS),
    );
  }

  await db.$disconnect();
  logEvent("info", "worker.stopped", { workerId });
}

main().catch(async (error) => {
  logEvent("error", "worker.fatal", { workerId, error });
  await db.$disconnect().catch(() => undefined);
  process.exit(1);
});
