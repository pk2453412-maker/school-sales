"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  reportPaymentAction,
  reportSchoolPaymentAction,
} from "@/features/payment-verification/actions/payments";

export function PaymentReportForm({
  registrationId,
  statusToken,
  quotationNumber,
  totalAmount,
  currency,
}: {
  registrationId?: string;
  statusToken?: string;
  quotationNumber: string;
  totalAmount: string;
  currency: string;
}) {
  const [pending, setPending] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    crypto.randomUUID(),
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    setPending(true);
    try {
      const data = new FormData(form);
      data.set("idempotencyKey", idempotencyKey);
      const result = statusToken
        ? await reportSchoolPaymentAction(data)
        : await reportPaymentAction(data);
      if (result.kind === "success" || result.kind === "duplicate_submission") {
        toast.success(
          result.kind === "success"
            ? "Payment report submitted for administrator verification."
            : "This payment report was already submitted.",
        );
        form.reset();
        setIdempotencyKey(crypto.randomUUID());
      } else {
        toast.error(
          result.kind === "validation_error" && "message" in result
            ? result.message
            : result.kind === "amount_exceeds_balance"
              ? "Reported payments exceed the quotation balance."
              : result.kind === "payment_method_unavailable"
                ? "This payment method is not enabled by the administrator."
                : result.kind === "duplicate_reference"
                  ? "That transaction reference is already recorded."
                  : "Payment report could not be submitted. Check details and retry.",
        );
      }
    } catch {
      toast.error("Payment report could not be submitted.");
    } finally {
      setPending(false);
    }
  }

  return (
    <details className="border-border rounded-lg border p-4">
      <summary className="cursor-pointer font-medium">Report a payment</summary>
      <p className="text-secondary mt-2 text-sm">
        Quotation {quotationNumber}: {totalAmount} {currency}. Your report will
        not be treated as verified revenue. Do not enter a UPI PIN, OTP,
        password, CVV or bank login.
      </p>
      <form
        className="mt-4 grid gap-3 sm:grid-cols-2"
        onSubmit={(event) => void submit(event)}
      >
        {statusToken ? (
          <input type="hidden" name="token" value={statusToken} />
        ) : registrationId ? (
          <input type="hidden" name="registrationId" value={registrationId} />
        ) : null}
        <label className="space-y-1">
          <span className="text-sm font-medium">Amount paid</span>
          <input
            required
            name="amount"
            inputMode="decimal"
            pattern="^\d{1,10}(?:\.\d{1,2})?$"
            className="border-border bg-card h-11 w-full rounded-lg border px-3 text-sm"
          />
        </label>
        <label className="space-y-1">
          <span className="text-sm font-medium">Payment date</span>
          <input
            required
            name="paymentDate"
            type="date"
            max={new Date().toISOString().slice(0, 10)}
            defaultValue={new Date().toISOString().slice(0, 10)}
            className="border-border bg-card h-11 w-full rounded-lg border px-3 text-sm"
          />
        </label>
        <label className="space-y-1">
          <span className="text-sm font-medium">Payment method</span>
          <select
            required
            name="paymentMethod"
            defaultValue="UPI"
            className="border-border bg-card h-11 w-full rounded-lg border px-3 text-sm"
          >
            <option value="UPI">UPI</option>
            <option value="BANK_TRANSFER">Bank transfer</option>
            <option value="CHEQUE">Cheque</option>
            <option value="OTHER">Other</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-sm font-medium">Transaction reference</span>
          <input
            name="transactionReference"
            maxLength={120}
            className="border-border bg-card h-11 w-full rounded-lg border px-3 text-sm"
          />
        </label>
        <label className="space-y-1 sm:col-span-2">
          <span className="text-sm font-medium">
            Receipt or screenshot (optional, JPG/PNG/PDF, max 5 MB)
          </span>
          <input
            name="evidence"
            type="file"
            accept="image/jpeg,image/png,application/pdf"
            className="border-border bg-card min-h-11 w-full rounded-lg border p-2 text-sm"
          />
        </label>
        <label className="space-y-1 sm:col-span-2">
          <span className="text-sm font-medium">Note (optional)</span>
          <textarea
            name="note"
            maxLength={1000}
            rows={2}
            className="border-border bg-card w-full rounded-lg border p-3 text-sm"
          />
        </label>
        <Button type="submit" disabled={pending} className="sm:col-span-2">
          {pending ? "Submitting…" : "Submit payment report"}
        </Button>
      </form>
    </details>
  );
}
