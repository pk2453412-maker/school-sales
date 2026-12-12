"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  submitSchoolRegistrationAction,
  updateRequestedRegistrationAction,
} from "@/features/registrations/actions/registrations";

type RegistrationDefaults = {
  schoolName?: string;
  contactPersonName?: string;
  primaryPhone?: string;
  email?: string | null;
  website?: string | null;
  city?: string;
  state?: string | null;
  district?: string | null;
  address?: string | null;
  pinCode?: string | null;
  studentCount?: number | null;
  udiseCode?: string | null;
  existingSoftware?: string | null;
  requirements?: string | null;
};

const fields = [
  { name: "schoolName", label: "School name", required: true, maxLength: 160 },
  {
    name: "contactPersonName",
    label: "Contact person",
    required: true,
    maxLength: 100,
  },
  {
    name: "contactPersonRole",
    label: "Role (optional)",
    required: false,
    maxLength: 100,
  },
  {
    name: "primaryPhone",
    label: "Phone number",
    required: true,
    maxLength: 32,
    type: "tel",
  },
  {
    name: "email",
    label: "Official email (optional)",
    required: false,
    maxLength: 254,
    type: "email",
  },
  { name: "city", label: "City", required: true, maxLength: 100 },
  { name: "state", label: "State (optional)", required: false, maxLength: 100 },
  {
    name: "district",
    label: "District (optional)",
    required: false,
    maxLength: 100,
  },
  {
    name: "studentCount",
    label: "Approximate number of students (optional)",
    required: false,
    maxLength: 7,
    type: "number",
  },
  {
    name: "website",
    label: "School website (optional)",
    required: false,
    maxLength: 2048,
    type: "url",
  },
  {
    name: "udiseCode",
    label: "UDISE code (optional)",
    required: false,
    maxLength: 11,
  },
  {
    name: "existingSoftware",
    label: "Current school software (optional)",
    required: false,
    maxLength: 120,
  },
] as const;

export function SchoolRegistrationForm({
  token,
  defaults,
  updateRequested = false,
}: {
  token: string;
  defaults: RegistrationDefaults;
  updateRequested?: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const input = {
      token,
      ...Object.fromEntries(form.entries()),
      studentCount: form.get("studentCount")
        ? Number(form.get("studentCount"))
        : undefined,
      privacyAcknowledged: form.get("privacyAcknowledged") === "on",
      marketingConsent: form.get("marketingConsent") === "on",
    };
    const result = updateRequested
      ? await updateRequestedRegistrationAction(input)
      : await submitSchoolRegistrationAction(input);
    setPending(false);
    if (result.kind === "success") {
      toast.success(
        updateRequested
          ? "Registration details updated."
          : "School registration submitted.",
      );
      if (updateRequested || !("statusToken" in result)) {
        router.refresh();
        return;
      }
      const params = new URLSearchParams({
        reference: result.registrationCode,
        statusToken: result.statusToken,
      });
      router.push(`/school/registration/success?${params.toString()}`);
      return;
    }
    const message =
      "message" in result
        ? result.message
        : result.kind === "duplicate"
          ? "Our team already has a registration for these details. Please contact the school representative."
          : result.kind === "invalid_link" ||
              result.kind === "inactive_referral"
            ? "This registration link is no longer active."
            : result.kind === "rate_limited"
              ? "Please wait before trying again."
              : "We couldn't submit the registration.";
    setError(message ?? "We couldn't submit the registration.");
  }

  return (
    <Card className="p-5 sm:p-7">
      <form onSubmit={submit} className="space-y-5">
        <div>
          <h1 className="text-2xl font-semibold">
            {updateRequested ? "Update school details" : "Register your school"}
          </h1>
          <p className="text-secondary mt-2 text-sm leading-6">
            Share a few basic details so the ArclivoLabs team can review your
            request. Do not enter student records or financial credentials.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {fields.map((field) => (
            <div key={field.name} className="space-y-1.5">
              <Label htmlFor={`registration-${field.name}`}>
                {field.label}
              </Label>
              <Input
                id={`registration-${field.name}`}
                name={field.name}
                type={"type" in field ? field.type : "text"}
                inputMode={field.name === "primaryPhone" ? "tel" : undefined}
                min={field.name === "studentCount" ? 0 : undefined}
                max={field.name === "studentCount" ? 1000000 : undefined}
                defaultValue={
                  field.name === "studentCount"
                    ? (defaults.studentCount ?? "")
                    : (defaults[field.name as keyof RegistrationDefaults] ?? "")
                }
                required={field.required}
                maxLength={field.maxLength}
              />
            </div>
          ))}
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="registration-address">
              School address (optional)
            </Label>
            <Input
              id="registration-address"
              name="address"
              defaultValue={defaults.address ?? ""}
              maxLength={240}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="registration-pin">PIN code (optional)</Label>
            <Input
              id="registration-pin"
              name="pinCode"
              inputMode="numeric"
              defaultValue={defaults.pinCode ?? ""}
              maxLength={6}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="registration-requirements">
              Current requirements (optional)
            </Label>
            <Textarea
              id="registration-requirements"
              name="requirements"
              defaultValue={defaults.requirements ?? ""}
              maxLength={2000}
              rows={3}
            />
          </div>
        </div>
        <div className="space-y-3">
          <label className="flex items-start gap-2 text-sm leading-5">
            <input
              name="privacyAcknowledged"
              type="checkbox"
              required
              className="accent-primary mt-1 size-4"
            />
            <span>
              I have read the{" "}
              <Link
                className="text-primary underline"
                href="/privacy"
                target="_blank"
              >
                privacy notice
              </Link>{" "}
              and{" "}
              <Link
                className="text-primary underline"
                href="/terms"
                target="_blank"
              >
                registration terms
              </Link>
              . I agree that these school contact details may be used to review
              and respond to this registration.
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm leading-5">
            <input
              name="marketingConsent"
              type="checkbox"
              className="accent-primary mt-1 size-4"
            />
            <span>
              Optional: send me product updates and relevant announcements.
            </span>
          </label>
        </div>
        {error && (
          <p
            className="bg-danger/10 text-danger rounded-lg p-3 text-sm"
            role="alert"
          >
            {error}
          </p>
        )}
        <Button type="submit" disabled={pending}>
          {pending
            ? "Submitting…"
            : updateRequested
              ? "Submit updated details"
              : "Submit school registration"}
        </Button>
      </form>
    </Card>
  );
}
