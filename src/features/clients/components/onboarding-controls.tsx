"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  activateClientAction,
  recordManualProvisioningAction,
  updateOnboardingTaskAction,
} from "@/features/clients/actions/clients";

export function OnboardingControls({
  clientId,
  tasks,
  externalSchoolId,
  schoolPortalUrl,
}: {
  clientId: string;
  tasks: {
    id: string;
    title: string;
    status: string;
    description: string | null;
  }[];
  externalSchoolId: string | null;
  schoolPortalUrl: string | null;
}) {
  const [pendingTask, setPendingTask] = useState("");
  const [externalId, setExternalId] = useState(externalSchoolId ?? "");
  const [portalUrl, setPortalUrl] = useState(schoolPortalUrl ?? "");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [pending, setPending] = useState(false);

  async function updateTask(
    taskId: string,
    status: "IN_PROGRESS" | "COMPLETED" | "SKIPPED",
  ) {
    if (pendingTask) return;
    setPendingTask(taskId);
    try {
      const result = await updateOnboardingTaskAction({ taskId, status });
      if (result.kind === "success") {
        toast.success("Onboarding task updated.");
        window.location.reload();
      } else {
        toast.error(
          result.kind === "activation_requires_confirmation"
            ? "Use the explicit activation action after ERP provisioning is verified."
            : "Couldn't update the task.",
        );
      }
    } catch {
      toast.error("Onboarding task update failed.");
    } finally {
      setPendingTask("");
    }
  }

  async function saveProvisioning() {
    if (pending) return;
    setPending(true);
    try {
      const result = await recordManualProvisioningAction({
        clientId,
        externalSchoolId,
        schoolPortalUrl: portalUrl,
        schoolWebsiteUrl: websiteUrl,
      });
      if (result.kind === "success") {
        toast.success("Manual ERP provisioning details recorded.");
        window.location.reload();
      } else {
        toast.error(
          "Enter a school ID and valid HTTPS portal or website URLs.",
        );
      }
    } catch {
      toast.error("Provisioning details could not be saved.");
    } finally {
      setPending(false);
    }
  }

  async function activate() {
    if (pending) return;
    if (
      !window.confirm(
        "Confirm that the school ERP is provisioned and ready to activate this subscription?",
      )
    )
      return;
    setPending(true);
    try {
      const result = await activateClientAction({ clientId });
      if (result.kind === "success") {
        toast.success("School client and subscription activated.");
        window.location.reload();
      } else {
        toast.error(
          "Complete the onboarding checklist and record verified ERP provisioning before activation.",
        );
      }
    } catch {
      toast.error("School activation failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-5">
      <ol className="space-y-3">
        {tasks.map((task) => (
          <li
            key={task.id}
            className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <p className="text-sm font-medium">{task.title}</p>
              {task.description && (
                <p className="text-secondary mt-1 text-xs">
                  {task.description}
                </p>
              )}
              <p className="text-secondary mt-1 text-xs">
                {task.status.replaceAll("_", " ")}
              </p>
            </div>
            {task.title !== "School ERP activated" &&
              task.status !== "COMPLETED" && (
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={Boolean(pendingTask)}
                    onClick={() => void updateTask(task.id, "IN_PROGRESS")}
                  >
                    In progress
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={Boolean(pendingTask)}
                    onClick={() => void updateTask(task.id, "COMPLETED")}
                  >
                    Complete
                  </Button>
                </div>
              )}
          </li>
        ))}
      </ol>
      <div className="space-y-3 border-t pt-4">
        <h3 className="font-semibold">Record manual ERP provisioning</h3>
        <p className="text-secondary text-sm">
          No live School ERP API is configured. Record only details verified
          after provisioning in the separate ERP application.
        </p>
        <label className="block space-y-1">
          <span className="text-sm font-medium">External school ID</span>
          <input
            value={externalId}
            onChange={(event) => setExternalId(event.target.value)}
            maxLength={120}
            className="border-border bg-card h-11 w-full rounded-lg border px-3 text-sm"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium">School portal URL (HTTPS)</span>
          <input
            type="url"
            value={portalUrl}
            onChange={(event) => setPortalUrl(event.target.value)}
            className="border-border bg-card h-11 w-full rounded-lg border px-3 text-sm"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium">
            School website URL (optional)
          </span>
          <input
            type="url"
            value={websiteUrl}
            onChange={(event) => setWebsiteUrl(event.target.value)}
            className="border-border bg-card h-11 w-full rounded-lg border px-3 text-sm"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => void saveProvisioning()}
          >
            Save verified ERP details
          </Button>
          <Button
            type="button"
            disabled={pending || !externalSchoolId || !portalUrl}
            onClick={() => void activate()}
          >
            Activate school and subscription
          </Button>
        </div>
      </div>
    </div>
  );
}
