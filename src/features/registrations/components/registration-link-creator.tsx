"use client";

import { useState } from "react";
import { Copy, FileText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { createPartnerRegistrationLinkAction } from "@/features/registrations/actions/partner-registrations";

type EligibleQuotation = {
  id: string;
  quotationNumber: string;
  totalAmount: string;
  currency: string;
  validUntil: string;
};

export function RegistrationLinkCreator({
  leadId,
  quotations,
}: {
  leadId: string;
  quotations: EligibleQuotation[];
}) {
  const [quotationId, setQuotationId] = useState(quotations[0]?.id ?? "");
  const [url, setUrl] = useState("");
  const [pending, setPending] = useState(false);

  async function createLink() {
    if (!quotationId || pending) return;
    setPending(true);
    try {
      const result = await createPartnerRegistrationLinkAction({
        leadId,
        quotationId,
      });
      if (result.kind === "success") {
        setUrl(result.url);
        await navigator.clipboard.writeText(result.url);
        toast.success("Secure registration link copied.");
      } else if (result.kind === "already_submitted") {
        toast.message(
          `Registration ${result.registrationCode} is already in progress.`,
        );
      } else {
        toast.error(
          result.kind === "quotation_not_accepted"
            ? "Only an administrator-verified accepted quotation can start registration."
            : result.kind === "rate_limited"
              ? "Please wait before creating another link."
              : "We couldn't create the registration link.",
        );
      }
    } catch {
      toast.error("We couldn't create or copy the registration link.");
    } finally {
      setPending(false);
    }
  }

  if (!quotations.length) {
    return (
      <Card className="space-y-2 border-dashed p-5">
        <h2 className="font-semibold">An accepted quotation is required</h2>
        <p className="text-secondary text-sm leading-6">
          Client registration starts only after an administrator verifies
          acceptance of an eligible quotation.
        </p>
      </Card>
    );
  }

  return (
    <Card className="space-y-4 p-5">
      <div>
        <h2 className="font-semibold">Start school registration</h2>
        <p className="text-secondary mt-1 text-sm leading-6">
          Choose a verified accepted quotation. The school can review and
          correct prefilled contact details before submission.
        </p>
      </div>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">Accepted quotation</span>
        <select
          value={quotationId}
          onChange={(event) => {
            setQuotationId(event.target.value);
            setUrl("");
          }}
          className="border-border bg-card text-foreground h-11 w-full rounded-lg border px-3 text-sm"
        >
          {quotations.map((quotation) => (
            <option key={quotation.id} value={quotation.id}>
              {quotation.quotationNumber} · {quotation.totalAmount}{" "}
              {quotation.currency}
            </option>
          ))}
        </select>
      </label>
      <Button
        type="button"
        disabled={pending || !quotationId}
        onClick={() => void createLink()}
      >
        <FileText className="size-4" aria-hidden="true" />
        {pending ? "Creating…" : "Create secure registration link"}
      </Button>
      {url && (
        <div className="space-y-2">
          <p className="text-secondary text-sm break-all" role="status">
            {url}
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                toast.success("Registration link copied.");
              } catch {
                toast.error("Clipboard access is unavailable.");
              }
            }}
          >
            <Copy className="size-4" aria-hidden="true" />
            Copy link
          </Button>
        </div>
      )}
    </Card>
  );
}
