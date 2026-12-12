"use client";

import { useActionState } from "react";
import { Sliders } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveAdminSystemPoliciesAction } from "@/features/settings/actions";

const PAYMENT_METHODS = [
  { key: "UPI", label: "UPI" },
  { key: "BANK_TRANSFER", label: "Bank Transfer (NEFT / IMPS / RTGS)" },
  { key: "CHEQUE", label: "Cheque" },
  { key: "CASH", label: "Cash" },
  { key: "OTHER", label: "Other Verified Reference" },
] as const;

type ActionFeedback = { error?: string; success?: string };
const INITIAL_FEEDBACK: ActionFeedback = {};

export function AdminSystemSettingsForm({
  initial,
}: {
  initial: {
    timezone: string;
    ownershipDays: number;
    attributionWindowDays: number;
    maxImportRows: number;
    maxImportFileKb: number;
    paymentInstructions: string;
    allowedPaymentMethods: string[];
  };
}) {
  const [state, action, pending] = useActionState<ActionFeedback, FormData>(
    (prev, fd) => saveAdminSystemPoliciesAction(prev, fd),
    INITIAL_FEEDBACK,
  );

  return (
    <Card className="space-y-4 p-5 sm:p-6">
      <div className="flex items-center gap-2">
        <Sliders className="text-primary size-5" />
        <div>
          <h2 className="text-base font-semibold">
            Operational Policies &amp; Limits
          </h2>
          <p className="text-secondary text-xs">
            Configure business timezone, lead reservation window, referral
            attribution, CSV limits, and school payment options.
          </p>
        </div>
      </div>

      <form action={action} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="sys-tz">Business Timezone (IANA)</Label>
            <Input
              id="sys-tz"
              name="timezone"
              defaultValue={initial.timezone}
              required
              placeholder="Asia/Kolkata"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="sys-own">Lead Ownership Reservation (Days)</Label>
            <Input
              id="sys-own"
              name="ownershipDays"
              type="number"
              min={1}
              max={365}
              defaultValue={initial.ownershipDays}
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="sys-ref">Referral Attribution Window (Days)</Label>
            <Input
              id="sys-ref"
              name="attributionWindowDays"
              type="number"
              min={1}
              max={365}
              defaultValue={initial.attributionWindowDays}
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="sys-rows">Max CSV Lead Import Rows</Label>
            <Input
              id="sys-rows"
              name="maxImportRows"
              type="number"
              min={1}
              max={2000}
              defaultValue={initial.maxImportRows}
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="sys-kb">Max CSV Import File Size (KB)</Label>
            <Input
              id="sys-kb"
              name="maxImportFileKb"
              type="number"
              min={10}
              max={5120}
              defaultValue={initial.maxImportFileKb}
              required
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Allowed School Payment Reporting Methods</Label>
          <div className="flex flex-wrap gap-4 text-xs">
            {PAYMENT_METHODS.map((m) => (
              <label key={m.key} className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  name="allowedPaymentMethods"
                  value={m.key}
                  defaultChecked={initial.allowedPaymentMethods.includes(m.key)}
                />
                <span>{m.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <Label htmlFor="sys-pay-note">
            School Payment Instructions Note (Optional)
          </Label>
          <Textarea
            id="sys-pay-note"
            name="paymentInstructions"
            rows={3}
            maxLength={2000}
            defaultValue={initial.paymentInstructions}
            placeholder="Authorized bank collection instructions displayed when collecting school subscription payments..."
          />
        </div>

        {state?.error && <p className="text-danger text-sm">{state.error}</p>}
        {state?.success && (
          <p className="text-success text-sm">{state.success}</p>
        )}

        <Button type="submit" disabled={pending}>
          {pending ? "Saving..." : "Save Operational Policies"}
        </Button>
      </form>
    </Card>
  );
}
