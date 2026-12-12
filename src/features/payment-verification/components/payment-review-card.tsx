"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { reviewPaymentAction } from "@/features/payment-verification/actions/payments";
import { PaymentEvidenceDeleteControl } from "@/features/payment-verification/components/payment-evidence-delete-control";

export function PaymentReviewCard({
  payment,
}: {
  payment: {
    id: string;
    paymentCode: string;
    amount: { toString(): string };
    currency: string;
    paymentMethod: string;
    transactionReference: string | null;
    paymentDate: Date;
    verificationStatus: string;
    createdAt: Date;
    registration: {
      id: string;
      registrationCode: string;
      schoolName: string;
      city: string;
      attributedPartner: {
        partnerCode: string;
        user: { fullName: string };
      } | null;
    };
    quotation: {
      quotationNumber: string;
      totalAmount: { toString(): string };
      currency: string;
    };
    evidence: {
      id: string;
      originalFileName: string;
      mimeType: string;
      fileSize: number;
    }[];
    activities: { action: string; notes: string | null; createdAt: Date }[];
  };
}) {
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);

  async function review(decision: "UNDER_REVIEW" | "VERIFY" | "REJECT") {
    if (pending || note.trim().length < 5) {
      toast.error("Add a verification note of at least five characters.");
      return;
    }
    if (decision === "VERIFY" && !confirmed) {
      toast.error("Confirm the funds were independently received.");
      return;
    }
    if (
      decision !== "UNDER_REVIEW" &&
      !window.confirm(
        `Confirm ${decision === "VERIFY" ? "verifying" : "rejecting"} ${payment.paymentCode}?`,
      )
    )
      return;
    setPending(true);
    try {
      const result = await reviewPaymentAction({
        paymentId: payment.id,
        decision,
        note,
        confirmedFundsReceived: decision === "VERIFY" && confirmed,
      });
      if (result.kind === "success") {
        toast.success(`Payment ${decision.toLowerCase()}.`);
        window.location.reload();
      } else {
        toast.error(
          result.kind === "funds_confirmation_required"
            ? "Confirm receipt in authorized financial records."
            : result.kind === "amount_exceeds_balance"
              ? "Verification would exceed the accepted quotation amount."
              : "Payment could not be updated. Refresh and retry.",
        );
      }
    } catch {
      toast.error("Payment review failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="space-y-4 p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">{payment.registration.schoolName}</h2>
          <p className="text-secondary mt-1 text-sm">
            {payment.paymentCode} · {payment.registration.registrationCode} ·{" "}
            {payment.registration.city}
          </p>
        </div>
        <span className="bg-muted rounded-full px-3 py-1 text-xs">
          {payment.verificationStatus.replaceAll("_", " ")}
        </span>
      </header>
      <div className="grid gap-2 text-sm sm:grid-cols-2">
        <p>
          <span className="text-secondary">Reported amount: </span>
          {payment.amount.toString()} {payment.currency}
        </p>
        <p>
          <span className="text-secondary">Method: </span>
          {payment.paymentMethod.replaceAll("_", " ")}
        </p>
        <p>
          <span className="text-secondary">Date: </span>
          {payment.paymentDate.toLocaleDateString("en-IN")}
        </p>
        <p>
          <span className="text-secondary">Reference: </span>
          {payment.transactionReference ?? "Not provided"}
        </p>
        <p>
          <span className="text-secondary">Quotation: </span>
          {payment.quotation.quotationNumber} ·{" "}
          {payment.quotation.totalAmount.toString()}{" "}
          {payment.quotation.currency}
        </p>
        <p>
          <span className="text-secondary">Sales partner: </span>
          {payment.registration.attributedPartner
            ? `${payment.registration.attributedPartner.user.fullName} · ${payment.registration.attributedPartner.partnerCode}`
            : "Not attributed"}
        </p>
      </div>
      <p className="border-warning/30 bg-warning/5 rounded-lg border p-3 text-sm">
        Uploaded screenshots or receipts are supporting evidence only. Verify
        receipt independently using authorized financial records.
      </p>
      {payment.evidence.length > 0 && (
        <div className="flex flex-wrap gap-3 text-sm">
          {payment.evidence.map((file) => (
            <div key={file.id}>
              <a
                className="text-primary underline"
                href={`/api/payments/evidence/${file.id}`}
                target="_blank"
                rel="noreferrer"
              >
                View evidence: {file.originalFileName} (
                {Math.ceil(file.fileSize / 1024)} KB)
              </a>
              <PaymentEvidenceDeleteControl evidenceId={file.id} />
            </div>
          ))}
        </div>
      )}
      <label className="block space-y-1">
        <span className="text-sm font-medium">Verification note</span>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={2000}
          rows={2}
          className="border-border bg-card w-full rounded-lg border p-3 text-sm"
          placeholder="Record the verification source or reason"
        />
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
          className="mt-1"
        />
        I independently verified that funds were received in authorized company
        financial records.
      </label>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={pending}
          onClick={() => void review("UNDER_REVIEW")}
        >
          Keep under review
        </Button>
        <Button
          type="button"
          disabled={pending || !confirmed}
          onClick={() => void review("VERIFY")}
        >
          Verify funds received
        </Button>
        <Button
          type="button"
          variant="danger"
          disabled={pending}
          onClick={() => void review("REJECT")}
        >
          Reject report
        </Button>
      </div>
    </Card>
  );
}
