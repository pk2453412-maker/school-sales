"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  Check,
  Download,
  ExternalLink,
  MapPin,
  MoreHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  cancelDemoAction,
  completeDemoAction,
  rescheduleDemoAction,
} from "@/features/demos/actions/demos";
import {
  DEMO_OUTCOME_LABELS,
  DEMO_TYPE_LABELS,
  getDemoStatusLabel,
  type DemoBookingView,
} from "@/features/demos/demo.types";
import {
  addCalendarDays,
  getDateInTimeZone,
  getTimeInTimeZone,
} from "@/features/follow-ups/date.utils";

function formatDate(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(date);
}

function failureMessage(result: { kind: string; message?: string }) {
  if ("message" in result && result.message) return result.message;
  switch (result.kind) {
    case "overlap":
      return "This time overlaps another demo. Choose a different time.";
    case "invalid_date":
      return "Choose a future date and time.";
    case "invalid_duration":
      return "That duration is no longer available.";
    case "conflict":
      return "This demo changed. Refresh and try again.";
    case "opted_out":
      return "This school has opted out of contact.";
    case "already_cancelled":
      return "This demo has already been cancelled.";
    case "already_completed":
      return "This demo has already been completed.";
    default:
      return "Unable to update this demo.";
  }
}

export function DemoBookingCard({
  booking,
  timeZone,
  durationOptions,
}: {
  booking: DemoBookingView;
  timeZone: string;
  durationOptions: number[];
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<
    "reschedule" | "complete" | "cancel" | null
  >(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [date, setDate] = useState(
    getDateInTimeZone(booking.scheduledAt, timeZone),
  );
  const [time, setTime] = useState(
    getTimeInTimeZone(booking.scheduledAt, timeZone),
  );
  const [duration, setDuration] = useState(booking.durationMinutes);
  const [reason, setReason] = useState("");
  const [outcome, setOutcome] = useState("INTERESTED");
  const [confirmNotInterested, setConfirmNotInterested] = useState(false);
  const [demoNotes, setDemoNotes] = useState("");
  const [scheduleFollowUp, setScheduleFollowUp] = useState(false);
  const [followUpType, setFollowUpType] = useState("CALL");
  const [followUpDate, setFollowUpDate] = useState(
    addCalendarDays(getDateInTimeZone(new Date(), timeZone), 1),
  );
  const [followUpTime, setFollowUpTime] = useState("10:00");
  const [followUpNotes, setFollowUpNotes] = useState("");
  const isScheduled = booking.status === "SCHEDULED";
  const overdue = isScheduled && booking.scheduledAt.getTime() < Date.now();

  function closeDialog() {
    if (pending) return;
    setDialog(null);
    setError("");
  }

  async function reschedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const result = await rescheduleDemoAction({
        bookingId: booking.id,
        expectedUpdatedAt: booking.updatedAt.toISOString(),
        scheduledDate: date,
        scheduledTime: time,
        durationMinutes: duration,
        notes: reason,
      });
      if (result.kind === "success") {
        toast.success("Demo rescheduled.");
        setPending(false);
        setDialog(null);
        router.refresh();
      } else {
        setError(failureMessage(result));
        setPending(false);
      }
    } catch {
      setError("Network error. Please try again.");
      setPending(false);
    }
  }

  async function cancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const result = await cancelDemoAction({
        bookingId: booking.id,
        expectedUpdatedAt: booking.updatedAt.toISOString(),
        reason,
      });
      if (result.kind === "success") {
        toast.success("Demo cancelled. Its follow-up task was updated.");
        setPending(false);
        setDialog(null);
        router.refresh();
      } else {
        setError(failureMessage(result));
        setPending(false);
      }
    } catch {
      setError("Network error. Please try again.");
      setPending(false);
    }
  }

  async function complete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const result = await completeDemoAction({
        bookingId: booking.id,
        expectedUpdatedAt: booking.updatedAt.toISOString(),
        outcome,
        confirmNotInterested,
        notes: demoNotes,
        scheduleFollowUp,
        followUpType,
        followUpDate: scheduleFollowUp ? followUpDate : undefined,
        followUpTime: scheduleFollowUp ? followUpTime : undefined,
        followUpNotes,
      });
      if (result.kind === "success") {
        toast.success("Demo outcome recorded.");
        setPending(false);
        setDialog(null);
        router.refresh();
      } else {
        setError(failureMessage(result));
        setPending(false);
      }
    } catch {
      setError("Network error. Please try again.");
      setPending(false);
    }
  }

  const outcomes = Object.entries(DEMO_OUTCOME_LABELS).filter(
    ([value]) => value !== "NO_SHOW",
  );

  return (
    <>
      <Card
        className={`space-y-4 p-4 sm:p-5 ${overdue ? "border-danger/50" : ""}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Link
              href={`/partner/leads/${booking.leadId}`}
              className="font-semibold hover:underline"
            >
              {booking.lead.schoolName}
            </Link>
            <p className="text-secondary mt-1 flex items-center gap-1.5 text-sm">
              <MapPin className="size-4 shrink-0" aria-hidden="true" />
              {booking.lead.city}
              {(booking.contactPerson || booking.lead.contactPersonName) &&
                ` · ${booking.contactPerson || booking.lead.contactPersonName}`}
            </p>
          </div>
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-medium ${
              overdue
                ? "bg-danger/10 text-danger"
                : booking.status === "COMPLETED"
                  ? "bg-success/10 text-success"
                  : booking.status === "CANCELLED"
                    ? "bg-muted text-secondary"
                    : booking.status === "NO_SHOW"
                      ? "bg-warning/10 text-warning"
                      : "bg-primary/10 text-primary"
            }`}
          >
            {overdue ? "Overdue" : getDemoStatusLabel(booking.status)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <span className="inline-flex items-center gap-1.5">
            <CalendarClock
              className="text-secondary size-4"
              aria-hidden="true"
            />
            <time dateTime={booking.scheduledAt.toISOString()}>
              {formatDate(booking.scheduledAt, timeZone)}
            </time>
          </span>
          <span>{DEMO_TYPE_LABELS[booking.demoType]}</span>
          <span className="text-secondary">{booking.durationMinutes} min</span>
        </div>

        {booking.meetingLocation && (
          <p className="text-secondary text-sm">
            Location: {booking.meetingLocation}
          </p>
        )}
        {booking.notes && (
          <p className="text-secondary text-sm whitespace-pre-wrap">
            {booking.notes}
          </p>
        )}
        {booking.outcome && (
          <p className="text-sm">
            Outcome: <strong>{DEMO_OUTCOME_LABELS[booking.outcome]}</strong>
          </p>
        )}
        {booking.status === "CANCELLED" && booking.cancellationReason && (
          <p className="text-secondary text-sm">
            Cancellation reason: {booking.cancellationReason}
          </p>
        )}

        {isScheduled && (
          <div className="border-border flex flex-wrap items-center gap-2 border-t pt-3">
            {booking.meetingUrl && (
              <a
                href={booking.meetingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-primary hover:bg-primary/90 inline-flex min-h-11 items-center gap-2 rounded-lg px-4 font-medium text-white"
              >
                Open meeting
                <ExternalLink className="size-4" aria-hidden="true" />
              </a>
            )}
            <a
              href={`/api/partner/demos/${booking.id}/calendar`}
              className="border-border bg-card hover:bg-muted inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm font-medium"
            >
              <Download className="size-4" aria-hidden="true" />
              Calendar
            </a>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDialog("reschedule")}
              disabled={pending}
            >
              <CalendarClock className="size-4" aria-hidden="true" />
              Reschedule
            </Button>
            <Button
              type="button"
              onClick={() => setDialog("complete")}
              disabled={pending}
            >
              <Check className="size-4" aria-hidden="true" />
              Complete demo
            </Button>
            <details className="relative">
              <summary className="border-border bg-card hover:bg-muted flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg border px-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
                <MoreHorizontal className="size-4" aria-hidden="true" />
                More
              </summary>
              <div className="border-border bg-card absolute right-0 z-10 mt-1 min-w-44 rounded-lg border p-1 shadow-lg">
                <button
                  type="button"
                  onClick={() => setDialog("cancel")}
                  className="text-danger hover:bg-muted min-h-10 w-full rounded-md px-3 text-left text-sm"
                >
                  Cancel demo
                </button>
              </div>
            </details>
          </div>
        )}

        {booking.history.length > 0 && (
          <details className="border-border border-t pt-3">
            <summary className="min-h-8 cursor-pointer text-sm font-medium">
              Scheduling history ({booking.history.length})
            </summary>
            <ol className="mt-2 space-y-3 pl-4">
              {booking.history.map((item, index) => (
                <li key={`${item.createdAt.toISOString()}-${index}`}>
                  <p className="text-sm font-medium">
                    {item.action.toLowerCase().replaceAll("_", " ")}
                  </p>
                  {item.newScheduledAt && (
                    <p className="text-secondary text-xs">
                      {formatDate(item.newScheduledAt, timeZone)}
                    </p>
                  )}
                  {item.notes && (
                    <p className="text-secondary mt-1 text-xs whitespace-pre-wrap">
                      {item.notes}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </details>
        )}
      </Card>

      <Dialog
        open={dialog === "reschedule"}
        onClose={closeDialog}
        title="Reschedule demo"
        className="border-border bg-card text-foreground fixed inset-x-0 top-auto bottom-0 m-0 max-h-[88dvh] w-full overflow-y-auto rounded-t-2xl border p-5 shadow-xl backdrop:bg-slate-950/40 sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[min(100%-2rem,34rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:p-6"
      >
        <form onSubmit={reschedule} className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Reschedule demo</h2>
            <p className="text-secondary mt-1 text-sm">
              Scheduling history is retained. Times use {timeZone}.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor={`reschedule-date-${booking.id}`}>Date</Label>
              <Input
                id={`reschedule-date-${booking.id}`}
                type="date"
                min={getDateInTimeZone(new Date(), timeZone)}
                value={date}
                onChange={(event) => setDate(event.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`reschedule-time-${booking.id}`}>Time</Label>
              <Input
                id={`reschedule-time-${booking.id}`}
                type="time"
                value={time}
                onChange={(event) => setTime(event.target.value)}
                required
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`reschedule-duration-${booking.id}`}>
              Duration
            </Label>
            <select
              id={`reschedule-duration-${booking.id}`}
              value={duration}
              onChange={(event) => setDuration(Number(event.target.value))}
              className="border-border bg-card text-foreground h-11 w-full rounded-lg border px-3 text-sm"
            >
              {durationOptions.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes} minutes
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`reschedule-reason-${booking.id}`}>
              Note (optional)
            </Label>
            <Textarea
              id={`reschedule-reason-${booking.id}`}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
              rows={2}
            />
          </div>
          {error && (
            <p className="text-danger text-sm" role="alert">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={closeDialog}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              Reschedule
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={dialog === "cancel"}
        onClose={closeDialog}
        title="Cancel demo"
        className="border-border bg-card text-foreground fixed inset-x-0 top-auto bottom-0 m-0 max-h-[88dvh] w-full overflow-y-auto rounded-t-2xl border p-5 shadow-xl backdrop:bg-slate-950/40 sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[min(100%-2rem,34rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:p-6"
      >
        <form onSubmit={cancel} className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Cancel this demo?</h2>
            <p className="text-secondary mt-1 text-sm">
              The booking will be retained in history, and its pending task will
              be cancelled.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`cancel-reason-${booking.id}`}>
              Reason (optional)
            </Label>
            <Textarea
              id={`cancel-reason-${booking.id}`}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
              rows={2}
            />
          </div>
          {error && (
            <p className="text-danger text-sm" role="alert">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={closeDialog}>
              Keep demo
            </Button>
            <Button type="submit" variant="danger" disabled={pending}>
              Cancel demo
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={dialog === "complete"}
        onClose={closeDialog}
        title="Record demo outcome"
        className="border-border bg-card text-foreground fixed inset-x-0 top-auto bottom-0 m-0 max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl border p-5 shadow-xl backdrop:bg-slate-950/40 sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[min(100%-2rem,38rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:p-6"
      >
        <form onSubmit={complete} className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Record demo outcome</h2>
            <p className="text-secondary mt-1 text-sm">
              Recording an outcome is not a client conversion or payment.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`demo-outcome-${booking.id}`}>Outcome</Label>
            <select
              id={`demo-outcome-${booking.id}`}
              value={outcome}
              onChange={(event) => setOutcome(event.target.value)}
              className="border-border bg-card text-foreground h-11 w-full rounded-lg border px-3 text-sm"
            >
              {outcomes.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
              <option value="NO_SHOW">No show</option>
            </select>
          </div>
          {outcome === "NOT_INTERESTED" && (
            <label className="flex items-start gap-2 text-sm leading-5">
              <input
                type="checkbox"
                checked={confirmNotInterested}
                onChange={(event) =>
                  setConfirmNotInterested(event.target.checked)
                }
                className="accent-primary mt-0.5 size-4"
              />
              Confirm this school is not interested and close the lead.
            </label>
          )}
          <div className="space-y-1.5">
            <Label htmlFor={`demo-outcome-notes-${booking.id}`}>
              Notes (optional)
            </Label>
            <Textarea
              id={`demo-outcome-notes-${booking.id}`}
              value={demoNotes}
              onChange={(event) => setDemoNotes(event.target.value)}
              maxLength={1000}
              rows={2}
            />
          </div>
          {outcome !== "NOT_INTERESTED" && (
            <div className="space-y-3 rounded-xl border p-3">
              <label className="flex min-h-8 items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={scheduleFollowUp}
                  onChange={(event) =>
                    setScheduleFollowUp(event.target.checked)
                  }
                  className="accent-primary size-4"
                />
                Schedule a follow-up
              </label>
              {scheduleFollowUp && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor={`follow-up-type-${booking.id}`}>
                      Follow-up type
                    </Label>
                    <select
                      id={`follow-up-type-${booking.id}`}
                      value={followUpType}
                      onChange={(event) => setFollowUpType(event.target.value)}
                      className="border-border bg-card text-foreground h-11 w-full rounded-lg border px-3 text-sm"
                    >
                      {[
                        ["CALL", "Call"],
                        ["WHATSAPP", "WhatsApp"],
                        ["EMAIL", "Email"],
                        ["SCHOOL_VISIT", "School visit"],
                        ["PRICING_DISCUSSION", "Pricing discussion"],
                        ["OTHER", "Other"],
                      ].map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor={`follow-up-date-${booking.id}`}>
                        Date
                      </Label>
                      <Input
                        id={`follow-up-date-${booking.id}`}
                        type="date"
                        min={getDateInTimeZone(new Date(), timeZone)}
                        value={followUpDate}
                        onChange={(event) =>
                          setFollowUpDate(event.target.value)
                        }
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`follow-up-time-${booking.id}`}>
                        Time
                      </Label>
                      <Input
                        id={`follow-up-time-${booking.id}`}
                        type="time"
                        value={followUpTime}
                        onChange={(event) =>
                          setFollowUpTime(event.target.value)
                        }
                        required
                      />
                    </div>
                  </div>
                  <p className="text-secondary text-xs">
                    Times use {timeZone}.
                  </p>
                  <Textarea
                    aria-label="Follow-up notes"
                    value={followUpNotes}
                    onChange={(event) => setFollowUpNotes(event.target.value)}
                    maxLength={1000}
                    rows={2}
                    placeholder="Follow-up notes (optional)"
                  />
                </>
              )}
            </div>
          )}
          {error && (
            <p className="text-danger text-sm" role="alert">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={closeDialog}>
              Close
            </Button>
            <Button type="submit" disabled={pending}>
              <Check className="size-4" aria-hidden="true" />
              Save outcome
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
