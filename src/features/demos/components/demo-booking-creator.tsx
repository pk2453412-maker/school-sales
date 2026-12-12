"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Clock3 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createDemoAction } from "@/features/demos/actions/demos";
import { DEMO_TYPE_LABELS } from "@/features/demos/demo.types";
import {
  addCalendarDays,
  dateTimeInTimeZoneToUtc,
  getDateInTimeZone,
} from "@/features/follow-ups/date.utils";

export type DemoLeadOption = {
  id: string;
  schoolName: string;
  city: string;
  status: string;
  contactPersonName: string | null;
  studentCount: number | null;
};

export function DemoBookingCreator({
  leads,
  initialLeadId,
  durationOptions,
  timeZone,
  initiallyOpen = false,
}: {
  leads: DemoLeadOption[];
  initialLeadId?: string;
  durationOptions: number[];
  timeZone: string;
  initiallyOpen?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(initiallyOpen);
  const [review, setReview] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [leadId, setLeadId] = useState(initialLeadId ?? "");
  const [demoType, setDemoType] = useState("ONLINE_MEETING");
  const [date, setDate] = useState(
    addCalendarDays(getDateInTimeZone(new Date(), timeZone), 1),
  );
  const [time, setTime] = useState("10:00");
  const [duration, setDuration] = useState(
    durationOptions[1] ?? durationOptions[0] ?? 30,
  );
  const [contactPerson, setContactPerson] = useState("");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [meetingLocation, setMeetingLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  const selectedLead = leads.find((lead) => lead.id === leadId);
  let localPreview = "";
  try {
    localPreview = new Intl.DateTimeFormat("en-IN", {
      dateStyle: "full",
      timeStyle: "short",
      timeZone,
    }).format(dateTimeInTimeZoneToUtc(date, time, timeZone));
  } catch {
    localPreview = "";
  }

  function close() {
    if (pending) return;
    setOpen(false);
    setReview(false);
    setError("");
  }

  async function save(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (pending || !selectedLead || !confirmed) return;
    setPending(true);
    setError("");
    try {
      const result = await createDemoAction({
        leadId,
        demoType,
        scheduledDate: date,
        scheduledTime: time,
        durationMinutes: duration,
        contactPerson,
        meetingUrl: demoType === "ONLINE_MEETING" ? meetingUrl : "",
        meetingLocation: demoType === "SCHOOL_VISIT" ? meetingLocation : "",
        notes,
        idempotencyKey: crypto.randomUUID(),
      });
      if (result.kind === "success" || result.kind === "duplicate_submission") {
        toast.success(
          result.kind === "success"
            ? "Demo scheduled. A follow-up task was added."
            : "This demo was already saved.",
        );
        setOpen(false);
        setReview(false);
        router.refresh();
        return;
      }
      setError(
        "message" in result
          ? result.message
          : result.kind === "overlap"
            ? "This time overlaps another demo. Choose a different time."
            : result.kind === "invalid_date"
              ? "Choose a future date and time."
              : result.kind === "invalid_duration"
                ? "That duration is no longer available."
                : result.kind === "opted_out"
                  ? "This school has opted out of contact."
                  : result.kind === "invalid_lead_state"
                    ? "This school is no longer eligible for a demo."
                    : result.kind === "conflict"
                      ? "The school changed. Refresh and try again."
                      : "This school is no longer assigned to you.",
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
        onClick={() => setOpen(true)}
        disabled={leads.length === 0 || pending}
      >
        <CalendarPlus className="size-4" aria-hidden="true" />
        Schedule demo
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={review ? "Confirm demo booking" : "Schedule a demonstration"}
        className="border-border bg-card text-foreground fixed inset-x-0 top-auto bottom-0 m-0 max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl border p-5 shadow-xl backdrop:bg-slate-950/40 sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[min(100%-2rem,38rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:p-6"
      >
        {review ? (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Confirm demo booking</h2>
              <p className="text-secondary mt-1 text-sm">
                Review the details before saving. The lead timeline and
                follow-up task will be updated.
              </p>
            </div>
            <div className="bg-muted space-y-2 rounded-xl p-4 text-sm">
              <p className="font-semibold">{selectedLead?.schoolName}</p>
              <p>
                {DEMO_TYPE_LABELS[demoType as keyof typeof DEMO_TYPE_LABELS]}
              </p>
              <p>
                {localPreview || `${date} ${time}`} ({timeZone})
              </p>
              <p>{duration} minutes</p>
              {contactPerson && <p>Contact: {contactPerson}</p>}
              {meetingUrl && demoType === "ONLINE_MEETING" && (
                <p className="break-all">Meeting link: {meetingUrl}</p>
              )}
              {meetingLocation && demoType === "SCHOOL_VISIT" && (
                <p>Location: {meetingLocation}</p>
              )}
            </div>
            <label className="flex items-start gap-2 text-sm leading-5">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
                className="accent-primary mt-0.5 size-4"
              />
              I have confirmed this date and time with the school.
            </label>
            {error && (
              <p role="alert" className="text-danger text-sm">
                {error}
              </p>
            )}
            <div className="flex justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setReview(false)}
                disabled={pending}
              >
                Back
              </Button>
              <Button
                type="button"
                onClick={() => void save()}
                disabled={pending || !confirmed}
              >
                Confirm and save
              </Button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!selectedLead) {
                setError("Select a school before scheduling the demo.");
                return;
              }
              if (!localPreview) {
                setError("Choose a valid date and time.");
                return;
              }
              let scheduledAt: Date;
              try {
                scheduledAt = dateTimeInTimeZoneToUtc(date, time, timeZone);
              } catch {
                setError("Choose a valid date and time.");
                return;
              }
              if (scheduledAt <= new Date()) {
                setError("Choose a future date and time.");
                return;
              }
              setError("");
              setReview(true);
            }}
            className="space-y-4"
          >
            <div>
              <h2 className="text-lg font-semibold">
                Schedule a demonstration
              </h2>
              <p className="text-secondary mt-1 text-sm">
                Times are shown in {timeZone}. You can add a meeting link later.
              </p>
            </div>
            {!initialLeadId && (
              <div className="space-y-1.5">
                <Label htmlFor="demo-lead">School</Label>
                <select
                  id="demo-lead"
                  value={leadId}
                  onChange={(event) => {
                    setLeadId(event.target.value);
                    const selected = leads.find(
                      (lead) => lead.id === event.target.value,
                    );
                    setContactPerson(selected?.contactPersonName ?? "");
                  }}
                  required
                  className="border-border bg-card text-foreground h-11 w-full rounded-lg border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
                >
                  <option value="">Select a school</option>
                  {leads.map((lead) => (
                    <option key={lead.id} value={lead.id}>
                      {lead.schoolName} · {lead.city}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {selectedLead && (
              <div className="bg-muted rounded-lg px-3 py-2 text-sm">
                <p className="font-medium">{selectedLead.schoolName}</p>
                <p className="text-secondary">{selectedLead.city}</p>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="demo-type">How will the demo be conducted?</Label>
              <select
                id="demo-type"
                value={demoType}
                onChange={(event) => setDemoType(event.target.value)}
                required
                className="border-border bg-card text-foreground h-11 w-full rounded-lg border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
              >
                {Object.entries(DEMO_TYPE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="demo-date">Date</Label>
                <Input
                  id="demo-date"
                  type="date"
                  min={getDateInTimeZone(new Date(), timeZone)}
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="demo-time">Time</Label>
                <Input
                  id="demo-time"
                  type="time"
                  value={time}
                  onChange={(event) => setTime(event.target.value)}
                  required
                />
              </div>
            </div>
            {localPreview && (
              <p className="text-secondary flex items-center gap-1.5 text-sm">
                <Clock3 className="size-4" aria-hidden="true" />
                {localPreview} ({timeZone})
              </p>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="demo-duration">Duration</Label>
              <select
                id="demo-duration"
                value={duration}
                onChange={(event) => setDuration(Number(event.target.value))}
                className="border-border bg-card text-foreground h-11 w-full rounded-lg border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
              >
                {durationOptions.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes} minutes
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="demo-contact">Contact person (optional)</Label>
              <Input
                id="demo-contact"
                value={contactPerson}
                onChange={(event) => setContactPerson(event.target.value)}
                maxLength={150}
              />
            </div>
            {demoType === "ONLINE_MEETING" && (
              <div className="space-y-1.5">
                <Label htmlFor="demo-meeting-link">
                  Meeting link (optional)
                </Label>
                <Input
                  id="demo-meeting-link"
                  type="url"
                  value={meetingUrl}
                  onChange={(event) => setMeetingUrl(event.target.value)}
                  placeholder="https://"
                  maxLength={2048}
                />
              </div>
            )}
            {demoType === "SCHOOL_VISIT" && (
              <div className="space-y-1.5">
                <Label htmlFor="demo-location">
                  Meeting location (optional)
                </Label>
                <Input
                  id="demo-location"
                  value={meetingLocation}
                  onChange={(event) => setMeetingLocation(event.target.value)}
                  maxLength={240}
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="demo-notes">Short notes (optional)</Label>
              <Textarea
                id="demo-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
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
              <Button type="button" variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" disabled={!leads.length}>
                Review demo
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </>
  );
}
