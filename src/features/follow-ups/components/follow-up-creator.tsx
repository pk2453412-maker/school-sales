"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createFollowUpAction } from "@/features/follow-ups/actions/follow-ups";
import {
  addCalendarDays,
  dateTimeInTimeZoneToUtc,
  getDateInTimeZone,
  getTimeInTimeZone,
} from "@/features/follow-ups/date.utils";

type LeadOption = {
  id: string;
  schoolName: string;
  city: string;
  leadCode: string;
};

const FOLLOW_UP_TYPE_LABELS = {
  CALL: "Call",
  WHATSAPP: "WhatsApp",
  EMAIL: "Email",
  SCHOOL_VISIT: "School visit",
  DEMO_DISCUSSION: "Demo discussion",
  PRICING_DISCUSSION: "Pricing discussion",
  OTHER: "Other",
} as const;

export function FollowUpCreator({
  leads,
  timeZone,
  initialLeadId,
  initiallyOpen = false,
}: {
  leads: LeadOption[];
  timeZone: string;
  initialLeadId?: string;
  initiallyOpen?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(initiallyOpen);
  const [leadSearch, setLeadSearch] = useState("");
  const [leadId, setLeadId] = useState(initialLeadId ?? "");
  const [followUpType, setFollowUpType] =
    useState<keyof typeof FOLLOW_UP_TYPE_LABELS>("CALL");
  const [scheduledDate, setScheduledDate] = useState(() => {
    const now = new Date();
    const time = getTimeInTimeZone(now, timeZone);
    const [hour, minute] = time.split(":").map(Number);
    const next = hour * 60 + minute + 60;
    const today = getDateInTimeZone(now, timeZone);
    return next >= 20 * 60 || next >= 24 * 60
      ? addCalendarDays(today, 1)
      : today;
  });
  const [scheduledTime, setScheduledTime] = useState(() => {
    const currentTime = getTimeInTimeZone(new Date(), timeZone);
    const [hour, minute] = currentTime.split(":").map(Number);
    const next = hour * 60 + minute + 60;
    return next >= 20 * 60 || next >= 24 * 60 || next < 10 * 60
      ? "10:00"
      : `${String(Math.floor(next / 60)).padStart(2, "0")}:${String(next % 60).padStart(2, "0")}`;
  });
  const [priority, setPriority] = useState("");
  const [notes, setNotes] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    crypto.randomUUID(),
  );
  const selectedLead = leads.find((lead) => lead.id === leadId);
  const currentTime = getTimeInTimeZone(new Date(), timeZone);
  const [currentHour, currentMinute] = currentTime.split(":").map(Number);
  const canScheduleLaterToday = currentHour * 60 + currentMinute + 60 < 24 * 60;
  const filteredLeads = useMemo(() => {
    const query = leadSearch.trim().toLowerCase();
    return query
      ? leads.filter((lead) =>
          `${lead.schoolName} ${lead.city} ${lead.leadCode}`
            .toLowerCase()
            .includes(query),
        )
      : leads;
  }, [leads, leadSearch]);

  function chooseQuickDate(days: number) {
    const today = getDateInTimeZone(new Date(), timeZone);
    const nowTime = getTimeInTimeZone(new Date(), timeZone);
    const [hourNow, minuteNow] = nowTime.split(":").map(Number);
    const next = hourNow * 60 + minuteNow + 60;
    const dateOffset = days === 0 && next >= 24 * 60 ? 1 : days;
    setScheduledDate(addCalendarDays(today, dateOffset));
    if (days === 0) {
      setScheduledTime(
        next < 24 * 60
          ? `${String(Math.floor(next / 60)).padStart(2, "0")}:${String(next % 60).padStart(2, "0")}`
          : "10:00",
      );
    } else {
      setScheduledTime("10:00");
    }
  }

  let preview = "";
  try {
    preview = new Intl.DateTimeFormat("en-IN", {
      dateStyle: "full",
      timeStyle: "short",
      timeZone,
    }).format(dateTimeInTimeZoneToUtc(scheduledDate, scheduledTime, timeZone));
  } catch {
    preview = "";
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedLead || pending) return;
    setPending(true);
    setError("");
    try {
      const result = await createFollowUpAction({
        leadId,
        title: `${FOLLOW_UP_TYPE_LABELS[followUpType]} · ${selectedLead.schoolName}`,
        followUpType,
        scheduledDate,
        scheduledTime,
        priority: priority || undefined,
        notes,
        idempotencyKey,
      });
      if (result.kind === "success" || result.kind === "duplicate_submission") {
        toast.success(
          result.kind === "success"
            ? "Follow-up scheduled."
            : "This follow-up was already saved.",
        );
        setOpen(false);
        setNotes("");
        setIdempotencyKey(crypto.randomUUID());
        router.refresh();
        return;
      }
      setError(
        "message" in result
          ? result.message
          : result.kind === "opted_out"
            ? "This school asked not to receive further contact."
            : result.kind === "invalid_date"
              ? "Choose a future date and time."
              : result.kind === "invalid_lead_state"
                ? "Closed school leads cannot receive new follow-ups."
                : "This lead is no longer assigned to you.",
      );
      setPending(false);
    } catch {
      setError("Network error. The follow-up was not confirmed; try again.");
      setPending(false);
    }
  }

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        <CalendarPlus className="size-4" aria-hidden="true" />
        Add follow-up
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Schedule a follow-up"
        className="border-border bg-card text-foreground fixed inset-x-0 top-auto bottom-0 m-0 max-h-[88dvh] w-full overflow-y-auto rounded-t-2xl border p-5 shadow-xl backdrop:bg-slate-950/40 sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[min(100%-2rem,34rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:p-6"
      >
        <form onSubmit={submit} className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Schedule a follow-up</h2>
            <p className="text-secondary mt-1 text-sm">
              The task stays private to your assigned school leads.
            </p>
          </div>
          {!initialLeadId && (
            <div className="space-y-2">
              <Label htmlFor="follow-up-school-search">School</Label>
              <Input
                id="follow-up-school-search"
                value={leadSearch}
                onChange={(event) => setLeadSearch(event.target.value)}
                placeholder="Search your recent leads"
              />
              <Select
                aria-label="Select school lead"
                value={leadId}
                onChange={(event) => setLeadId(event.target.value)}
                required
              >
                <option value="">Choose a school</option>
                {filteredLeads.map((lead) => (
                  <option key={lead.id} value={lead.id}>
                    {lead.schoolName} · {lead.city} · {lead.leadCode}
                  </option>
                ))}
              </Select>
              {leads.length === 0 && (
                <p className="text-secondary text-sm">
                  No eligible school leads are available for follow-up.
                </p>
              )}
              {leads.length >= 100 && (
                <p className="text-secondary text-xs">
                  Showing the 100 most recently updated eligible schools.
                </p>
              )}
            </div>
          )}
          {selectedLead && (
            <p className="bg-muted rounded-lg p-3 text-sm">
              {selectedLead.schoolName} · {selectedLead.city}
            </p>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="follow-up-type">Follow-up type</Label>
            <Select
              id="follow-up-type"
              value={followUpType}
              onChange={(event) =>
                setFollowUpType(
                  event.target.value as keyof typeof FOLLOW_UP_TYPE_LABELS,
                )
              }
            >
              {Object.entries(FOLLOW_UP_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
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
                onClick={() => chooseQuickDate(days)}
                disabled={days === 0 && !canScheduleLaterToday}
              >
                {label}
              </Button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="follow-up-date">Date</Label>
              <Input
                id="follow-up-date"
                type="date"
                value={scheduledDate}
                onChange={(event) => setScheduledDate(event.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="follow-up-time">Time</Label>
              <Input
                id="follow-up-time"
                type="time"
                value={scheduledTime}
                onChange={(event) => setScheduledTime(event.target.value)}
                required
              />
            </div>
          </div>
          {preview && (
            <p className="text-sm">
              This task will be due <strong>{preview}</strong> ({timeZone}).
            </p>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="follow-up-priority">Priority (optional)</Label>
            <Select
              id="follow-up-priority"
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
            >
              <option value="">No priority</option>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="follow-up-notes">Short note (optional)</Label>
            <Textarea
              id="follow-up-notes"
              value={notes}
              maxLength={1000}
              onChange={(event) => setNotes(event.target.value)}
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
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !selectedLead}>
              {pending && (
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
              )}
              Schedule
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
