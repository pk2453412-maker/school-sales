"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { reviewRegistrationAction } from "@/features/registrations/actions/registrations";

export function RegistrationReviewCard({
  registration,
}: {
  registration: {
    id: string;
    registrationCode: string;
    schoolName: string;
    contactPersonName: string;
    primaryPhone: string;
    email: string | null;
    city: string;
    state: string | null;
    status: string;
    submittedAt: Date;
    allowPartialPayment: boolean;
    minimumPaymentAmount: { toString(): string } | null;
    lead: {
      id: string;
      source: string;
      assignedPartner: {
        partnerCode: string;
        user: { fullName: string };
      } | null;
    } | null;
    quotation: {
      id: string;
      quotationNumber: string;
      status: string;
      totalAmount: { toString(): string };
      currency: string;
    } | null;
    attributions: {
      id: string;
      attributionType: string;
      attributionStatus: string;
      reviewReason: string | null;
      attributedPartner: {
        partnerCode: string;
        user: { fullName: string };
      } | null;
    }[];
    payments: {
      id: string;
      paymentCode: string;
      amount: { toString(): string };
      currency: string;
      verificationStatus: string;
      paymentDate: Date;
    }[];
  };
}) {
  const [reason, setReason] = useState("");
  const [allowPartial, setAllowPartial] = useState(
    registration.allowPartialPayment,
  );
  const [minimum, setMinimum] = useState(
    registration.minimumPaymentAmount?.toString() ?? "",
  );
  const [pending, setPending] = useState(false);

  async function decide(decision: "APPROVE" | "REQUEST_CHANGES" | "REJECT") {
    if (pending) return;
    if (decision !== "APPROVE" && reason.trim().length < 5) {
      toast.error("Add a reason of at least five characters.");
      return;
    }
    if (decision === "APPROVE" && allowPartial && !minimum.trim()) {
      toast.error("Set the minimum verified payment required.");
      return;
    }
    if (
      decision !== "APPROVE" &&
      !window.confirm(
        `Confirm ${decision === "REJECT" ? "rejecting" : "requesting changes"} for ${registration.schoolName}?`,
      )
    )
      return;
    setPending(true);
    try {
      const result = await reviewRegistrationAction({
        registrationId: registration.id,
        decision,
        reason,
        allowPartialPayment: decision === "APPROVE" && allowPartial,
        minimumPaymentAmount:
          decision === "APPROVE" && allowPartial ? minimum : undefined,
      });
      if (result.kind === "success") {
        toast.success(
          `Registration ${decision.toLowerCase().replaceAll("_", " ")}.`,
        );
        window.location.reload();
      } else {
        toast.error(
          result.kind === "ownership_conflict"
            ? "Attribution must match the existing lead owner."
            : result.kind === "quotation_not_accepted"
              ? "The accepted quotation must be confirmed before approval."
              : result.kind === "attribution_conflict"
                ? "Resolve the referral ownership conflict before approval."
                : result.kind === "invalid_minimum_payment"
                  ? "Minimum payment must be positive and no greater than the agreed amount."
                  : "This registration could not be updated. Refresh and retry.",
        );
      }
    } catch {
      toast.error("Registration review failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="space-y-4 p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">{registration.schoolName}</h2>
          <p className="text-secondary mt-1 text-sm">
            {registration.registrationCode} · {registration.city}
            {registration.state ? `, ${registration.state}` : ""}
          </p>
        </div>
        <span className="bg-muted rounded-full px-3 py-1 text-xs">
          {registration.status.replaceAll("_", " ")}
        </span>
      </header>
      <div className="grid gap-2 text-sm sm:grid-cols-2">
        <p>
          <span className="text-secondary">Contact: </span>
          {registration.contactPersonName} · {registration.primaryPhone}
        </p>
        <p>
          <span className="text-secondary">Email: </span>
          {registration.email ?? "Not provided"}
        </p>
        <p>
          <span className="text-secondary">Lead source: </span>
          {registration.lead?.source ?? "Direct"}
        </p>
        <p>
          <span className="text-secondary">Lead owner: </span>
          {registration.lead?.assignedPartner
            ? `${registration.lead.assignedPartner.user.fullName} · ${registration.lead.assignedPartner.partnerCode}`
            : "Unassigned"}
        </p>
        <p>
          <span className="text-secondary">Quotation: </span>
          {registration.quotation
            ? `${registration.quotation.quotationNumber} · ${registration.quotation.totalAmount.toString()} ${registration.quotation.currency} (${registration.quotation.status.toLowerCase()})`
            : "Missing"}
        </p>
        <p>
          <span className="text-secondary">Reported payments: </span>
          {registration.payments.length
            ? registration.payments
                .map(
                  (payment) =>
                    `${payment.paymentCode}: ${payment.amount.toString()} ${payment.currency} (${payment.verificationStatus.toLowerCase()})`,
                )
                .join("; ")
            : "None"}
        </p>
      </div>
      {registration.attributions.some(
        (item) => item.attributionStatus === "CONFLICT",
      ) && (
        <div className="border-warning/30 bg-warning/5 rounded-lg border p-3 text-sm">
          Referral attribution conflict is unresolved. Resolve it in the
          conflict queue before approval.
        </div>
      )}
      <div className="space-y-3 border-t pt-4">
        <label className="block space-y-1">
          <span className="text-sm font-medium">Review note or reason</span>
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={2000}
            rows={2}
            className="border-border bg-card w-full rounded-lg border p-3 text-sm"
            placeholder="Reason for requesting corrections or rejecting"
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={allowPartial}
            onChange={(event) => setAllowPartial(event.target.checked)}
          />
          Allow an administrator-approved partial payment
        </label>
        {allowPartial && (
          <label className="block max-w-xs space-y-1">
            <span className="text-sm font-medium">
              Minimum verified payment
            </span>
            <input
              inputMode="decimal"
              value={minimum}
              onChange={(event) => setMinimum(event.target.value)}
              className="border-border bg-card h-11 w-full rounded-lg border px-3 text-sm"
              placeholder="Amount in quotation currency"
            />
          </label>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={pending}
            onClick={() => void decide("APPROVE")}
          >
            Approve registration
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => void decide("REQUEST_CHANGES")}
          >
            Request changes
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={pending}
            onClick={() => void decide("REJECT")}
          >
            Reject
          </Button>
        </div>
      </div>
    </Card>
  );
}
