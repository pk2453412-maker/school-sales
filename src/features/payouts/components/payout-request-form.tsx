"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createPartnerPayoutRequestAction } from "@/features/payouts/actions/payouts";

type AccountOption = {
  id: string;
  bankName: string;
  maskedAccountNumber: string;
  ifscCode: string;
  verificationStatus: string;
};

const initialState: { error?: string; success?: string } = {};

export function PayoutRequestForm({
  availableBalance,
  minimumAmount,
  requireVerified,
  accounts,
}: {
  availableBalance: string;
  minimumAmount: string;
  requireVerified: boolean;
  accounts: AccountOption[];
}) {
  const [state, action, pending] = useActionState(
    createPartnerPayoutRequestAction,
    initialState,
  );
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random()}`,
  );

  const eligibleAccounts = requireVerified
    ? accounts.filter((a) => a.verificationStatus === "VERIFIED")
    : accounts.filter((a) => a.verificationStatus !== "REJECTED");

  const hasBalance = Number(availableBalance) >= Number(minimumAmount);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="payoutAccountId">Payout bank / UPI account</Label>
          <select
            id="payoutAccountId"
            name="payoutAccountId"
            required
            disabled={!eligibleAccounts.length}
            className="border-border bg-card h-11 w-full rounded-lg border px-3 text-sm"
          >
            {eligibleAccounts.length ? (
              eligibleAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.bankName} ({acc.maskedAccountNumber} · {acc.ifscCode})
                </option>
              ))
            ) : (
              <option value="">No verified payout account available</option>
            )}
          </select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="requestedAmount">Requested amount (INR)</Label>
          <Input
            id="requestedAmount"
            name="requestedAmount"
            type="number"
            step="0.01"
            min={minimumAmount}
            max={availableBalance}
            defaultValue={hasBalance ? availableBalance : ""}
            placeholder={`Minimum ₹${minimumAmount}`}
            required
          />
        </div>
      </div>

      {state.error && (
        <p role="alert" className="text-danger text-sm">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="text-success text-sm font-medium">
          {state.success}
        </p>
      )}

      <Button
        type="submit"
        disabled={pending || !eligibleAccounts.length || !hasBalance}
      >
        {pending ? "Submitting request..." : "Request Payout"}
      </Button>
    </form>
  );
}
