"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { restoreContactPermissionAction } from "@/features/leads/actions/admin-leads";

export function AdminContactPermissionControl({
  leadId,
  updatedAt,
}: {
  leadId: string;
  updatedAt: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (reason.trim().length < 10) {
      setError("Record the source of the renewed permission or lawful basis.");
      return;
    }
    setConfirm(true);
  }

  function restorePermission() {
    if (pending) return;
    setError("");
    startTransition(async () => {
      try {
        const result = await restoreContactPermissionAction({
          leadId,
          expectedUpdatedAt: updatedAt,
          reason,
          confirmed: true,
        });
        if (result.kind === "success") {
          toast.success("Contact permission restored and recorded.");
          setReason("");
          router.refresh();
          return;
        }
        setError(
          "message" in result
            ? result.message
            : result.kind === "conflict"
              ? "This lead changed or permission is already restored. Reload and verify."
              : "Unable to restore contact permission.",
        );
      } catch {
        setError("Network error. Please try again.");
      } finally {
        setConfirm(false);
      }
    });
  }

  return (
    <>
      <form onSubmit={submit} className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold">Renewed contact permission</h3>
          <p className="text-secondary mt-1 text-xs leading-5">
            Only restore contact after the school has renewed permission or
            another valid basis has been confirmed.
          </p>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`permission-reason-${leadId}`}>
            Permission source or basis
          </Label>
          <Textarea
            id={`permission-reason-${leadId}`}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            rows={2}
            disabled={pending}
            placeholder="Record how and when renewed permission was confirmed"
            required
          />
        </div>
        {error && (
          <p role="alert" className="text-danger text-sm">
            {error}
          </p>
        )}
        <Button type="submit" variant="outline" disabled={pending}>
          Restore contact permission
        </Button>
      </form>
      <ConfirmationDialog
        open={confirm}
        title="Restore outbound contact?"
        description="Confirm that renewed permission or another valid basis has been verified. This change will be recorded in the lead activity history."
        confirmLabel={pending ? "Saving…" : "Confirm and restore"}
        onClose={() => {
          if (!pending) setConfirm(false);
        }}
        onConfirm={restorePermission}
      >
        <p className="bg-muted text-secondary mt-3 rounded-lg p-3 text-sm">
          {reason.trim()}
        </p>
      </ConfirmationDialog>
    </>
  );
}
