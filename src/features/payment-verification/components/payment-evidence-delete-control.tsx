"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deletePaymentEvidenceAction } from "@/features/payment-verification/actions/payments";

export function PaymentEvidenceDeleteControl({
  evidenceId,
}: {
  evidenceId: string;
}) {
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  async function remove() {
    if (pending || reason.trim().length < 5) {
      toast.error("Add a deletion reason of at least five characters.");
      return;
    }
    if (
      !window.confirm(
        "Permanently remove this private evidence file? This does not delete the payment or its audit history.",
      )
    )
      return;
    setPending(true);
    try {
      const result = await deletePaymentEvidenceAction({ evidenceId, reason });
      if (result.kind === "success") {
        toast.success("Evidence file deleted and its record retained.");
        window.location.reload();
      } else {
        toast.error("Evidence file could not be deleted.");
      }
    } catch {
      toast.error("Evidence deletion failed.");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="mt-2 flex flex-wrap items-end gap-2">
      <label className="min-w-48 flex-1 space-y-1">
        <span className="text-xs font-medium">Deletion reason</span>
        <input
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={2000}
          className="border-border bg-card h-10 w-full rounded-lg border px-3 text-sm"
        />
      </label>
      <Button
        type="button"
        size="sm"
        variant="danger"
        disabled={pending}
        onClick={() => void remove()}
      >
        Delete evidence
      </Button>
    </div>
  );
}
