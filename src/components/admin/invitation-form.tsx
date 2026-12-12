"use client";

import { useActionState, useState } from "react";
import { Check, Copy, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createPartnerInvitationAction } from "@/features/auth/actions";

const initialState: {
  inviteUrl?: string;
  emailStatus?: "sent" | "not_configured" | "failed" | "skipped";
  emailError?: string;
  error?: string;
} = {};

export function InvitationForm({
  smtpConfigured = false,
}: {
  smtpConfigured?: boolean;
}) {
  const [state, action, pending] = useActionState(
    createPartnerInvitationAction,
    initialState,
  );
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");

  async function copyInvitation() {
    if (!state.inviteUrl) return;
    setCopyError("");
    try {
      await navigator.clipboard.writeText(state.inviteUrl);
      setCopied(true);
    } catch {
      setCopied(false);
      setCopyError("Copy was unavailable. Select and copy the link manually.");
    }
  }

  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="inviteEmail">Partner email address</Label>
          <Input
            id="inviteEmail"
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            placeholder="partner@example.com"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="inviteName">Partner name (optional)</Label>
          <Input
            id="inviteName"
            name="recipientName"
            type="text"
            maxLength={120}
            placeholder="Full name for email greeting"
          />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="sendEmail"
          defaultChecked={smtpConfigured}
          disabled={!smtpConfigured}
          className="border-border size-4 rounded"
        />
        <span>
          Send invitation email automatically
          {!smtpConfigured && (
            <span className="text-secondary ml-1 text-xs">
              (SMTP not configured — copy link below)
            </span>
          )}
        </span>
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      <Button type="submit" variant="outline" disabled={pending}>
        <UserPlus aria-hidden="true" className="size-4" />
        {pending ? "Creating invitation..." : "Create invitation"}
      </Button>
      {state.inviteUrl && (
        <div className="border-border bg-muted space-y-2 rounded-lg border p-3">
          <p className="text-sm font-medium">
            Share this one-time link within 7 days
          </p>
          {state.emailStatus === "sent" && (
            <p className="text-success text-xs font-medium">
              Invitation email sent via SMTP.
            </p>
          )}
          {state.emailStatus === "not_configured" && (
            <p className="text-warning text-xs">
              Email delivery is not configured; share this link securely.
            </p>
          )}
          {state.emailStatus === "failed" && (
            <p className="text-danger text-xs">
              Email delivery failed ({state.emailError ?? "SMTP error"}); share
              this link securely.
            </p>
          )}
          <div className="flex gap-2">
            <Input
              readOnly
              aria-label="Invitation link"
              value={state.inviteUrl}
            />
            <Button
              type="button"
              variant="outline"
              aria-label="Copy invitation link"
              onClick={copyInvitation}
            >
              {copied ? (
                <Check aria-hidden="true" className="size-4" />
              ) : (
                <Copy aria-hidden="true" className="size-4" />
              )}
            </Button>
          </div>
        </div>
      )}
      {copyError && (
        <p role="alert" className="text-sm text-red-600">
          {copyError}
        </p>
      )}
    </form>
  );
}
