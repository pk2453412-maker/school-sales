"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { submitReferralEnquiryAction } from "@/features/referrals/actions/referrals";

export function ReferralEnquiryForm({
  referralCode,
}: {
  referralCode: string;
}) {
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    const form = new FormData(event.currentTarget);
    const result = await submitReferralEnquiryAction({
      referralCode,
      schoolName: form.get("schoolName"),
      contactPersonName: form.get("contactPersonName"),
      primaryPhone: form.get("primaryPhone"),
      city: form.get("city"),
      email: form.get("email"),
      preferredDemoType: form.get("preferredDemoType") || undefined,
      privacyAcknowledged: form.get("privacyAcknowledged") === "on",
    });
    setPending(false);
    if (result.kind === "success") {
      setSubmitted(true);
      toast.success("Your enquiry has been received.");
    } else {
      toast.error(
        "message" in result
          ? result.message
          : result.kind === "rate_limited"
            ? "Please wait before submitting another enquiry."
            : "This referral link is unavailable. Please contact ArclivoLabs.",
      );
    }
  }

  if (submitted) {
    return (
      <div className="bg-success/10 text-success rounded-xl p-4" role="status">
        <p className="font-semibold">Thank you for contacting ArclivoLabs.</p>
        <p className="mt-1 text-sm">
          The team will review your school enquiry and follow up if it is new.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="enquiry-school">School name</Label>
          <Input
            id="enquiry-school"
            name="schoolName"
            required
            minLength={2}
            maxLength={160}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="enquiry-contact">Contact person</Label>
          <Input
            id="enquiry-contact"
            name="contactPersonName"
            required
            minLength={2}
            maxLength={100}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="enquiry-phone">Phone number</Label>
          <Input
            id="enquiry-phone"
            name="primaryPhone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            maxLength={32}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="enquiry-city">City</Label>
          <Input
            id="enquiry-city"
            name="city"
            required
            minLength={2}
            maxLength={100}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="enquiry-email">Official email (optional)</Label>
          <Input
            id="enquiry-email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="enquiry-demo">Preferred demonstration</Label>
          <select
            id="enquiry-demo"
            name="preferredDemoType"
            defaultValue=""
            className="border-border bg-card text-foreground h-11 w-full rounded-lg border px-3 text-sm"
          >
            <option value="">No preference</option>
            <option value="ONLINE_MEETING">Online meeting</option>
            <option value="SCHOOL_VISIT">School visit</option>
            <option value="PHONE_DEMO">Phone demonstration</option>
          </select>
        </div>
      </div>
      <label className="flex items-start gap-2 text-sm leading-5">
        <input
          name="privacyAcknowledged"
          type="checkbox"
          required
          className="accent-primary mt-1 size-4"
        />
        <span>
          I have read the privacy notice and agree that ArclivoLabs may use
          these details to respond to this enquiry.
        </span>
      </label>
      <Button type="submit" disabled={pending}>
        {pending ? "Submitting…" : "Request a demonstration"}
      </Button>
    </form>
  );
}
