import { PageHeader } from "@/components/shared/page-header";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/permissions";
import {
  getAutomationConfig,
  getWorkerHealthSummary,
} from "@/features/automation/automation.service";
import { AdminAutomationClient } from "@/features/automation/components/admin-automation-client";

export default async function AdminAutomationPage() {
  await requireUser("ADMIN");

  const [config, workerHealth, jobs, runs, deliveries] = await Promise.all([
    getAutomationConfig(),
    getWorkerHealthSummary(),
    db.automationJob.findMany({
      orderBy: { createdAt: "desc" },
      take: 40,
      select: {
        id: true,
        jobType: true,
        status: true,
        attemptCount: true,
        maxAttempts: true,
        lastError: true,
        scheduledAt: true,
        completedAt: true,
      },
    }),
    db.automationRun.findMany({
      orderBy: { startedAt: "desc" },
      take: 30,
      select: {
        id: true,
        status: true,
        durationMs: true,
        errorSummary: true,
        startedAt: true,
        job: { select: { jobType: true } },
      },
    }),
    db.notificationDelivery.findMany({
      orderBy: { attemptedAt: "desc" },
      take: 30,
      select: {
        id: true,
        channel: true,
        status: true,
        providerReference: true,
        errorSummary: true,
        attemptedAt: true,
        notification: { select: { title: true } },
      },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Automation & Job Worker"
        description="Configure scheduled reminders, digest reports, lead reservation expiry checks, and review worker execution and delivery logs."
      />
      <AdminAutomationClient
        config={config}
        workerHealth={{
          status: workerHealth.status,
          lastSeenAt: workerHealth.lastSeenAt,
          workerId: workerHealth.workerId,
        }}
        jobs={jobs.map((j) => ({
          id: j.id,
          jobType: j.jobType,
          status: j.status,
          attemptCount: j.attemptCount,
          maxAttempts: j.maxAttempts,
          lastError: j.lastError,
          scheduledAt: j.scheduledAt.toISOString(),
          completedAt: j.completedAt?.toISOString() ?? null,
        }))}
        runs={runs.map((r) => ({
          id: r.id,
          jobType: r.job.jobType,
          status: r.status,
          durationMs: r.durationMs,
          errorSummary: r.errorSummary,
          startedAt: r.startedAt.toISOString(),
        }))}
        deliveries={deliveries.map((d) => ({
          id: d.id,
          channel: d.channel,
          status: d.status,
          providerReference: d.providerReference,
          errorSummary: d.errorSummary,
          attemptedAt: d.attemptedAt.toISOString(),
          notificationTitle: d.notification.title,
        }))}
      />
    </div>
  );
}
