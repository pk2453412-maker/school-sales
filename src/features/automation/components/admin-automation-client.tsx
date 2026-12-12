"use client";

import { useActionState, useState } from "react";
import { Activity, Play, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  retryAutomationJobAction,
  saveAutomationConfigAction,
  triggerAutomationCycleNowAction,
} from "@/features/automation/actions/automation";
import type { AutomationConfig } from "@/features/automation/automation.config";

type ActionFeedback = { error?: string; success?: string };
const INITIAL_FEEDBACK: ActionFeedback = {};

type Props = {
  config: AutomationConfig;
  workerHealth: {
    status: "running" | "stale" | "not_started";
    lastSeenAt: string | null;
    workerId: string | null;
  };
  jobs: {
    id: string;
    jobType: string;
    status: string;
    attemptCount: number;
    maxAttempts: number;
    lastError: string | null;
    scheduledAt: string;
    completedAt: string | null;
  }[];
  runs: {
    id: string;
    jobType: string;
    status: string;
    durationMs: number | null;
    errorSummary: string | null;
    startedAt: string;
  }[];
  deliveries: {
    id: string;
    channel: string;
    status: string;
    providerReference: string | null;
    errorSummary: string | null;
    attemptedAt: string;
    notificationTitle: string;
  }[];
};

export function AdminAutomationClient(props: Props) {
  const [state, action, pending] = useActionState<ActionFeedback, FormData>(
    (prev, fd) => saveAutomationConfigAction(prev, fd),
    INITIAL_FEEDBACK,
  );
  const [sweepResult, setSweepResult] = useState("");
  const [runningNow, setRunningNow] = useState(false);

  async function handleRunCycle() {
    setRunningNow(true);
    setSweepResult("");
    try {
      const res = await triggerAutomationCycleNowAction();
      const fuDue =
        "dueNotified" in res.sweep.followUps
          ? res.sweep.followUps.dueNotified
          : 0;
      const demo24 =
        "reminded24h" in res.sweep.demos ? res.sweep.demos.reminded24h : 0;
      const owned =
        "flaggedExpired" in res.sweep.ownership
          ? res.sweep.ownership.flaggedExpired
          : 0;
      const subs =
        "notificationsCreated" in res.sweep.subscriptions
          ? res.sweep.subscriptions.notificationsCreated
          : 0;
      setSweepResult(
        `Automation sweep completed. Jobs processed: ${res.processed}, follow-up reminders queued: ${fuDue}, 24h demo reminders: ${demo24}, expired ownership flags: ${owned}, subscription alerts: ${subs}.`,
      );
    } catch {
      setSweepResult("Automation cycle encountered an error.");
    } finally {
      setRunningNow(false);
    }
  }

  return (
    <div className="min-w-0 space-y-8">
      {/* Worker Status & Manual Trigger */}
      <Card className="flex min-w-0 flex-wrap items-center justify-between gap-4 p-5">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Activity className="text-primary size-5 shrink-0" />
            <h2 className="font-semibold">Background Worker Status</h2>
            <Badge
              className={
                props.workerHealth.status === "running"
                  ? "bg-success/10 text-success"
                  : "bg-warning/10 text-warning"
              }
            >
              {props.workerHealth.status}
            </Badge>
          </div>
          <p className="text-secondary text-xs break-words">
            Last heartbeat:{" "}
            {props.workerHealth.lastSeenAt
              ? `${new Date(props.workerHealth.lastSeenAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} (${props.workerHealth.workerId ?? "worker"})`
              : "No dedicated worker heartbeat recorded yet — ensure the worker service is running."}
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          disabled={runningNow}
          onClick={handleRunCycle}
          className="gap-1.5"
        >
          <Play className="size-4" />
          {runningNow ? "Running Sweep..." : "Run Safe Automation Sweep Now"}
        </Button>
      </Card>

      {sweepResult && (
        <Card className="border-primary/30 bg-primary/5 p-3.5 text-xs">
          <p role="status" className="font-medium">
            {sweepResult}
          </p>
        </Card>
      )}

      {/* Automation Settings Form */}
      <Card className="space-y-4 p-5 sm:p-6">
        <h2 className="text-lg font-semibold">
          Automation Schedule &amp; Rules
        </h2>
        <form action={action} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="border-border flex items-start gap-2.5 rounded-lg border p-3 text-sm">
              <input
                type="checkbox"
                name="followUpRemindersEnabled"
                defaultChecked={props.config.followUpRemindersEnabled}
                className="mt-0.5 size-4"
              />
              <span>
                <strong className="block font-medium">
                  Follow-up Reminders
                </strong>
                <span className="text-secondary text-xs">
                  Remind partners before and at scheduled follow-up times.
                </span>
              </span>
            </label>

            <label className="border-border flex items-start gap-2.5 rounded-lg border p-3 text-sm">
              <input
                type="checkbox"
                name="followUpOverdueEnabled"
                defaultChecked={props.config.followUpOverdueEnabled}
                className="mt-0.5 size-4"
              />
              <span>
                <strong className="block font-medium">Overdue Alerts</strong>
                <span className="text-secondary text-xs">
                  Send deduplicated overdue follow-up alerts.
                </span>
              </span>
            </label>

            <label className="border-border flex items-start gap-2.5 rounded-lg border p-3 text-sm">
              <input
                type="checkbox"
                name="demoRemindersEnabled"
                defaultChecked={props.config.demoRemindersEnabled}
                className="mt-0.5 size-4"
              />
              <span>
                <strong className="block font-medium">Demo Reminders</strong>
                <span className="text-secondary text-xs">
                  Send reminders before confirmed demonstration bookings.
                </span>
              </span>
            </label>

            <label className="border-border flex items-start gap-2.5 rounded-lg border p-3 text-sm">
              <input
                type="checkbox"
                name="leadOwnershipExpiryEnabled"
                defaultChecked={props.config.leadOwnershipExpiryEnabled}
                className="mt-0.5 size-4"
              />
              <span>
                <strong className="block font-medium">
                  Lead Reservation Reviews
                </strong>
                <span className="text-secondary text-xs">
                  Warn before expiry and flag expired lead ownership without
                  silent reassignment.
                </span>
              </span>
            </label>

            <label className="border-border flex items-start gap-2.5 rounded-lg border p-3 text-sm">
              <input
                type="checkbox"
                name="commissionReconciliationEnabled"
                defaultChecked={props.config.commissionReconciliationEnabled}
                className="mt-0.5 size-4"
              />
              <span>
                <strong className="block font-medium">
                  Commission Reconciliation
                </strong>
                <span className="text-secondary text-xs">
                  Idempotently audit verified payments and reversals.
                </span>
              </span>
            </label>

            <label className="border-border flex items-start gap-2.5 rounded-lg border p-3 text-sm">
              <input
                type="checkbox"
                name="subscriptionRemindersEnabled"
                defaultChecked={props.config.subscriptionRemindersEnabled}
                className="mt-0.5 size-4"
              />
              <span>
                <strong className="block font-medium">
                  Subscription Expiry Alerts
                </strong>
                <span className="text-secondary text-xs">
                  Monitor upcoming renewals and notify partners &amp; admins.
                </span>
              </span>
            </label>

            <label className="border-border flex items-start gap-2.5 rounded-lg border p-3 text-sm">
              <input
                type="checkbox"
                name="dailySummaryEnabled"
                defaultChecked={props.config.dailySummaryEnabled}
                className="mt-0.5 size-4"
              />
              <span>
                <strong className="block font-medium">Daily Summaries</strong>
                <span className="text-secondary text-xs">
                  Daily internal partner task &amp; admin overview digests.
                </span>
              </span>
            </label>

            <label className="border-border flex items-start gap-2.5 rounded-lg border p-3 text-sm">
              <input
                type="checkbox"
                name="weeklySummaryEnabled"
                defaultChecked={props.config.weeklySummaryEnabled}
                className="mt-0.5 size-4"
              />
              <span>
                <strong className="block font-medium">Weekly Summaries</strong>
                <span className="text-secondary text-xs">
                  Weekly internal performance summaries.
                </span>
              </span>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="fu-mins">Follow-up Lead Time (Minutes)</Label>
              <Input
                id="fu-mins"
                name="followUpLeadMinutes"
                type="number"
                min={5}
                max={120}
                defaultValue={props.config.followUpLeadMinutes}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="demo-hrs">Demo Reminder Hours Before</Label>
              <Input
                id="demo-hrs"
                name="demoReminderHoursBefore"
                defaultValue={props.config.demoReminderHoursBefore.join(", ")}
                placeholder="24, 1"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sub-days">Subscription Reminder Days</Label>
              <Input
                id="sub-days"
                name="subscriptionReminderDays"
                defaultValue={props.config.subscriptionReminderDays.join(", ")}
                placeholder="30, 15, 7, 1"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="lead-warn">Lead Expiry Warning (Days)</Label>
              <Input
                id="lead-warn"
                name="leadExpiryWarningDays"
                type="number"
                min={1}
                max={14}
                defaultValue={props.config.leadExpiryWarningDays}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="daily-hr">Daily Report Hour (IST)</Label>
              <Input
                id="daily-hr"
                name="dailyReportHourIst"
                type="number"
                min={0}
                max={23}
                defaultValue={props.config.dailyReportHourIst}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="weekly-day">Weekly Summary Day</Label>
              <Select
                id="weekly-day"
                name="weeklyReportDayIst"
                defaultValue={String(props.config.weeklyReportDayIst)}
              >
                <option value="1">Monday</option>
                <option value="2">Tuesday</option>
                <option value="3">Wednesday</option>
                <option value="4">Thursday</option>
                <option value="5">Friday</option>
                <option value="6">Saturday</option>
                <option value="0">Sunday</option>
              </Select>
            </div>
          </div>

          <input
            type="hidden"
            name="staleLockTimeoutSeconds"
            value={props.config.staleLockTimeoutSeconds}
          />

          {state?.error && <p className="text-danger text-sm">{state.error}</p>}
          {state?.success && (
            <p className="text-success text-sm">{state.success}</p>
          )}

          <Button type="submit" disabled={pending}>
            {pending ? "Saving..." : "Save Automation Configuration"}
          </Button>
        </form>
      </Card>

      {/* Jobs Queue & Retries */}
      <section className="min-w-0 space-y-3">
        <h2 className="text-lg font-semibold">
          Recent Automation Jobs ({props.jobs.length})
        </h2>
        {props.jobs.length > 0 ? (
          <Card className="min-w-0 overflow-hidden">
            <div className="w-full min-w-0 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-border bg-muted/40 border-b text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3 font-medium">Job Type</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Attempts</th>
                    <th className="px-4 py-3 font-medium">Scheduled</th>
                    <th className="px-4 py-3 font-medium">Error</th>
                    <th className="px-4 py-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-border divide-y">
                  {props.jobs.map((job) => (
                    <tr key={job.id}>
                      <td className="px-4 py-3 font-medium">{job.jobType}</td>
                      <td className="px-4 py-3">
                        <Badge
                          className={
                            job.status === "FAILED"
                              ? "bg-danger/10 text-danger"
                              : job.status === "COMPLETED"
                                ? "bg-success/10 text-success"
                                : ""
                          }
                        >
                          {job.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums">
                        {job.attemptCount}/{job.maxAttempts}
                      </td>
                      <td className="text-secondary px-4 py-3 text-xs">
                        {new Date(job.scheduledAt).toLocaleString("en-IN", {
                          timeZone: "Asia/Kolkata",
                        })}
                      </td>
                      <td className="text-danger max-w-xs truncate px-4 py-3 text-xs">
                        {job.lastError ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {job.status === "FAILED" && (
                          <form action={retryAutomationJobAction}>
                            <input type="hidden" name="jobId" value={job.id} />
                            <Button
                              type="submit"
                              size="sm"
                              variant="outline"
                              className="gap-1"
                            >
                              <RefreshCw className="size-3.5" />
                              Retry
                            </Button>
                          </form>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ) : (
          <Card className="p-5">
            <p className="text-secondary text-sm">
              No queued automation jobs yet.
            </p>
          </Card>
        )}
      </section>

      {/* Runs & Delivery Status */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3 p-5">
          <h3 className="font-semibold">Recent Worker Executions</h3>
          {props.runs.length > 0 ? (
            <ul className="divide-border divide-y text-xs">
              {props.runs.map((run) => (
                <li
                  key={run.id}
                  className="flex items-center justify-between gap-2 py-2"
                >
                  <div>
                    <p className="font-medium">{run.jobType}</p>
                    <p className="text-secondary">
                      {new Date(run.startedAt).toLocaleString("en-IN")}{" "}
                      {run.durationMs !== null ? `· ${run.durationMs}ms` : ""}
                    </p>
                    {run.errorSummary && (
                      <p className="text-danger mt-0.5">{run.errorSummary}</p>
                    )}
                  </div>
                  <Badge>{run.status}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-secondary text-sm">
              No execution history recorded yet.
            </p>
          )}
        </Card>

        <Card className="space-y-3 p-5">
          <h3 className="font-semibold">External Notification Deliveries</h3>
          {props.deliveries.length > 0 ? (
            <ul className="divide-border divide-y text-xs">
              {props.deliveries.map((del) => (
                <li
                  key={del.id}
                  className="flex items-center justify-between gap-2 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {del.channel} &middot; {del.notificationTitle}
                    </p>
                    <p className="text-secondary truncate">
                      {new Date(del.attemptedAt).toLocaleString("en-IN")}
                      {del.providerReference
                        ? ` · Ref: ${del.providerReference}`
                        : ""}
                    </p>
                    {del.errorSummary && (
                      <p className="text-danger truncate">{del.errorSummary}</p>
                    )}
                  </div>
                  <Badge>{del.status}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-secondary text-sm">
              No external Email or Web Push delivery attempts yet.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
