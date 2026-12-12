"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Archive, LoaderCircle, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Select } from "@/components/ui/select";
import {
  addPartnerLeadNoteAction,
  archivePartnerLeadAction,
  updatePartnerLeadStatusAction,
} from "@/features/leads/actions/partner-leads";
import { LEAD_STATUS_LABELS } from "@/features/leads/lead.constants";
import type { LeadStatus } from "@prisma/client";
import { Textarea } from "@/components/ui/textarea";
import { getPartnerLeadTransitions } from "@/features/pipeline/pipeline.rules";

export function LeadDetailActions({
  leadId,
  status,
  updatedAt,
  archived,
}: {
  leadId: string;
  status: LeadStatus;
  updatedAt: string;
  archived: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [nextStatus, setNextStatus] = useState<LeadStatus>(status);
  const allowedTransitions = getPartnerLeadTransitions(status);
  const [confirmStatus, setConfirmStatus] = useState<LeadStatus | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  function updateStatus(newStatus: LeadStatus) {
    setError("");
    startTransition(async () => {
      try {
        const result = await updatePartnerLeadStatusAction({
          leadId,
          status: newStatus,
          expectedUpdatedAt: updatedAt,
        });
        if (result.kind === "success") {
          toast.success("Lead status updated.");
          setNextStatus(newStatus);
          router.refresh();
        } else {
          setNextStatus(status);
          setError(
            "message" in result
              ? result.message
              : result.kind === "invalid_transition"
                ? "That status change is not allowed from the current stage."
                : result.kind === "conflict"
                  ? "This lead changed. Reload and try again."
                  : "Unable to update the lead status.",
          );
        }
      } catch {
        setNextStatus(status);
        setError("Network error. Please try again.");
      }
    });
  }

  function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    startTransition(async () => {
      try {
        const result = await addPartnerLeadNoteAction({
          leadId,
          note,
          expectedUpdatedAt: updatedAt,
        });
        if (result.kind === "success") {
          setNote("");
          toast.success("Note added.");
          router.refresh();
        } else {
          setError(
            "message" in result
              ? result.message
              : "This lead changed. Reload and try again.",
          );
        }
      } catch {
        setError("Network error. Please try again.");
      }
    });
  }

  function archiveLead() {
    setError("");
    startTransition(async () => {
      try {
        const result = await archivePartnerLeadAction({
          leadId,
          expectedUpdatedAt: updatedAt,
        });
        if (result.kind === "success") {
          toast.success("Lead archived.");
          router.push("/partner/leads");
          router.refresh();
        } else {
          setError("This lead could not be archived. Reload and try again.");
        }
      } catch {
        setError("Network error. Please try again.");
      }
      setConfirmArchive(false);
    });
  }

  if (archived) {
    return (
      <p className="bg-muted text-secondary rounded-lg p-3 text-sm">
        This lead is archived. Contact an administrator if it needs to be
        restored.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <label
          className="grid gap-1.5 text-sm font-medium"
          htmlFor={`status-${leadId}`}
        >
          Update status
          <Select
            id={`status-${leadId}`}
            value={nextStatus}
            disabled={pending || allowedTransitions.length === 0}
            onChange={(event) => {
              const value = allowedTransitions.find(
                (candidate) => candidate === event.target.value,
              );
              if (!value) return;
              setNextStatus(value);
              if (value === "CLOSED_LOST") setConfirmStatus(value);
              else updateStatus(value);
            }}
          >
            <option value={status}>{LEAD_STATUS_LABELS[status]}</option>
            {allowedTransitions.map((value) => (
              <option key={value} value={value}>
                {LEAD_STATUS_LABELS[value]}
              </option>
            ))}
          </Select>
        </label>
        {status === "CLOSED_WON" && (
          <p className="text-secondary self-end text-xs">
            Converted status is set by verified client conversion.
          </p>
        )}
      </div>

      <form onSubmit={saveNote} className="space-y-2">
        <label htmlFor={`note-${leadId}`} className="text-sm font-medium">
          Add a note
        </label>
        <Textarea
          id={`note-${leadId}`}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={2000}
          placeholder="Add a useful detail from your conversation"
          disabled={pending}
          required
        />
        <div className="flex items-center justify-between gap-3">
          <p className="text-secondary text-xs">{note.length}/2000</p>
          <Button
            type="submit"
            variant="outline"
            disabled={pending || !note.trim()}
          >
            {pending ? (
              <LoaderCircle
                className="size-4 animate-spin"
                aria-hidden="true"
              />
            ) : (
              <Plus className="size-4" aria-hidden="true" />
            )}
            Add note
          </Button>
        </div>
      </form>

      {error && (
        <p
          role="alert"
          className="bg-danger/10 text-danger rounded-lg p-3 text-sm"
        >
          {error}
        </p>
      )}

      {status !== "CLOSED_WON" && (
        <div className="border-border border-t pt-4">
          <Button
            type="button"
            variant="outline"
            className="text-danger"
            disabled={pending}
            onClick={() => setConfirmArchive(true)}
          >
            <Archive className="size-4" aria-hidden="true" />
            Archive lead
          </Button>
        </div>
      )}

      <ConfirmationDialog
        open={confirmStatus === "CLOSED_LOST"}
        title="Mark as not interested?"
        description="This will move the school to Not Interested. You can still view its activity history."
        confirmLabel="Update status"
        onClose={() => {
          setConfirmStatus(null);
          setNextStatus(status);
        }}
        onConfirm={() => {
          setConfirmStatus(null);
          updateStatus("CLOSED_LOST");
        }}
      />
      <ConfirmationDialog
        open={confirmArchive}
        title="Archive this school lead?"
        description="The lead will be hidden from your active list and kept for audit and duplicate checks."
        confirmLabel="Archive lead"
        onClose={() => setConfirmArchive(false)}
        onConfirm={archiveLead}
      />
      {pending && (
        <p className="sr-only" aria-live="polite">
          Saving lead update
        </p>
      )}
    </div>
  );
}
