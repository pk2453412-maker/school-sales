"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { convertRegistrationAction } from "@/features/clients/actions/clients";

export function RegistrationConversionQueue({
  registration,
}: {
  registration: {
    id: string;
    registrationCode: string;
    schoolName: string;
    city: string;
    status: string;
    lead: {
      id: string;
      status: string;
      source: string;
      assignedPartner: {
        partnerCode: string;
        user: { fullName: string };
      } | null;
    } | null;
    quotation: {
      quotationNumber: string;
      status: string;
      totalAmount: { toString(): string };
      currency: string;
    } | null;
    payments: { amount: { toString(): string } }[];
    allowPartialPayment: boolean;
    minimumPaymentAmount: { toString(): string } | null;
  };
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const total = Number(registration.quotation?.totalAmount.toString() ?? 0);
  const received = registration.payments.reduce(
    (sum, payment) => sum + Number(payment.amount.toString()),
    0,
  );
  const required =
    registration.allowPartialPayment && registration.minimumPaymentAmount
      ? Number(registration.minimumPaymentAmount.toString())
      : total;
  const eligible =
    registration.quotation?.status === "ACCEPTED" &&
    registration.lead?.status !== "CLOSED_LOST" &&
    Boolean(registration.lead?.assignedPartner) &&
    received >= required;

  async function convert() {
    if (pending || !eligible) return;
    if (
      !window.confirm(
        `Convert ${registration.schoolName} into a client? This will close the lead and create its subscription and onboarding record.`,
      )
    )
      return;
    setPending(true);
    try {
      const result = await convertRegistrationAction({
        registrationId: registration.id,
      });
      if (result.kind === "success" || result.kind === "already_converted") {
        toast.success(
          result.kind === "success"
            ? `Client ${result.clientCode} created.`
            : `Client ${result.clientCode} already exists.`,
        );
        router.push(`/admin/clients/${result.clientId}`);
        router.refresh();
      } else {
        toast.error(
          result.kind === "verified_payment_required"
            ? "The approved minimum must be met by verified payments."
            : result.kind === "ownership_or_quotation_invalid"
              ? "Lead ownership or accepted quotation changed; review the registration."
              : "This registration is not ready to convert.",
        );
      }
    } catch {
      toast.error("Client conversion failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h3 className="font-semibold">{registration.schoolName}</h3>
        <p className="text-secondary mt-1 text-sm">
          {registration.registrationCode} · {registration.city} ·{" "}
          {registration.lead?.assignedPartner?.user.fullName ?? "No lead owner"}
        </p>
        <p className="mt-2 text-sm">
          Quotation {registration.quotation?.quotationNumber ?? "missing"} ·
          Verified {received.toLocaleString("en-IN")}{" "}
          {registration.quotation?.currency}
          {` / ${required.toLocaleString("en-IN")} required`}
        </p>
        {!eligible && (
          <p className="text-secondary mt-1 text-xs">
            Conversion remains blocked until accepted terms, ownership, and
            verified payment requirements are satisfied.
          </p>
        )}
      </div>
      <Button
        type="button"
        disabled={!eligible || pending}
        onClick={() => void convert()}
      >
        {pending ? "Converting…" : "Convert to client"}
      </Button>
    </Card>
  );
}
