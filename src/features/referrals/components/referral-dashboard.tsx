"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Copy, ExternalLink, QrCode, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function ReferralDashboard({
  referralCode,
  referralUrl,
  qrCodeDataUrl,
  isActive,
}: {
  referralCode: string;
  referralUrl: string;
  qrCodeDataUrl: string;
  isActive: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(referralUrl);
      setCopied(true);
      toast.success("Referral link copied.");
    } catch {
      toast.error("Clipboard access is unavailable.");
    }
  }

  async function shareLink() {
    const message = `Explore ArclivoLabs School ERP and request a demonstration: ${referralUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: "ArclivoLabs School ERP",
          text: message,
          url: referralUrl,
        });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    await copyLink();
  }

  return (
    <Card className="grid gap-5 p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="min-w-0 space-y-3">
        <div className="flex items-center gap-2">
          <QrCode className="text-primary size-5" aria-hidden="true" />
          <h2 className="font-semibold">Your school referral link</h2>
        </div>
        <p className="text-secondary text-sm">
          Referral code:{" "}
          <span className="text-foreground font-mono font-semibold">
            {referralCode}
          </span>
        </p>
        <p className="border-border bg-muted rounded-lg border px-3 py-2.5 text-sm break-all">
          {referralUrl}
        </p>
        {!isActive && (
          <p className="text-danger text-sm">
            This referral link has been deactivated. Contact an administrator.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={() => void copyLink()}
            disabled={!isActive}
          >
            <Copy className="size-4" aria-hidden="true" />
            {copied ? "Copied" : "Copy link"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void shareLink()}
            disabled={!isActive}
          >
            <Share2 className="size-4" aria-hidden="true" />
            Share
          </Button>
          <a
            href={referralUrl}
            target="_blank"
            rel="noreferrer"
            className="border-border bg-card hover:bg-muted inline-flex min-h-11 items-center gap-2 rounded-lg border px-4 text-sm font-medium"
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            Preview
          </a>
        </div>
        <Link
          href="/partner/resources/referral/history"
          className="text-primary inline-flex text-sm font-medium underline"
        >
          View referral history
        </Link>
      </div>
      <a
        href={qrCodeDataUrl}
        download={`${referralCode}-qr.png`}
        className="mx-auto block w-40 rounded-xl border p-2 sm:mx-0"
        aria-label={`Download QR code for ${referralCode}`}
      >
        <Image
          src={qrCodeDataUrl}
          alt={`QR code for referral ${referralCode}`}
          width={144}
          height={144}
          unoptimized
          className="size-36"
        />
        <span className="text-secondary block pt-1 text-center text-xs">
          Download QR
        </span>
      </a>
    </Card>
  );
}
