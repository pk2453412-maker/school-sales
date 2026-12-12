"use client";

import { useEffect, useState } from "react";
import { Copy, Phone } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { CallResultDialog } from "@/features/calling/components/call-result-dialog";
import {
  isIndianMobile,
  normalizeIndianPhone,
  toIndianE164,
} from "@/features/leads/lead.utils";

export function CallButton({
  leadId,
  schoolName,
  contactPersonName,
  phone,
  alternatePhone,
  phoneNeedsVerification,
  optedOut,
  followUpId,
  timeZone,
  compact = false,
}: {
  leadId: string;
  schoolName: string;
  contactPersonName: string | null;
  phone: string;
  alternatePhone: string | null;
  phoneNeedsVerification: boolean;
  optedOut: boolean;
  followUpId?: string;
  timeZone: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [callWasLaunched, setCallWasLaunched] = useState(false);
  const safePhone = toIndianE164(phone);
  const whatsappNumber = normalizeIndianPhone(phone);
  const whatsappUrl =
    whatsappNumber && isIndianMobile(phone)
      ? `https://wa.me/91${whatsappNumber}`
      : null;

  useEffect(() => {
    function onVisibilityChange() {
      if (document.visibilityState === "visible" && callWasLaunched) {
        setCallWasLaunched(false);
        setOpen(true);
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [callWasLaunched]);

  async function copyNumber(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Phone number copied.");
    } catch {
      toast.error("Unable to copy the phone number on this device.");
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {!optedOut && !phoneNeedsVerification && safePhone ? (
          <a
            href={`tel:${safePhone}`}
            onClick={() => setCallWasLaunched(true)}
            className={buttonVariants({
              variant: "primary",
              size: compact ? "icon" : "default",
            })}
            aria-label={compact ? `Call ${schoolName}` : undefined}
          >
            <Phone className="size-4" aria-hidden="true" />
            {!compact && "Call school"}
          </a>
        ) : (
          <Button
            type="button"
            variant="outline"
            size={compact ? "icon" : "default"}
            disabled
            aria-label={
              optedOut
                ? "Contact disabled by school request"
                : phoneNeedsVerification
                  ? "Phone number needs verification"
                  : "Phone number unavailable"
            }
          >
            <Phone className="size-4" aria-hidden="true" />
            {!compact &&
              (optedOut
                ? "No further contact"
                : phoneNeedsVerification
                  ? "Verify number"
                  : "No number")}
          </Button>
        )}
        {!optedOut && (
          <Button
            type="button"
            variant="outline"
            size={compact ? "icon" : "default"}
            aria-label={`Copy ${schoolName} phone number`}
            onClick={() => void copyNumber(phone)}
          >
            <Copy className="size-4" aria-hidden="true" />
            {!compact && "Copy number"}
          </Button>
        )}
        {!optedOut && !phoneNeedsVerification && whatsappUrl && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({
              variant: "outline",
              size: compact ? "icon" : "default",
            })}
            aria-label={`Open WhatsApp for ${schoolName}`}
          >
            {compact ? "WA" : "WhatsApp"}
          </a>
        )}
        <Button
          type="button"
          variant={compact ? "ghost" : "outline"}
          size={compact ? "sm" : "default"}
          disabled={optedOut && !followUpId}
          onClick={() => setOpen(true)}
        >
          Log result
        </Button>
      </div>
      <CallResultDialog
        open={open}
        onClose={() => setOpen(false)}
        leadId={leadId}
        schoolName={schoolName}
        contactPersonName={contactPersonName}
        hasAlternatePhone={Boolean(alternatePhone)}
        followUpId={followUpId}
        timeZone={timeZone}
      />
    </>
  );
}
