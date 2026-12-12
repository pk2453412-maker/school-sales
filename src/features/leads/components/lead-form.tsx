"use client";

import { useEffect, useState, useTransition } from "react";
import type { InputHTMLAttributes } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Building2, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, type Path } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createCompanyLeadAction } from "@/features/leads/actions/admin-leads";
import {
  requestDuplicateReviewAction,
  createPartnerLeadAction,
  updatePartnerLeadAction,
} from "@/features/leads/actions/partner-leads";
import {
  leadFormSchema,
  type LeadFormValues,
} from "@/features/leads/lead.validation";

type FormMode = "create" | "edit" | "company";

type PartnerOption = {
  id: string;
  partnerCode: string;
  user: { fullName: string };
};

const EMPTY_VALUES: LeadFormValues = {
  schoolName: "",
  primaryPhone: "",
  city: "",
  contactPersonName: "",
  contactPersonRole: "",
  alternatePhone: "",
  email: "",
  website: "",
  schoolType: "",
  state: "",
  district: "",
  address: "",
  pinCode: "",
  udiseCode: "",
  studentCount: "",
  existingSoftware: "",
  requirements: "",
  notes: "",
  priority: "MEDIUM",
};

export function LeadForm({
  mode,
  leadId,
  expectedUpdatedAt,
  initialValues,
  partners = [],
}: {
  mode: FormMode;
  leadId?: string;
  expectedUpdatedAt?: string;
  initialValues?: Partial<LeadFormValues>;
  partners?: PartnerOption[];
}) {
  const router = useRouter();
  const [allowPossibleDuplicate, setAllowPossibleDuplicate] = useState(false);
  const [assignedPartnerId, setAssignedPartnerId] = useState("");
  const [duplicate, setDuplicate] = useState<{
    message: string;
    leadId?: string;
    leadCode?: string;
    possible?: boolean;
  } | null>(null);
  const [actionError, setActionError] = useState("");
  const [reviewReason, setReviewReason] = useState("");
  const [reviewRequestMessage, setReviewRequestMessage] = useState("");
  const [reviewPending, startReviewTransition] = useTransition();
  const form = useForm<LeadFormValues>({
    resolver: zodResolver(leadFormSchema, undefined, { raw: true }),
    defaultValues: { ...EMPTY_VALUES, ...initialValues },
  });

  useEffect(() => {
    if (!form.formState.isDirty) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [form.formState.isDirty]);

  const errorText = (name: Path<LeadFormValues>) => {
    const message = form.formState.errors[name]?.message;
    return typeof message === "string" ? message : undefined;
  };

  async function submit(values: LeadFormValues, saveAnother: boolean) {
    setActionError("");
    setReviewRequestMessage("");
    setDuplicate(null);
    setAllowPossibleDuplicate(false);
    const result =
      mode === "edit" && leadId && expectedUpdatedAt
        ? await updatePartnerLeadAction(
            leadId,
            expectedUpdatedAt,
            values,
            allowPossibleDuplicate,
          )
        : mode === "company"
          ? await createCompanyLeadAction(
              values,
              assignedPartnerId,
              allowPossibleDuplicate,
            )
          : await createPartnerLeadAction(values, allowPossibleDuplicate);

    if (result.kind === "validation_error" && "fieldErrors" in result) {
      for (const [field, messages] of Object.entries(result.fieldErrors)) {
        const message = messages?.[0];
        if (message) {
          form.setError(field as Path<LeadFormValues>, { message });
        }
      }
      setActionError("Please check the highlighted fields.");
      return;
    }

    if (result.kind === "own_duplicate") {
      setDuplicate({
        message: "This school is already in your leads.",
        leadId: result.leadId,
        leadCode: result.leadCode,
      });
      return;
    }
    if (result.kind === "confirmed_duplicate") {
      setDuplicate({
        message: "This school is already registered in the sales network.",
      });
      return;
    }
    if (result.kind === "possible_duplicate") {
      setDuplicate({
        message:
          "This may be an existing school record. Confirm this is a separate campus before continuing.",
        leadId: result.ownLead?.leadId,
        leadCode: result.ownLead?.leadCode,
        possible: true,
      });
      return;
    }
    if (result.kind === "invalid_assignment") {
      setActionError(
        "Select an active sales partner or leave the lead unassigned.",
      );
      return;
    }
    if (result.kind === "conflict") {
      setActionError(
        "This lead changed while you were editing it. Reload and try again.",
      );
      return;
    }
    if (result.kind !== "success") {
      setActionError(
        "message" in result
          ? result.message
          : "We couldn't save the school. Please try again.",
      );
      return;
    }

    toast.success(
      mode === "edit" ? "School details updated." : "School lead added.",
    );
    if (saveAnother) {
      form.reset(EMPTY_VALUES);
      setAssignedPartnerId("");
      return;
    }
    router.push(
      mode === "company"
        ? `/admin/leads/${result.leadId}`
        : `/partner/leads/${result.leadId}`,
    );
    router.refresh();
  }

  function requestReview() {
    if (!duplicate || mode === "company") return;
    if (reviewReason.trim().length < 5) {
      setActionError(
        "Enter a short reason of at least 5 characters to request review.",
      );
      return;
    }
    setActionError("");
    startReviewTransition(async () => {
      try {
        const result = await requestDuplicateReviewAction(
          form.getValues(),
          reviewReason,
        );
        if (
          result.kind === "requested" ||
          result.kind === "already_requested"
        ) {
          setReviewRequestMessage(
            "Administrator review requested. You can continue adding school details after the review.",
          );
          toast.success("Review request sent to an administrator.");
        } else if (result.kind === "own_duplicate") {
          setDuplicate({
            message: "This school is already in your leads.",
            leadId: result.leadId,
            leadCode: result.leadCode,
          });
        } else {
          setActionError(
            "message" in result
              ? result.message
              : result.kind === "no_duplicate"
                ? "No existing match was found. Try saving this school again."
                : "We couldn't send the review request.",
          );
        }
      } catch {
        setActionError("Network error. Please try the review request again.");
      }
    });
  }

  const fields: {
    name: Path<LeadFormValues>;
    label: string;
    type?: InputHTMLAttributes<HTMLInputElement>["type"];
    inputMode?: InputHTMLAttributes<HTMLInputElement>["inputMode"];
    placeholder?: string;
    required?: boolean;
    autoComplete?: string;
  }[] = [
    {
      name: "schoolName",
      label: "School name",
      placeholder: "e.g. Green Valley Public School",
      required: true,
    },
    {
      name: "primaryPhone",
      label: "School mobile number",
      type: "tel",
      inputMode: "tel",
      placeholder: "10-digit mobile or landline",
      required: true,
    },
    { name: "city", label: "City", placeholder: "e.g. Pune", required: true },
    {
      name: "contactPersonName",
      label: "Contact person",
      placeholder: "Principal or school administrator",
      autoComplete: "name",
    },
    {
      name: "contactPersonRole",
      label: "Designation",
      placeholder: "e.g. Principal",
    },
    {
      name: "alternatePhone",
      label: "Alternate mobile number",
      type: "tel",
      inputMode: "tel",
    },
    { name: "email", label: "Email", type: "email", autoComplete: "email" },
    {
      name: "website",
      label: "School website",
      placeholder: "school.edu.in",
      inputMode: "url",
    },
    { name: "state", label: "State" },
    { name: "district", label: "District" },
    {
      name: "pinCode",
      label: "PIN code",
      inputMode: "numeric",
      autoComplete: "postal-code",
    },
    { name: "udiseCode", label: "UDISE code", inputMode: "numeric" },
    {
      name: "studentCount",
      label: "Number of students",
      type: "number",
      inputMode: "numeric",
    },
    { name: "existingSoftware", label: "Current school software" },
  ];

  function renderInputField(field: (typeof fields)[number]) {
    const error = errorText(field.name);
    return (
      <div key={field.name} className="grid gap-1.5">
        <Label htmlFor={field.name}>
          {field.label}
          {field.required && (
            <span aria-hidden="true" className="text-danger">
              {" "}
              *
            </span>
          )}
        </Label>
        <Input
          id={field.name}
          type={field.type ?? "text"}
          inputMode={field.inputMode}
          placeholder={field.placeholder}
          autoComplete={field.autoComplete}
          maxLength={field.name === "schoolName" ? 160 : undefined}
          aria-required={field.required || undefined}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${field.name}-error` : undefined}
          {...form.register(field.name)}
        />
        {error && (
          <p id={`${field.name}-error`} className="text-danger text-xs">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <form
      className="space-y-5"
      onSubmit={form.handleSubmit((values) => submit(values, false))}
      noValidate
    >
      {mode === "company" && (
        <div className="grid gap-1.5">
          <Label htmlFor="assignedPartner">Assign to partner (optional)</Label>
          <Select
            id="assignedPartner"
            value={assignedPartnerId}
            onChange={(event) => setAssignedPartnerId(event.target.value)}
          >
            <option value="">Leave unassigned</option>
            {partners.map((partner) => (
              <option key={partner.id} value={partner.id}>
                {partner.user.fullName} · {partner.partnerCode}
              </option>
            ))}
          </Select>
          <p className="text-secondary text-xs">
            Only active sales partners are listed.
          </p>
        </div>
      )}

      <Card className="space-y-4 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
            <Building2 className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-semibold">School basics</h2>
            <p className="text-secondary mt-1 text-sm">
              Just three details are required. You can add the rest later.
            </p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.slice(0, 3).map(renderInputField)}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="priority">Priority (optional)</Label>
          <Select id="priority" {...form.register("priority")}>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
          </Select>
        </div>
      </Card>

      <details className="group border-border bg-card rounded-xl border">
        <summary className="cursor-pointer list-none p-4 font-medium marker:hidden">
          <span className="flex items-center justify-between gap-3">
            Additional details{" "}
            <span className="text-secondary text-sm font-normal">Optional</span>
          </span>
        </summary>
        <div className="border-border grid gap-4 border-t p-4 sm:grid-cols-2 sm:p-5">
          {fields.slice(3).map(renderInputField)}
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="address">School address</Label>
            <Textarea
              id="address"
              maxLength={240}
              aria-invalid={Boolean(errorText("address"))}
              aria-describedby={
                errorText("address") ? "address-error" : undefined
              }
              {...form.register("address")}
            />
            {errorText("address") && (
              <p id="address-error" className="text-danger text-xs">
                {errorText("address")}
              </p>
            )}
          </div>
          {(
            [
              ["requirements", "Requirements", 2000],
              ["notes", "Notes", 2000],
            ] as const
          ).map(([name, label, maxLength]) => (
            <div key={name} className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor={name}>{label}</Label>
              <Textarea
                id={name}
                maxLength={maxLength}
                aria-invalid={Boolean(errorText(name))}
                aria-describedby={errorText(name) ? `${name}-error` : undefined}
                {...form.register(name)}
              />
              {errorText(name) && (
                <p id={`${name}-error`} className="text-danger text-xs">
                  {errorText(name)}
                </p>
              )}
            </div>
          ))}
        </div>
      </details>

      {duplicate && (
        <div
          role="alert"
          className={`rounded-lg border p-4 ${duplicate.possible ? "border-warning/40 bg-warning/5" : "border-border bg-muted/40"}`}
        >
          <div className="flex items-start gap-2">
            <AlertCircle
              className="text-warning mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-sm font-medium">{duplicate.message}</p>
              {duplicate.leadId && (
                <Link
                  href={`/partner/leads/${duplicate.leadId}`}
                  className="text-primary mt-1 inline-block text-sm underline"
                >
                  {duplicate.leadCode
                    ? `Open ${duplicate.leadCode}`
                    : "Open existing lead"}
                </Link>
              )}
              {duplicate.possible && (
                <label className="mt-3 flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={allowPossibleDuplicate}
                    onChange={(event) =>
                      setAllowPossibleDuplicate(event.target.checked)
                    }
                    className="accent-primary mt-1 size-4"
                  />
                  I verified this is a separate school campus.
                </label>
              )}
              {mode !== "company" && (
                <div className="border-border mt-4 space-y-2 border-t pt-3">
                  <label
                    htmlFor="duplicate-review-reason"
                    className="grid gap-1.5 text-sm font-medium"
                  >
                    Request administrator review
                    <Textarea
                      id="duplicate-review-reason"
                      value={reviewReason}
                      onChange={(event) => setReviewReason(event.target.value)}
                      maxLength={500}
                      rows={2}
                      placeholder="Explain why this may be a separate school campus"
                      disabled={reviewPending}
                    />
                  </label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={reviewPending}
                    onClick={requestReview}
                  >
                    {reviewPending && (
                      <LoaderCircle
                        className="size-4 animate-spin"
                        aria-hidden="true"
                      />
                    )}
                    Send review request
                  </Button>
                  {reviewRequestMessage && (
                    <p role="status" className="text-success text-sm">
                      {reviewRequestMessage}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {actionError && (
        <p
          role="alert"
          className="bg-danger/10 text-danger rounded-lg p-3 text-sm"
        >
          {actionError}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        {mode !== "edit" && (
          <Button
            type="button"
            variant="outline"
            disabled={form.formState.isSubmitting}
            onClick={form.handleSubmit((values) => submit(values, true))}
          >
            Save and add another
          </Button>
        )}
        <Button
          type="submit"
          disabled={
            form.formState.isSubmitting ||
            (duplicate?.possible === true && !allowPossibleDuplicate)
          }
        >
          {form.formState.isSubmitting ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : null}
          {form.formState.isSubmitting
            ? "Saving..."
            : mode === "edit"
              ? "Save changes"
              : mode === "company"
                ? "Add company lead"
                : "Add school"}
        </Button>
      </div>

      {form.formState.isDirty && (
        <p className="text-secondary text-right text-xs" aria-live="polite">
          Unsaved changes
        </p>
      )}
      <p className="sr-only" aria-live="polite">
        {form.formState.isSubmitting ? "Saving school lead" : ""}
      </p>
    </form>
  );
}
