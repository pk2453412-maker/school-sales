"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { rescheduleFollowUpAction } from "@/features/follow-ups/actions/follow-ups";
import {
  addCalendarDays,
  dateTimeInTimeZoneToUtc,
  getDateInTimeZone,
  getTimeInTimeZone,
} from "@/features/follow-ups/date.utils";

export function RescheduleFollowUpDialog({
  followUpId,
  updatedAt,
  scheduledAt,
  timeZone,
}: {
  followUpId: string;
  updatedAt: Date;
  scheduledAt: Date;
  timeZone: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(getDateInTimeZone(scheduledAt, timeZone));
  const [time, setTime] = useState(getTimeInTimeZone(scheduledAt, timeZone));
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const currentTime = getTimeInTimeZone(new Date(), timeZone);
  const [currentHour, currentMinute] = currentTime.split(":").map(Number);
  const canScheduleLaterToday = currentHour * 60 + currentMinute + 60 < 24 * 60;

  let preview = "";
  try {
    preview = new Intl.DateTimeFormat("en-IN", {
      dateStyle: "full",
      timeStyle: "short",
      timeZone,
    }).format(dateTimeInTimeZoneToUtc(date, time, timeZone));
  } catch {
    preview = "";
  }

  function chooseDate(days: number) {
    const nowTime = getTimeInTimeZone(new Date(), timeZone);
    const [hour, minute] = nowTime.split(":").map(Number);
    const next = hour * 60 + minute + 60;
    const offset = days === 0 && next >= 24 * 60 ? 1 : days;
    setDate(addCalendarDays(getDateInTimeZone(new Date(), timeZone), offset));
    setTime(
      days === 0 && next < 24 * 60
        ? `${String(Math.floor(next / 60)).padStart(2, "0")}:${String(next % 60).padStart(2, "0")}`
        : "10:00",
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const result = await rescheduleFollowUpAction({
        followUpId,
        expectedUpdatedAt: updatedAt.toISOString(),
        scheduledDate: date,
        scheduledTime: time,
        reason,
      });
      if (result.kind === "success") {
        toast.success("Follow-up rescheduled.");
        setOpen(false);
        router.refresh();
        return;
      }
      setError(
        "message" in result
          ? (result.message ?? "This task could not be rescheduled.")
          : result.kind === "invalid_date"
            ? "Choose a future date and time."
            : result.kind === "conflict"
              ? "This task changed. Refresh and try again."
              : "This task is no longer active.",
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
        onClick={() => setOpen(true)}
        disabled={pending}
      >
        <CalendarClock className="size-4" aria-hidden="true" />
        Reschedule
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Reschedule follow-up"
        className="border-border bg-card text-foreground fixed inset-x-0 top-auto bottom-0 m-0 max-h-[88dvh] w-full overflow-y-auto rounded-t-2xl border p-5 shadow-xl backdrop:bg-slate-950/40 sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[min(100%-2rem,34rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:p-6"
      >
        <form onSubmit={submit} className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Reschedule follow-up</h2>
            <p className="text-secondary mt-1 text-sm">
              The existing task and its scheduling history will be preserved.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { label: "Later today", days: 0 },
              { label: "Tomorrow", days: 1 },
              { label: "After 3 days", days: 3 },
              { label: "Next week", days: 7 },
            ].map(({ label, days }) => (
              <Button
                key={label}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => chooseDate(days)}
                disabled={days === 0 && !canScheduleLaterToday}
              >
                {label}
              </Button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor={`reschedule-date-${followUpId}`}>Date</Label>
              <Input
                id={`reschedule-date-${followUpId}`}
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`reschedule-time-${followUpId}`}>Time</Label>
              <Input
                id={`reschedule-time-${followUpId}`}
                type="time"
                value={time}
                onChange={(event) => setTime(event.target.value)}
                required
              />
            </div>
          </div>
          {preview && (
            <p className="text-sm">
              New time: <strong>{preview}</strong> ({timeZone})
            </p>
          )}
          <div className="space-y-1.5">
            <Label htmlFor={`reschedule-reason-${followUpId}`}>
              Reason (optional)
            </Label>
            <Textarea
              id={`reschedule-reason-${followUpId}`}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={1000}
              rows={2}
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
              Close
            </Button>
            <Button type="submit" disabled={pending}>
              Reschedule
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
