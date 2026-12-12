"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { CheckCircle2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { submitWebsiteEnquiryAction } from "@/features/referrals/actions/referrals";

export function PublicSchoolEnquiryForm() {
  const [enquiryKind, setEnquiryKind] = useState<"DEMO_REQUEST" | "ENQUIRY">(
    "DEMO_REQUEST",
  );
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    const form = new FormData(event.currentTarget);
    const result = await submitWebsiteEnquiryAction({
      enquiryKind,
      schoolName: form.get("schoolName"),
      contactPersonName: form.get("contactPersonName"),
      primaryPhone: form.get("primaryPhone"),
      city: form.get("city"),
      email: form.get("email") || undefined,
      preferredDemoType:
        enquiryKind === "DEMO_REQUEST"
          ? form.get("preferredDemoType") || "ONLINE_MEETING"
          : undefined,
      notes: form.get("notes") || undefined,
      privacyAcknowledged: form.get("privacyAcknowledged") === "on",
    });
    setPending(false);
    if (result.kind === "success") {
      setSubmitted(true);
      toast.success("Thank you. Your school request has been submitted.");
    } else if (result.kind === "rate_limited") {
      toast.error(
        "Too many requests. Please wait a few minutes and try again.",
      );
    } else {
      toast.error(
        "message" in result
          ? result.message
          : "Unable to submit request right now.",
      );
    }
  }

  if (submitted) {
    return (
      <div
        role="status"
        className="border-success/30 bg-success/10 rounded-xl border p-5"
      >
        <div className="flex items-start gap-3">
          <CheckCircle2 className="text-success mt-0.5 size-5 shrink-0" />
          <div className="space-y-1">
            <h3 className="text-foreground font-semibold">Request received</h3>
            <p className="text-secondary text-sm leading-relaxed">
              The ArclivoLabs team will review your request and contact your
              nominated school representative.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => setSubmitted(false)}
            >
              Submit another request
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div
        role="tablist"
        aria-label="Request type"
        className="border-border bg-muted/50 grid grid-cols-2 gap-1 rounded-xl border p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={enquiryKind === "DEMO_REQUEST"}
          onClick={() => setEnquiryKind("DEMO_REQUEST")}
          className={`min-h-10 rounded-lg px-3 text-sm font-medium transition-colors ${
            enquiryKind === "DEMO_REQUEST"
              ? "bg-card text-foreground shadow-sm"
              : "text-secondary hover:text-foreground"
          }`}
        >
          Request a Demo
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={enquiryKind === "ENQUIRY"}
          onClick={() => setEnquiryKind("ENQUIRY")}
          className={`min-h-10 rounded-lg px-3 text-sm font-medium transition-colors ${
            enquiryKind === "ENQUIRY"
              ? "bg-card text-foreground shadow-sm"
              : "text-secondary hover:text-foreground"
          }`}
        >
          School Enquiry
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="public-school-name">School Name</Label>
          <Input
            id="public-school-name"
            name="schoolName"
            placeholder="e.g. St. Xavier High School"
            required
            minLength={2}
            maxLength={160}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="public-contact-name">Contact Person</Label>
          <Input
            id="public-contact-name"
            name="contactPersonName"
            placeholder="Principal / Coordinator name"
            required
            minLength={2}
            maxLength={100}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="public-phone">Phone Number</Label>
          <Input
            id="public-phone"
            name="primaryPhone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="10-digit Indian mobile"
            required
            maxLength={32}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="public-city">City</Label>
          <Input
            id="public-city"
            name="city"
            placeholder="City or Town"
            required
            minLength={2}
            maxLength={100}
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="public-email">Email (Optional)</Label>
          <Input
            id="public-email"
            name="email"
            type="email"
            placeholder="school@example.edu.in"
            maxLength={254}
          />
        </div>
        {enquiryKind === "DEMO_REQUEST" && (
          <div className="space-y-1.5">
            <Label htmlFor="public-demo-type">Preferred Demo Format</Label>
            <Select
              id="public-demo-type"
              name="preferredDemoType"
              defaultValue="ONLINE_MEETING"
            >
              <option value="ONLINE_MEETING">Online Walkthrough</option>
              <option value="PHONE_DEMO">Phone Discussion</option>
              <option value="SCHOOL_VISIT">On-Campus Visit</option>
            </Select>
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="public-notes">
          Requirements or Preferred Timing (Optional)
        </Label>
        <Textarea
          id="public-notes"
          name="notes"
          rows={3}
          maxLength={500}
          placeholder="Approximate student strength or modules of interest"
        />
      </div>

      <label className="flex items-start gap-2.5 text-xs leading-5">
        <input
          type="checkbox"
          name="privacyAcknowledged"
          required
          className="border-border text-primary mt-0.5 size-4 rounded"
        />
        <span className="text-secondary">
          I agree to the{" "}
          <Link href="/privacy" className="text-primary underline">
            Privacy Notice
          </Link>{" "}
          and{" "}
          <Link href="/terms" className="text-primary underline">
            Application & Registration Terms
          </Link>
          . Please do not enter student personal records or banking PINs/OTPs.
        </span>
      </label>

      <Button type="submit" disabled={pending} className="w-full gap-2">
        <Send className="size-4" />
        {pending
          ? "Submitting..."
          : enquiryKind === "DEMO_REQUEST"
            ? "Request ERP Demonstration"
            : "Submit School Enquiry"}
      </Button>
    </form>
  );
}
