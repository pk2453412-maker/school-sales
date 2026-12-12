"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { MessageSquareText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { logCommunicationAction } from "@/features/calling/actions/calling";

export function CommunicationReportDialog({
  leadId,
  schoolName,
  optedOut = false,
}: {
  leadId: string;
  schoolName: string;
  optedOut?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [communicationType, setCommunicationType] = useState<
    "WHATSAPP" | "EMAIL" | "IN_PERSON"
  >("WHATSAPP");
  const [communicationOutcome, setCommunicationOutcome] = useState<
    | "CONVERSATION_REPORTED"
    | "NO_RESPONSE"
    | "MESSAGE_SENT"
    | "OPTED_OUT"
    | "OTHER"
  >("CONVERSATION_REPORTED");
  const [notes, setNotes] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) setIdempotencyKey(crypto.randomUUID());
  }, [open]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const result = await logCommunicationAction({
        leadId,
        communicationType,
        communicationOutcome,
        notes,
        idempotencyKey,
      });
      if (result.kind === "success" || result.kind === "duplicate_submission") {
        toast.success(
          result.kind === "success"
            ? "Communication activity reported."
            : "This activity was already reported.",
        );
        setOpen(false);
        setNotes("");
        router.refresh();
        return;
      }
      setError(
        "message" in result
          ? (result.message ?? "This communication could not be saved.")
          : result.kind === "conflict"
            ? "This lead changed. Refresh and try again."
            : "This lead is no longer assigned to you.",
      );
      setPending(false);
    } catch {
      setError("Network error. Please try again.");
      setPending(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={optedOut}
        onClick={() => setOpen(true)}
      >
        <MessageSquareText className="size-4" aria-hidden="true" />
        {optedOut
          ? "Contact disabled by school request"
          : "Report communication"}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={`Report communication with ${schoolName}`}
      >
        <form onSubmit={submit} className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Report communication</h2>
            <p className="text-secondary mt-1 text-sm">{schoolName}</p>
            <p className="text-secondary mt-1 text-xs">
              Opening WhatsApp, email, or a website never logs a completed
              conversation.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`communication-type-${leadId}`}>Type</Label>
            <Select
              id={`communication-type-${leadId}`}
              value={communicationType}
              onChange={(event) =>
                setCommunicationType(
                  event.target.value as "WHATSAPP" | "EMAIL" | "IN_PERSON",
                )
              }
            >
              <option value="WHATSAPP">WhatsApp conversation</option>
              <option value="EMAIL">Email conversation</option>
              <option value="IN_PERSON">In-person visit</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`communication-outcome-${leadId}`}>
              Reported outcome
            </Label>
            <Select
              id={`communication-outcome-${leadId}`}
              value={communicationOutcome}
              onChange={(event) =>
                setCommunicationOutcome(
                  event.target.value as typeof communicationOutcome,
                )
              }
            >
              <option value="CONVERSATION_REPORTED">
                Conversation reported
              </option>
              <option value="NO_RESPONSE">No response</option>
              <option value="MESSAGE_SENT">Message sent (reported)</option>
              <option value="OPTED_OUT">
                School asked for no further contact
              </option>
              <option value="OTHER">Other</option>
            </Select>
          </div>
          {communicationOutcome === "OPTED_OUT" && (
            <p className="text-warning text-sm">
              This blocks future outbound actions and cancels pending
              follow-ups. An administrator must review renewed permission.
            </p>
          )}
          <div className="space-y-1.5">
            <Label htmlFor={`communication-notes-${leadId}`}>
              Short note (optional)
            </Label>
            <Textarea
              id={`communication-notes-${leadId}`}
              value={notes}
              maxLength={1000}
              rows={2}
              onChange={(event) => setNotes(event.target.value)}
            />
          </div>
          {error && (
            <p role="alert" className="text-danger text-sm">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save report"}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
