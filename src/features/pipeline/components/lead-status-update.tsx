"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { LeadStatus } from "@prisma/client";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Select } from "@/components/ui/select";
import { LEAD_STATUS_LABELS } from "@/features/leads/lead.constants";
import { updatePartnerLeadStatusAction } from "@/features/leads/actions/partner-leads";
import { getPartnerLeadTransitions } from "@/features/pipeline/pipeline.rules";

export function LeadStatusUpdate({
  leadId,
  status,
  updatedAt,
}: {
  leadId: string;
  status: LeadStatus;
  updatedAt: Date;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<LeadStatus>(status);
  const [confirmClose, setConfirmClose] = useState(false);
  const [error, setError] = useState("");
  const available = getPartnerLeadTransitions(status);

  function apply(nextStatus: LeadStatus) {
    setError("");
    startTransition(async () => {
      try {
        const result = await updatePartnerLeadStatusAction({
          leadId,
          status: nextStatus,
          expectedUpdatedAt: updatedAt.toISOString(),
        });
        if (result.kind === "success") {
          toast.success("Pipeline stage updated.");
          setSelected(nextStatus);
          router.refresh();
          return;
        }
        setSelected(status);
        setError(
          result.kind === "invalid_transition"
            ? "That stage change is not allowed."
            : result.kind === "conflict"
              ? "This lead changed. Reload and try again."
              : "Unable to update this lead.",
        );
      } catch {
        setSelected(status);
        setError("Network error. Please try again.");
      }
    });
  }

  return (
    <div className="space-y-1">
      <label
        htmlFor={`pipeline-stage-${leadId}`}
        className="text-secondary text-xs font-medium"
      >
        Move to
      </label>
      <Select
        id={`pipeline-stage-${leadId}`}
        value={selected}
        disabled={pending || available.length === 0}
        onChange={(event) => {
          const next = available.find(
            (candidate) => candidate === event.target.value,
          );
          if (!next) return;
          setSelected(next);
          if (next === "CLOSED_LOST") setConfirmClose(true);
          else apply(next);
        }}
        className="min-w-40"
      >
        <option value={status}>{LEAD_STATUS_LABELS[status]}</option>
        {available.map((next) => (
          <option value={next} key={next}>
            {LEAD_STATUS_LABELS[next]}
          </option>
        ))}
      </Select>
      {error && (
        <p role="alert" className="text-danger max-w-48 text-xs">
          {error}
        </p>
      )}
      <ConfirmationDialog
        open={confirmClose}
        title="Mark as Not Interested?"
        description="This closes the lead and cancels its pending follow-ups. This cannot be reopened by a partner."
        confirmLabel="Mark not interested"
        onClose={() => {
          setConfirmClose(false);
          setSelected(status);
        }}
        onConfirm={() => {
          setConfirmClose(false);
          apply("CLOSED_LOST");
        }}
      />
    </div>
  );
}
