"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { updateReferralLinkStatusAction } from "@/features/referrals/actions/admin-referrals";

export function AdminReferralLinkCard({
  link,
}: {
  link: {
    id: string;
    referralCode: string;
    campaignName: string | null;
    isActive: boolean;
    expiresAt: Date | null;
    createdAt: Date;
    partner: {
      partnerCode: string;
      user: { fullName: string; status: string };
    };
    _count: { visits: number; registrations: number };
  };
}) {
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  async function toggle() {
    if (pending || reason.trim().length < 5) {
      toast.error("Add a reason of at least five characters.");
      return;
    }
    const next = !link.isActive;
    if (
      !window.confirm(
        `${next ? "Activate" : "Deactivate"} referral ${link.referralCode}?`,
      )
    )
      return;
    setPending(true);
    try {
      const result = await updateReferralLinkStatusAction({
        linkId: link.id,
        isActive: next,
        reason,
      });
      if (result.kind === "success") {
        toast.success(`Referral link ${next ? "activated" : "deactivated"}.`);
        window.location.reload();
      } else {
        toast.error(
          result.kind === "partner_unavailable"
            ? "Only non-expired links for active partners can be activated."
            : "Referral link status could not be changed.",
        );
      }
    } catch {
      toast.error("Referral link update failed.");
    } finally {
      setPending(false);
    }
  }
  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">{link.referralCode}</h2>
          <p className="text-secondary mt-1 text-sm">
            {link.partner.user.fullName} · {link.partner.partnerCode} · Account{" "}
            {link.partner.user.status.toLowerCase()}
          </p>
        </div>
        <span className="bg-muted rounded-full px-3 py-1 text-xs">
          {link.isActive ? "Active" : "Inactive"}
        </span>
      </div>
      <p className="text-secondary text-sm">
        {link.campaignName ?? "Referral link"} · {link._count.visits} unique
        sessions · {link._count.registrations} registrations · created{" "}
        {link.createdAt.toLocaleDateString("en-IN")}
      </p>
      {link.expiresAt && (
        <p className="text-secondary text-xs">
          Expires {link.expiresAt.toLocaleDateString("en-IN")}
        </p>
      )}
      <label className="block space-y-1">
        <span className="text-sm font-medium">Required reason</span>
        <input
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={2000}
          className="border-border bg-card h-11 w-full rounded-lg border px-3 text-sm"
        />
      </label>
      <Button
        type="button"
        variant={link.isActive ? "danger" : "outline"}
        disabled={
          pending || (!link.isActive && link.partner.user.status !== "ACTIVE")
        }
        onClick={() => void toggle()}
      >
        {link.isActive ? "Deactivate link" : "Activate link"}
      </Button>
    </Card>
  );
}
