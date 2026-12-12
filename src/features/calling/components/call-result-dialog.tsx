"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { CallOutcome } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { logCallResultAction } from "@/features/calling/actions/calling";
import {
  CALL_OUTCOME_FOLLOW_UP,
  CALL_OUTCOME_LABELS,
  COMMON_CALL_OUTCOMES,
} from "@/features/calling/call.constants";
import {
  addCalendarDays,
  dateTimeInTimeZoneToUtc,
  getDateInTimeZone,
} from "@/features/follow-ups/date.utils";

export function CallResultDialog({
  open,
  onClose,
  leadId,
  schoolName,
  contactPersonName,
  hasAlternatePhone,
  followUpId,
  timeZone,
}: {
  open: boolean;
  onClose: () => void;
  leadId: string;
  schoolName: string;
  contactPersonName: string | null;
  hasAlternatePhone: boolean;
  followUpId?: string;
  timeZone: string;
}) {
  const router = useRouter();
  const [outcome, setOutcome] = useState<CallOutcome>("NO_ANSWER");
  const [callDirection, setCallDirection] = useState<"INBOUND" | "OUTBOUND">(
    "OUTBOUND",
  );
  const [contactNumber, setContactNumber] = useState<"primary" | "alternate">(
    "primary",
  );
  const [notes, setNotes] = useState("");
  const [scheduleFollowUp, setScheduleFollowUp] = useState(false);
  const [followUpDate, setFollowUpDate] = useState("");
  const [followUpTime, setFollowUpTime] = useState("10:00");
  const [followUpType, setFollowUpType] = useState<"CALL" | "DEMO_DISCUSSION">(
    "CALL",
  );
  const [followUpNotes, setFollowUpNotes] = useState("");
  const [confirmNotInterested, setConfirmNotInterested] = useState(false);
  const [markDoNotContact, setMarkDoNotContact] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [showMoreOutcomes, setShowMoreOutcomes] = useState(false);

  useEffect(() => {
    if (!open) return;
    setOutcome("NO_ANSWER");
    setCallDirection("OUTBOUND");
    setContactNumber("primary");
    setNotes("");
    setScheduleFollowUp(false);
    setFollowUpDate(getDateInTimeZone(new Date(), timeZone));
    setFollowUpTime("10:00");
    setFollowUpType("CALL");
    setFollowUpNotes("");
    setConfirmNotInterested(false);
    setMarkDoNotContact(false);
    setIdempotencyKey(crypto.randomUUID());
    setPending(false);
    setError("");
    setShowMoreOutcomes(false);
  }, [open, timeZone]);

  const suggestion = CALL_OUTCOME_FOLLOW_UP[outcome];
  const preview = useMemo(() => {
    if (!followUpDate || !followUpTime) return "";
    try {
      const date = dateTimeInTimeZoneToUtc(
        followUpDate,
        followUpTime,
        timeZone,
      );
      return new Intl.DateTimeFormat("en-IN", {
        dateStyle: "full",
        timeStyle: "short",
        timeZone,
      }).format(date);
    } catch {
      return "";
    }
  }, [followUpDate, followUpTime, timeZone]);

  function chooseOutcome(next: CallOutcome) {
    setOutcome(next);
    setConfirmNotInterested(false);
    const nextSuggestion = CALL_OUTCOME_FOLLOW_UP[next];
    if (nextSuggestion) {
      setFollowUpDate(
        addCalendarDays(
          getDateInTimeZone(new Date(), timeZone),
          nextSuggestion.days,
        ),
      );
      setFollowUpTime(next === "CALL_BACK_LATER" ? "11:00" : "10:00");
      setFollowUpType(nextSuggestion.type);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const result = await logCallResultAction({
        leadId,
        outcome,
        callDirection,
        contactNumber,
        notes,
        scheduleFollowUp,
        followUpDate: scheduleFollowUp ? followUpDate : undefined,
        followUpTime: scheduleFollowUp ? followUpTime : undefined,
        followUpType,
        followUpNotes,
        confirmNotInterested,
        markDoNotContact,
        followUpId,
        idempotencyKey,
      });
      if (result.kind === "success" || result.kind === "duplicate_submission") {
        toast.success(
          result.kind === "success"
            ? "Call result saved."
            : "This call result was already saved.",
        );
        onClose();
        router.refresh();
        return;
      }
      const message =
        "message" in result
          ? result.message
          : result.kind === "conflict"
            ? "This lead changed while saving. Reload and try again."
            : result.kind === "opted_out"
              ? "This school asked not to receive further outbound contact."
              : result.kind === "invalid_date"
                ? "Choose a future follow-up date and time."
                : result.kind === "invalid_contact_number"
                  ? "That alternate phone number is no longer available."
                  : result.kind === "invalid_follow_up"
                    ? "This calling task is no longer active."
                    : "This lead cannot be updated in its current state.";
      setError(message);
      setPending(false);
    } catch {
      setError(
        "Network error. Your result was not confirmed; try saving again.",
      );
      setPending(false);
    }
  }

  const moreOutcomes = ["BUSY", "CONNECTED", "OTHER"] as const;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Report call result for ${schoolName}`}
      className="border-border bg-card text-foreground fixed inset-x-0 top-auto bottom-0 m-0 max-h-[88dvh] w-full overflow-y-auto rounded-t-2xl border p-5 shadow-xl backdrop:bg-slate-950/40 sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[min(100%-2rem,34rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:p-6"
    >
      <form onSubmit={submit} className="space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Call result</h2>
            <p className="text-secondary mt-1 text-sm">{schoolName}</p>
            {contactPersonName && (
              <p className="text-secondary mt-0.5 text-sm">
                {contactPersonName}
              </p>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            aria-label="Close call result"
          >
            Close
          </Button>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">What happened?</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {COMMON_CALL_OUTCOMES.map((value) => (
              <Button
                key={value}
                type="button"
                variant={outcome === value ? "primary" : "outline"}
                className="min-h-11 justify-start"
                aria-pressed={outcome === value}
                onClick={() => chooseOutcome(value)}
              >
                {CALL_OUTCOME_LABELS[value]}
              </Button>
            ))}
          </div>
          <button
            type="button"
            className="text-primary min-h-11 text-sm font-medium underline-offset-4 hover:underline"
            aria-expanded={showMoreOutcomes}
            onClick={() => setShowMoreOutcomes((value) => !value)}
          >
            {showMoreOutcomes ? "Hide more options" : "More options"}
          </button>
          {showMoreOutcomes && (
            <div className="grid grid-cols-3 gap-2">
              {moreOutcomes.map((value) => (
                <Button
                  key={value}
                  type="button"
                  variant={outcome === value ? "primary" : "outline"}
                  className="min-h-11"
                  aria-pressed={outcome === value}
                  onClick={() => chooseOutcome(value)}
                >
                  {CALL_OUTCOME_LABELS[value]}
                </Button>
              ))}
            </div>
          )}
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="call-direction">Call direction</Label>
            <Select
              id="call-direction"
              value={callDirection}
              onChange={(event) =>
                setCallDirection(event.target.value as "INBOUND" | "OUTBOUND")
              }
            >
              <option value="OUTBOUND">Outbound</option>
              <option value="INBOUND">Inbound</option>
            </Select>
          </div>
          {hasAlternatePhone && (
            <div className="space-y-1.5">
              <Label htmlFor="call-number">Number used</Label>
              <Select
                id="call-number"
                value={contactNumber}
                onChange={(event) =>
                  setContactNumber(
                    event.target.value as "primary" | "alternate",
                  )
                }
              >
                <option value="primary">Primary number</option>
                <option value="alternate">Alternate number</option>
              </Select>
            </div>
          )}
        </div>

        {suggestion && (
          <div className="border-border bg-muted/40 space-y-3 rounded-xl border p-3">
            <label
              htmlFor="schedule-call-follow-up"
              className="flex min-h-11 items-center gap-3 text-sm font-medium"
            >
              <Checkbox
                id="schedule-call-follow-up"
                checked={scheduleFollowUp}
                onChange={(event) => setScheduleFollowUp(event.target.checked)}
              />
              Schedule a{" "}
              {suggestion.type === "CALL" ? "call" : "demo discussion"}{" "}
              follow-up
            </label>
            <p className="text-secondary text-xs">
              Suggested time is not saved until you select this option.
            </p>
            {scheduleFollowUp && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="call-follow-up-date">Date</Label>
                    <Input
                      id="call-follow-up-date"
                      type="date"
                      value={followUpDate}
                      onChange={(event) => setFollowUpDate(event.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="call-follow-up-time">Time</Label>
                    <Input
                      id="call-follow-up-time"
                      type="time"
                      value={followUpTime}
                      onChange={(event) => setFollowUpTime(event.target.value)}
                      required
                    />
                  </div>
                </div>
                {preview && (
                  <p className="text-sm">
                    Scheduled for <strong>{preview}</strong> ({timeZone})
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {outcome === "NOT_INTERESTED" && (
          <label
            htmlFor="confirm-not-interested"
            className="flex min-h-11 items-center gap-3 text-sm"
          >
            <Checkbox
              id="confirm-not-interested"
              checked={confirmNotInterested}
              onChange={(event) =>
                setConfirmNotInterested(event.target.checked)
              }
            />
            Also close this lead as Not Interested and cancel its pending
            follow-ups
          </label>
        )}
        <label
          htmlFor="mark-do-not-contact"
          className="flex min-h-11 items-center gap-3 text-sm"
        >
          <Checkbox
            id="mark-do-not-contact"
            checked={markDoNotContact}
            onChange={(event) => setMarkDoNotContact(event.target.checked)}
          />
          The school explicitly asked us not to contact them again
        </label>
        {outcome === "DEMO_REQUESTED" && (
          <p className="text-secondary text-sm">
            A demo request is recorded, but no meeting is booked or marked as
            scheduled.
          </p>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="call-notes">Short note (optional)</Label>
          <Textarea
            id="call-notes"
            value={notes}
            maxLength={1000}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="A short detail to remember"
            rows={2}
          />
        </div>

        {error && (
          <p role="alert" className="text-danger text-sm">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save result"}
          </Button>
        </div>
        <p className="text-secondary text-xs">
          Calls are manually reported; no call duration, recording, or
          connection verification is collected.
        </p>
      </form>
    </Dialog>
  );
}
