"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { reversePaymentAction } from "@/features/payment-verification/actions/payments";

export function PaymentReversalControl({
  paymentId,
  paymentCode,
}: {
  paymentId: string;
  paymentCode: string;
}) {
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  async function reverse() {
    if (pending || reason.trim().length < 5) {
      toast.error("Add a reversal reason of at least five characters.");
      return;
    }
    if (
      !window.confirm(
        `Record a reversal for ${paymentCode}? This preserves the original payment record.`,
      )
    )
      return;
    setPending(true);
    try {
      const result = await reversePaymentAction({ paymentId, reason });
      if (result.kind === "success") {
        toast.success(`Reversal ${result.reversalCode} recorded.`);
        window.location.reload();
      } else {
        toast.error("This payment cannot be reversed or was already reversed.");
      }
    } catch {
      toast.error("Payment reversal failed.");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="mt-3 flex flex-wrap items-end gap-2">
      <label className="min-w-52 flex-1 space-y-1">
        <span className="text-xs font-medium">Reversal reason</span>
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
        onClick={() => void reverse()}
      >
        Record reversal
      </Button>
    </div>
  );
}
