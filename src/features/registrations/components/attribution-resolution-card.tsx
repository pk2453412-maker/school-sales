"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { resolveRegistrationAttributionAction } from "@/features/registrations/actions/registrations";

export function AttributionResolutionCard({
  candidate,
}: {
  candidate: {
    id: string;
    registrationId: string;
    attributionType: string;
    registration: {
      registrationCode: string;
      schoolName: string;
      city: string;
      status: string;
    };
    lead: {
      leadCode: string;
      source: string;
      assignedPartner: {
        id: string;
        partnerCode: string;
        user: { fullName: string };
      } | null;
    } | null;
    attributedPartner: {
      id: string;
      partnerCode: string;
      user: { fullName: string };
    } | null;
  };
}) {
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  async function resolve() {
    if (reason.trim().length < 5 || pending) {
      toast.error("A reason of at least five characters is required.");
      return;
    }
    const owner = candidate.lead?.assignedPartner;
    if (
      !window.confirm(
        owner
          ? `Resolve attribution to the existing owner ${owner.partnerCode}?`
          : "Reject the partner claim and leave the registration without an owner?",
      )
    )
      return;
    setPending(true);
    try {
      const result = await resolveRegistrationAttributionAction({
        attributionId: candidate.id,
        chosenPartnerId: owner?.id ?? null,
        reason,
      });
      if (result.kind === "success") {
        toast.success("Referral conflict resolved.");
        window.location.reload();
      } else {
        toast.error(
          result.kind === "ownership_must_be_preserved"
            ? "Choose the current lead owner."
            : "Couldn't resolve this attribution.",
        );
      }
    } catch {
      toast.error("Attribution resolution failed.");
    } finally {
      setPending(false);
    }
  }
  return (
    <Card className="space-y-3 p-4">
      <div>
        <h3 className="font-medium">{candidate.registration.schoolName}</h3>
        <p className="text-secondary mt-1 text-sm">
          {candidate.registration.registrationCode} ·{" "}
          {candidate.registration.city} · Lead{" "}
          {candidate.lead?.leadCode ?? "missing"}
        </p>
        <p className="mt-2 text-sm">
          Claimed: {candidate.attributedPartner?.user.fullName ?? "No partner"}{" "}
          · Existing owner:{" "}
          {candidate.lead?.assignedPartner?.user.fullName ?? "No owner"}
        </p>
      </div>
      <label className="block space-y-1">
        <span className="text-sm font-medium">Resolution reason</span>
        <input
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={2000}
          className="border-border bg-card h-11 w-full rounded-lg border px-3 text-sm"
        />
      </label>
      <Button type="button" disabled={pending} onClick={() => void resolve()}>
        {candidate.lead?.assignedPartner
          ? "Preserve existing lead owner"
          : "Reject claim and leave unassigned"}
      </Button>
    </Card>
  );
}
