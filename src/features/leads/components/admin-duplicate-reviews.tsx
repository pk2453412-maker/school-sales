"use client";

import { useState, useTransition } from "react";
import type { LeadDuplicateReviewStatus } from "@prisma/client";
import { CheckCircle2, LoaderCircle, ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Textarea } from "@/components/ui/textarea";
import { resolveDuplicateReviewAction } from "@/features/leads/actions/admin-leads";

export type AdminDuplicateReviewItem = {
  id: string;
  schoolName: string;
  phone: string;
  city: string;
  state: string | null;
  address: string | null;
  udiseCode: string | null;
  reason: string;
  status: LeadDuplicateReviewStatus;
  resolutionNote: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  requestedBy: { fullName: string };
  reviewedBy?: { fullName: string } | null;
  lead: { id: string; leadCode: string; schoolName: string };
};

type Resolution = "CONFIRMED_DUPLICATE" | "SEPARATE_CAMPUS";

export function AdminDuplicateReviews({
  reviews,
}: {
  reviews: AdminDuplicateReviewItem[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [resolution, setResolution] = useState<{
    reviewId: string;
    status: Resolution;
    schoolName: string;
  } | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  function resolve() {
    if (!resolution) return;
    startTransition(async () => {
      try {
        const result = await resolveDuplicateReviewAction({
          requestId: resolution.reviewId,
          status: resolution.status,
          resolutionNote: note,
        });
        if (result.kind === "success") {
          toast.success(
            resolution.status === "CONFIRMED_DUPLICATE"
              ? "Duplicate review resolved."
              : "School branch review resolved.",
          );
          setNote("");
          router.refresh();
        } else {
          setError(
            "message" in result
              ? result.message
              : "This review has already been resolved.",
          );
        }
      } catch {
        setError("Network error. Please try again.");
      } finally {
        setResolution(null);
      }
    });
  }

  if (!reviews.length) {
    return (
      <Card className="flex items-center gap-3 p-4">
        <CheckCircle2 className="text-success size-5" aria-hidden="true" />
        <p className="text-sm">No pending duplicate review requests.</p>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {reviews.map((review) => (
        <Card key={review.id} className="space-y-4 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <ShieldAlert
              className="text-warning mt-0.5 size-5 shrink-0"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{review.schoolName}</p>
              <p className="text-secondary mt-1 text-sm">
                Duplicate candidate: {review.lead.schoolName} ·{" "}
                {review.lead.leadCode}
              </p>
            </div>
            {review.status !== "OPEN" && (
              <span className="bg-muted text-secondary rounded-full px-2.5 py-1 text-xs">
                {review.status === "CONFIRMED_DUPLICATE"
                  ? "Confirmed duplicate"
                  : "Separate campus"}
              </span>
            )}
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-secondary text-xs">Requesting partner</dt>
              <dd className="mt-1">{review.requestedBy.fullName}</dd>
            </div>
            <div>
              <dt className="text-secondary text-xs">Submitted school phone</dt>
              <dd className="mt-1">{review.phone}</dd>
            </div>
            <div>
              <dt className="text-secondary text-xs">Submitted location</dt>
              <dd className="mt-1">
                {[review.city, review.state, review.address]
                  .filter(Boolean)
                  .join(", ")}
              </dd>
            </div>
            {review.udiseCode && (
              <div>
                <dt className="text-secondary text-xs">Submitted UDISE code</dt>
                <dd className="mt-1">{review.udiseCode}</dd>
              </div>
            )}
            <div className="sm:col-span-2">
              <dt className="text-secondary text-xs">Partner’s reason</dt>
              <dd className="mt-1 whitespace-pre-wrap">{review.reason}</dd>
            </div>
            {review.resolutionNote && (
              <div className="sm:col-span-2">
                <dt className="text-secondary text-xs">Resolution note</dt>
                <dd className="mt-1 whitespace-pre-wrap">
                  {review.resolutionNote}
                </dd>
              </div>
            )}
            {review.reviewedAt && (
              <div>
                <dt className="text-secondary text-xs">Reviewed</dt>
                <dd className="mt-1">
                  {review.reviewedBy?.fullName ?? "Administrator"} ·{" "}
                  {new Intl.DateTimeFormat("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(review.reviewedAt)}
                </dd>
              </div>
            )}
          </dl>
          {review.status === "OPEN" && (
            <div className="border-border flex flex-col gap-2 border-t pt-3 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => {
                  setError("");
                  setResolution({
                    reviewId: review.id,
                    status: "CONFIRMED_DUPLICATE",
                    schoolName: review.schoolName,
                  });
                  setNote("");
                }}
              >
                Confirm duplicate
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => {
                  setError("");
                  setResolution({
                    reviewId: review.id,
                    status: "SEPARATE_CAMPUS",
                    schoolName: review.schoolName,
                  });
                  setNote("");
                }}
              >
                Mark as separate campus
              </Button>
            </div>
          )}
        </Card>
      ))}
      {error && (
        <p
          role="alert"
          className="bg-danger/10 text-danger rounded-lg p-3 text-sm"
        >
          {error}
        </p>
      )}
      <ConfirmationDialog
        open={resolution !== null}
        title={
          resolution?.status === "CONFIRMED_DUPLICATE"
            ? "Confirm this duplicate?"
            : "Mark this as a separate campus?"
        }
        description={
          resolution?.status === "CONFIRMED_DUPLICATE"
            ? `The submitted school appears to match ${resolution.schoolName}.`
            : "The partner can retry creating the school as a separate campus."
        }
        onClose={() => setResolution(null)}
        onConfirm={resolve}
        confirmLabel={pending ? "Saving..." : "Confirm decision"}
      >
        <label className="mt-4 grid gap-1.5 text-sm font-medium">
          Resolution note (optional)
          <Textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={500}
            rows={3}
            disabled={pending}
          />
        </label>
      </ConfirmationDialog>
      {pending && (
        <LoaderCircle className="sr-only animate-spin" aria-hidden="true" />
      )}
    </div>
  );
}
