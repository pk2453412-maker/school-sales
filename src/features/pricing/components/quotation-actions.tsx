"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  cancelQuotationAction,
  createQuotationShareAction,
  issueQuotationAction,
  reportQuotationAcceptanceAction,
  revokeQuotationSharesAction,
} from "@/features/pricing/actions/quotations";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

type QuotationActionsProps = {
  leadId: string;
  quotationId: string;
  quotationNumber: string;
  schoolName: string;
  partnerName: string;
  status: string;
  validUntil: string;
  hasPdf: boolean;
  hasActiveShare: boolean;
};

function resultMessage(kind: string) {
  const messages: Record<string, string> = {
    not_found: "This quotation is no longer available.",
    invalid_status:
      "This action is not available for the current quotation status.",
    invalid_transition: "The quotation status changed. Refresh and try again.",
    expired: "This quotation has expired and cannot be accepted.",
    discount_pending: "An administrator must review the discount first.",
    discount_rejected: "The requested discount was rejected.",
    company_details_missing:
      "An administrator must complete company details before issuing.",
    terms_missing:
      "An administrator must configure quotation terms before issuing.",
    conflict:
      "The quotation changed while you were acting. Refresh and try again.",
    invalid_link: "A secure share link could not be created.",
    validation_error: "Please check the information and try again.",
    rate_limited: "Too many requests. Wait a moment and try again.",
    error: "We couldn't complete that quotation action.",
  };
  return messages[kind] ?? "We couldn't complete that quotation action.";
}

export function QuotationActions({
  leadId,
  quotationId,
  quotationNumber,
  schoolName,
  partnerName,
  status,
  validUntil,
  hasPdf,
  hasActiveShare,
}: QuotationActionsProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [message, setMessage] = useState(
    `Hello Sir/Ma'am,\n\nThank you for your interest in ArclivoLabs School Management Software.\n\nPlease find the quotation prepared according to your school's requirements${shareUrl ? `: ${shareUrl}` : "."}\n\nPlease let me know if you would like to discuss anything further.\n\nRegards,\n${partnerName}\nArclivoLabs`,
  );
  const [acceptanceNote, setAcceptanceNote] = useState("");

  async function runAction(action: () => Promise<{ kind: string }>) {
    if (busy) return null;
    setBusy(true);
    try {
      const result = await action();
      if (result.kind === "success") {
        toast.success("Quotation updated.");
        router.refresh();
      } else {
        toast.error(resultMessage(result.kind));
      }
      return result;
    } catch {
      toast.error("We couldn't complete that quotation action.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function createShareLink() {
    setBusy(true);
    try {
      const result = await createQuotationShareAction({ quotationId });
      if (result.kind !== "success") {
        toast.error(resultMessage(result.kind));
        return;
      }
      setShareUrl(result.url);
      setMessage((current) =>
        current.replace(/(requirements)(?:\:.*)?\n\n/, `$1: ${result.url}\n\n`),
      );
      await navigator.clipboard.writeText(result.url);
      toast.success("Secure quotation link copied.");
      router.refresh();
    } catch {
      toast.error("We couldn't create or copy the secure link.");
    } finally {
      setBusy(false);
    }
  }

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(message);
      toast.success("Message copied.");
    } catch {
      toast.error("Clipboard access is unavailable.");
    }
  }

  const expired = new Date(validUntil).getTime() <= Date.now();
  const canIssue = status === "DRAFT";
  const canReportAcceptance = status === "ISSUED" && !expired;
  const canShare = ["ISSUED", "ACCEPTANCE_REPORTED", "ACCEPTED"].includes(
    status,
  );
  const canCancel = ["DRAFT", "ISSUED", "REJECTED"].includes(status);

  return (
    <section className="space-y-3">
      {canIssue && (
        <Button
          type="button"
          disabled={busy}
          onClick={() =>
            void runAction(() => issueQuotationAction({ leadId, quotationId }))
          }
        >
          Issue quotation
        </Button>
      )}
      {hasPdf && (
        <a
          className="border-border bg-card hover:bg-muted inline-flex min-h-11 items-center justify-center rounded-lg border px-4 font-medium"
          href={`/api/quotations/${quotationId}/pdf`}
        >
          Download PDF
        </a>
      )}
      {canShare && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void createShareLink()}
            >
              Create secure link
            </Button>
            {hasActiveShare && (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void runAction(() =>
                    revokeQuotationSharesAction({ leadId, quotationId }),
                  )
                }
              >
                Revoke links
              </Button>
            )}
          </div>
          {shareUrl && (
            <p className="text-secondary text-sm break-all" role="status">
              {shareUrl}
            </p>
          )}
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Editable message</span>
            <Textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              rows={7}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => void copyMessage()}
            >
              Copy message
            </Button>
            <a
              className="border-border bg-card hover:bg-muted inline-flex min-h-11 items-center justify-center rounded-lg border px-4 text-sm font-medium"
              href={`https://wa.me/?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noreferrer"
            >
              Open WhatsApp
            </a>
            <a
              className="border-border bg-card hover:bg-muted inline-flex min-h-11 items-center justify-center rounded-lg border px-4 text-sm font-medium"
              href={`mailto:?subject=${encodeURIComponent(`ArclivoLabs quotation ${quotationNumber} for ${schoolName}`)}&body=${encodeURIComponent(message)}`}
            >
              Open email
            </a>
          </div>
        </div>
      )}
      {canReportAcceptance && (
        <div className="space-y-2">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Verbal acceptance note</span>
            <Textarea
              value={acceptanceNote}
              onChange={(event) => setAcceptanceNote(event.target.value)}
              placeholder="Record who confirmed and when."
              maxLength={1000}
              rows={3}
            />
          </label>
          <Button
            type="button"
            variant="outline"
            disabled={busy || acceptanceNote.trim().length < 5}
            onClick={() =>
              void runAction(() =>
                reportQuotationAcceptanceAction({
                  quotationId,
                  note: acceptanceNote,
                }),
              )
            }
          >
            Report verbal acceptance
          </Button>
        </div>
      )}
      {canCancel && (
        <Button
          type="button"
          variant="danger"
          disabled={busy}
          onClick={() => {
            if (
              window.confirm("Cancel this quotation? This cannot be undone.")
            ) {
              void runAction(() =>
                cancelQuotationAction({ leadId, quotationId }),
              );
            }
          }}
        >
          Cancel quotation
        </Button>
      )}
      {status === "ACCEPTED" && (
        <p className="text-success text-sm">
          Acceptance verified by an administrator. This is not a payment or
          subscription record.
        </p>
      )}
    </section>
  );
}
