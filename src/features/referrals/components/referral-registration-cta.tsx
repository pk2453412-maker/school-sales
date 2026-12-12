"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { createPublicReferralRegistrationLinkAction } from "@/features/registrations/actions/registrations";

export function ReferralRegistrationCta({
  referralCode,
  className,
}: {
  referralCode: string;
  className?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function startRegistration() {
    if (pending) return;
    setPending(true);
    try {
      const result =
        await createPublicReferralRegistrationLinkAction(referralCode);
      if (result.kind === "success") {
        router.push(result.url);
        return;
      }
      toast.error(
        result.kind === "rate_limited"
          ? "Please wait before starting another registration."
          : "This referral link is unavailable. Please contact ArclivoLabs.",
      );
    } catch {
      toast.error("We couldn't start the registration. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      type="button"
      className={className}
      disabled={pending}
      onClick={() => void startRegistration()}
    >
      {pending ? "Preparing registration…" : "Register your school"}
      <ArrowRight className="size-4" aria-hidden="true" />
    </Button>
  );
}
