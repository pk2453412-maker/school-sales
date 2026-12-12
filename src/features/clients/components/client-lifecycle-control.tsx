"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { updateClientLifecycleAction } from "@/features/clients/actions/clients";

export function ClientLifecycleControl({
  clientId,
  status,
}: {
  clientId: string;
  status: string;
}) {
  const [nextStatus, setNextStatus] = useState<
    "SUSPENDED" | "EXPIRED" | "CANCELLED"
  >("SUSPENDED");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);

  async function update() {
    if (pending || reason.trim().length < 5) {
      toast.error("Add a reason of at least five characters.");
      return;
    }
    if (
      !window.confirm(
        `Change this client's status from ${status.toLowerCase()} to ${nextStatus.toLowerCase()}?`,
      )
    )
      return;
    setPending(true);
    try {
      const result = await updateClientLifecycleAction({
        clientId,
        status: nextStatus,
        reason,
      });
      if (result.kind === "success") {
        toast.success("Client status updated.");
        window.location.reload();
      } else {
        toast.error("Client status could not be updated.");
      }
    } catch {
      toast.error("Client status update failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      <label className="block space-y-1">
        <span className="text-sm font-medium">Change lifecycle status</span>
        <select
          value={nextStatus}
          onChange={(event) =>
            setNextStatus(event.target.value as typeof nextStatus)
          }
          className="border-border bg-card h-11 w-full rounded-lg border px-3 text-sm"
        >
          <option value="SUSPENDED">Suspended</option>
          <option value="EXPIRED">Expired</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-medium">Required reason</span>
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={2000}
          rows={2}
          className="border-border bg-card w-full rounded-lg border p-3 text-sm"
        />
      </label>
      <Button
        type="button"
        variant="danger"
        disabled={pending || status === "CANCELLED"}
        onClick={() => void update()}
      >
        Update lifecycle
      </Button>
    </div>
  );
}
