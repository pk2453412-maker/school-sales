"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveQuotationSettingsAction } from "@/features/pricing/actions/pricing";
import type { QuotationSettings } from "@/features/pricing/pricing.service";

export function QuotationSettingsForm({
  settings,
}: {
  settings: QuotationSettings;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const result = await saveQuotationSettingsAction({
      companyName: data.get("companyName"),
      companyAddress: data.get("companyAddress"),
      companyPhone: data.get("companyPhone"),
      companyEmail: data.get("companyEmail"),
      companyWebsite: data.get("companyWebsite"),
      gstin: data.get("gstin"),
      terms: data.get("terms"),
      defaultValidityDays: data.get("defaultValidityDays"),
      shareLinkValidityDays: data.get("shareLinkValidityDays"),
      taxLabel: data.get("taxLabel"),
      taxRate: data.get("taxRate"),
      partnerDiscountsAllowed: data.get("partnerDiscountsAllowed") === "on",
      maxPartnerDiscountPercent: data.get("maxPartnerDiscountPercent"),
      partnerDiscountApprovalPercent: data.get(
        "partnerDiscountApprovalPercent",
      ),
    });
    if (result.kind === "success") {
      toast.success("Quotation settings saved.");
      router.refresh();
    } else {
      setError(
        "message" in result
          ? (result.message ?? "Check the quotation settings.")
          : result.kind === "invalid_discount_threshold"
            ? "The approval threshold cannot exceed the maximum partner discount."
            : "Unable to save quotation settings.",
      );
    }
    setPending(false);
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <Card className="space-y-4 p-4 sm:p-5">
        <div>
          <h2 className="font-semibold">Company details</h2>
          <p className="text-secondary mt-1 text-sm leading-6">
            Only verified company information will appear on quotations. Do not
            enter an unverified registration number or address.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="quote-company-name"
            name="companyName"
            label="Trading or legal name"
            value={settings.companyName}
            disabled={pending}
          />
          <Field
            id="quote-company-phone"
            name="companyPhone"
            label="Official contact phone"
            value={settings.companyPhone}
            disabled={pending}
          />
          <Field
            id="quote-company-email"
            name="companyEmail"
            label="Official contact email"
            type="email"
            value={settings.companyEmail}
            disabled={pending}
          />
          <Field
            id="quote-company-website"
            name="companyWebsite"
            label="Website (HTTPS)"
            type="url"
            value={settings.companyWebsite}
            disabled={pending}
          />
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="quote-company-address">Company address</Label>
            <Textarea
              id="quote-company-address"
              name="companyAddress"
              defaultValue={settings.companyAddress}
              maxLength={1000}
              rows={3}
              disabled={pending}
            />
          </div>
          <Field
            id="quote-gstin"
            name="gstin"
            label="GSTIN (only if registered)"
            value={settings.gstin}
            disabled={pending}
          />
        </div>
      </Card>

      <Card className="space-y-4 p-4 sm:p-5">
        <div>
          <h2 className="font-semibold">Quotation terms and validity</h2>
          <p className="text-secondary mt-1 text-sm">
            These values are copied into each quotation when it is created.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="quote-validity-days"
            name="defaultValidityDays"
            label="Default validity (days)"
            type="number"
            value={String(settings.defaultValidityDays)}
            min="1"
            max="90"
            disabled={pending}
          />
          <Field
            id="quote-share-days"
            name="shareLinkValidityDays"
            label="Secure link validity (days)"
            type="number"
            value={String(settings.shareLinkValidityDays)}
            min="1"
            max="90"
            disabled={pending}
          />
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="quote-terms">Commercial terms</Label>
            <Textarea
              id="quote-terms"
              name="terms"
              defaultValue={settings.terms}
              maxLength={10000}
              rows={6}
              disabled={pending}
              placeholder="Enter approved payment, subscription, support, and setup terms."
            />
          </div>
        </div>
      </Card>

      <Card className="space-y-4 p-4 sm:p-5">
        <div>
          <h2 className="font-semibold">Tax configuration</h2>
          <p className="text-secondary mt-1 text-sm">
            Leave the tax rate at 0 unless an applicable rate has been verified.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="quote-tax-label"
            name="taxLabel"
            label="Tax label"
            value={settings.taxLabel}
            disabled={pending}
          />
          <Field
            id="quote-tax-rate"
            name="taxRate"
            label="Tax rate (%)"
            type="number"
            value={settings.taxRate}
            min="0"
            max="100"
            step="0.01"
            disabled={pending}
          />
        </div>
      </Card>

      <Card className="space-y-4 p-4 sm:p-5">
        <div>
          <h2 className="font-semibold">Partner discount permissions</h2>
          <p className="text-secondary mt-1 text-sm">
            Discounts above the approval threshold stay in draft until an
            administrator reviews them.
          </p>
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            name="partnerDiscountsAllowed"
            defaultChecked={settings.partnerDiscountsAllowed}
            className="accent-primary size-4"
            disabled={pending}
          />
          Allow sales partners to request discounts
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="quote-discount-max"
            name="maxPartnerDiscountPercent"
            label="Maximum partner discount (%)"
            type="number"
            value={settings.maxPartnerDiscountPercent}
            min="0"
            max="100"
            step="0.01"
            disabled={pending}
          />
          <Field
            id="quote-discount-approval"
            name="partnerDiscountApprovalPercent"
            label="Admin approval required above (%)"
            type="number"
            value={settings.partnerDiscountApprovalPercent}
            min="0"
            max="100"
            step="0.01"
            disabled={pending}
          />
        </div>
      </Card>
      {error && (
        <p role="alert" className="text-danger text-sm">
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        Save quotation settings
      </Button>
    </form>
  );
}

function Field({
  id,
  name,
  label,
  value,
  type = "text",
  min,
  max,
  step,
  disabled,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  type?: string;
  min?: string;
  max?: string;
  step?: string;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={name}
        type={type}
        defaultValue={value}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
      />
    </div>
  );
}
