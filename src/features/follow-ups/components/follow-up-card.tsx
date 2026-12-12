"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  Check,
  Mail,
  MapPin,
  MessageCircle,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Textarea } from "@/components/ui/textarea";
import { CallButton } from "@/features/calling/components/call-button";
import {
  cancelFollowUpAction,
  completeFollowUpAction,
} from "@/features/follow-ups/actions/follow-ups";
import type { FollowUpListRecord } from "@/features/follow-ups/follow-up.types";
import { RescheduleFollowUpDialog } from "@/features/follow-ups/components/reschedule-follow-up-dialog";
import {
  isIndianMobile,
  normalizeIndianPhone,
} from "@/features/leads/lead.utils";

const TYPE_LABELS = {
  CALL: "Call",
  WHATSAPP: "WhatsApp",
  EMAIL: "Email",
  SCHOOL_VISIT: "School visit",
  DEMO_DISCUSSION: "Demo discussion",
  PRICING_DISCUSSION: "Pricing discussion",
  OTHER: "Other",
} as const;

export function FollowUpCard({
  followUp,
  timeZone,
  now,
}: {
  followUp: FollowUpListRecord;
  timeZone: string;
  now: Date;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const isPending = followUp.status === "PENDING";
  const overdue = isPending && followUp.scheduledAt < now;
  const whatsappNumber = normalizeIndianPhone(followUp.lead.primaryPhone);
  const whatsappUrl = whatsappNumber
    ? `https://wa.me/91${whatsappNumber}`
    : null;
  const formatDate = (date: Date) =>
    new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone,
    }).format(date);

  async function complete() {
    if (pending) return;
    setPending(true);
    try {
      const result = await completeFollowUpAction({
        followUpId: followUp.id,
        expectedUpdatedAt: followUp.updatedAt.toISOString(),
      });
      if (result.kind === "success" || result.kind === "already_completed") {
        toast.success("Follow-up marked done.");
        router.refresh();
      } else {
        toast.error(
          result.kind === "conflict"
            ? "This task changed. Refresh and try again."
            : "Unable to update this task.",
        );
        setPending(false);
      }
    } catch {
      toast.error("Network error. Please try again.");
      setPending(false);
    }
  }

  async function cancel() {
    if (pending) return;
    setPending(true);
    try {
      const result = await cancelFollowUpAction({
        followUpId: followUp.id,
        expectedUpdatedAt: followUp.updatedAt.toISOString(),
        reason: cancelReason,
      });
      if (result.kind === "success" || result.kind === "already_cancelled") {
        toast.success("Follow-up cancelled.");
        router.refresh();
      } else {
        toast.error("This task changed. Refresh and try again.");
        setPending(false);
      }
    } catch {
      toast.error("Network error. Please try again.");
      setPending(false);
    }
  }

  return (
    <>
      <Card
        className={`space-y-4 p-4 sm:p-5 ${overdue ? "border-danger/50" : ""}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <a
              href={`/partner/leads/${followUp.leadId}`}
              className="font-semibold hover:underline"
            >
              {followUp.lead.schoolName}
            </a>
            <p className="text-secondary mt-1 flex items-center gap-1.5 text-sm">
              <MapPin className="size-4" aria-hidden="true" />
              {followUp.lead.city}
              {followUp.lead.contactPersonName
                ? ` · ${followUp.lead.contactPersonName}`
                : ""}
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
              overdue
                ? "bg-danger/10 text-danger"
                : followUp.status === "COMPLETED"
                  ? "bg-success/10 text-success"
                  : followUp.status === "CANCELLED"
                    ? "bg-muted text-secondary"
                    : "bg-primary/10 text-primary"
            }`}
          >
            {overdue ? "Overdue" : followUp.status.toLowerCase()}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <span className="inline-flex items-center gap-1.5">
            <CalendarClock
              className="text-secondary size-4"
              aria-hidden="true"
            />
            <time dateTime={followUp.scheduledAt.toISOString()}>
              {formatDate(followUp.scheduledAt)}
            </time>
          </span>
          <span className="text-secondary">
            {TYPE_LABELS[followUp.followUpType]}
          </span>
          {followUp.priority === "HIGH" && (
            <span className="text-warning">High priority</span>
          )}
        </div>
        {followUp.notes && (
          <p className="text-secondary text-sm whitespace-pre-wrap">
            {followUp.notes}
          </p>
        )}
        {followUp.status === "COMPLETED" && followUp.completedAt && (
          <p className="text-secondary text-xs">
            Completed {formatDate(followUp.completedAt)}
          </p>
        )}
        {followUp.status === "CANCELLED" && followUp.cancelledAt && (
          <p className="text-secondary text-xs">
            Cancelled {formatDate(followUp.cancelledAt)}
            {followUp.cancellationReason
              ? ` · ${followUp.cancellationReason}`
              : ""}
          </p>
        )}

        {isPending && (
          <div className="border-border flex flex-wrap items-center gap-2 border-t pt-3">
            {followUp.followUpType === "CALL" ? (
              <CallButton
                leadId={followUp.leadId}
                schoolName={followUp.lead.schoolName}
                contactPersonName={followUp.lead.contactPersonName}
                phone={followUp.lead.primaryPhone}
                alternatePhone={followUp.lead.alternatePhone}
                phoneNeedsVerification={followUp.lead.phoneNeedsVerification}
                optedOut={Boolean(followUp.lead.contactOptOutAt)}
                followUpId={followUp.id}
                timeZone={timeZone}
              />
            ) : (
              <>
                {!followUp.lead.contactOptOutAt &&
                  followUp.followUpType === "WHATSAPP" &&
                  isIndianMobile(followUp.lead.primaryPhone) &&
                  whatsappUrl && (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="border-border bg-card hover:bg-muted inline-flex min-h-11 items-center gap-2 rounded-lg border px-4 font-medium"
                    >
                      <MessageCircle className="size-4" aria-hidden="true" />
                      Open WhatsApp
                    </a>
                  )}
                {!followUp.lead.contactOptOutAt &&
                  followUp.followUpType === "EMAIL" &&
                  followUp.lead.email && (
                    <a
                      href={`mailto:${followUp.lead.email}`}
                      className="border-border bg-card hover:bg-muted inline-flex min-h-11 items-center gap-2 rounded-lg border px-4 font-medium"
                    >
                      <Mail className="size-4" aria-hidden="true" />
                      Open email
                    </a>
                  )}
                <Button
                  type="button"
                  onClick={() => void complete()}
                  disabled={pending}
                  variant="primary"
                >
                  <Check className="size-4" aria-hidden="true" />
                  Mark done
                </Button>
              </>
            )}
            <RescheduleFollowUpDialog
              followUpId={followUp.id}
              updatedAt={followUp.updatedAt}
              scheduledAt={followUp.scheduledAt}
              timeZone={timeZone}
            />
            <Button
              type="button"
              variant="ghost"
              onClick={() => setConfirmCancel(true)}
              disabled={pending}
              aria-label={`Cancel follow-up for ${followUp.lead.schoolName}`}
            >
              <X className="size-4" aria-hidden="true" />
              Cancel
            </Button>
          </div>
        )}
      </Card>

      <ConfirmationDialog
        open={confirmCancel}
        title="Cancel this follow-up?"
        description="The task will stay in the activity history."
        confirmLabel="Cancel follow-up"
        onClose={() => setConfirmCancel(false)}
        onConfirm={() => void cancel()}
      >
        <div className="mt-4">
          <label
            htmlFor={`cancel-reason-${followUp.id}`}
            className="mb-1.5 block text-sm font-medium"
          >
            Reason (optional)
          </label>
          <Textarea
            id={`cancel-reason-${followUp.id}`}
            maxLength={500}
            rows={2}
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
          />
        </div>
      </ConfirmationDialog>
    </>
  );
}
