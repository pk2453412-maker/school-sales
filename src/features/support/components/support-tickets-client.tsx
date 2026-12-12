"use client";

import { useActionState } from "react";
import { Paperclip, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  createSupportTicketAction,
  replyPartnerSupportTicketAction,
} from "@/features/support/actions/support";

type TicketRow = {
  id: string;
  ticketCode: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  updatedAt: string;
  messages: {
    id: string;
    senderName: string;
    senderRole: string;
    message: string;
    attachmentFileName: string | null;
    createdAt: string;
  }[];
};

const emptyState: { error?: string; success?: string } = {};

export function NewSupportTicketForm({
  defaultCategory = "PRODUCT_QUESTION",
}: {
  defaultCategory?: string;
}) {
  const [state, action, pending] = useActionState(
    createSupportTicketAction,
    emptyState,
  );
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="ticketSubject">Subject</Label>
          <Input
            id="ticketSubject"
            name="subject"
            required
            placeholder="Brief summary of your request"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="ticketCategory">Category</Label>
            <select
              id="ticketCategory"
              name="category"
              defaultValue={defaultCategory}
              className="border-border bg-card h-11 w-full rounded-lg border px-3 text-sm"
            >
              <option value="PRODUCT_QUESTION">Product question</option>
              <option value="TECHNICAL_ISSUE">Technical issue</option>
              <option value="LEAD_OWNERSHIP_ISSUE">Lead ownership issue</option>
              <option value="CLIENT_ONBOARDING">Client onboarding</option>
              <option value="COMMISSION_ISSUE">Commission issue</option>
              <option value="PAYOUT_ISSUE">Payout issue</option>
              <option value="DATA_CORRECTION">Data correction</option>
              <option value="ACCOUNT_CLOSURE">Account closure</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ticketPriority">Priority</Label>
            <select
              id="ticketPriority"
              name="priority"
              defaultValue="MEDIUM"
              className="border-border bg-card h-11 w-full rounded-lg border px-3 text-sm"
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
            </select>
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="ticketMessage">Message</Label>
        <Textarea
          id="ticketMessage"
          name="message"
          rows={4}
          required
          placeholder="Describe your question or issue clearly. Never include passwords, OTPs, or banking PINs."
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="ticketAttachment">
          Optional attachment (PDF, JPG, PNG, WEBP · max 5 MB)
        </Label>
        <input
          id="ticketAttachment"
          type="file"
          name="attachment"
          accept=".pdf,image/jpeg,image/png,image/webp"
          className="file:bg-muted block w-full max-w-full min-w-0 text-sm file:mr-2 file:rounded-lg file:border-0 file:px-3 file:py-1.5 file:text-xs file:font-medium"
        />
      </div>

      {state.error && (
        <p role="alert" className="text-danger text-sm">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="text-success text-sm font-medium">
          {state.success}
        </p>
      )}

      <Button type="submit" disabled={pending}>
        <Send className="size-4" aria-hidden="true" />
        {pending ? "Submitting ticket..." : "Submit support ticket"}
      </Button>
    </form>
  );
}

export function PartnerTicketThread({ ticket }: { ticket: TicketRow }) {
  const [state, action, pending] = useActionState(
    replyPartnerSupportTicketAction,
    emptyState,
  );
  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-3">
        <div>
          <p className="text-secondary text-xs">
            {ticket.ticketCode} · {ticket.category.replaceAll("_", " ")} ·{" "}
            {ticket.priority}
          </p>
          <h3 className="mt-1 font-semibold">{ticket.subject}</h3>
        </div>
        <span className="bg-muted rounded-full px-3 py-1 text-xs font-medium">
          {ticket.status.replaceAll("_", " ")}
        </span>
      </div>

      <div className="space-y-3">
        {ticket.messages.map((msg) => (
          <div
            key={msg.id}
            className={`rounded-lg p-3 text-sm ${
              msg.senderRole === "ADMIN"
                ? "bg-primary/5 border-primary/20 border"
                : "bg-muted/60"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold">
                {msg.senderName}{" "}
                <span className="text-secondary font-normal">
                  ({msg.senderRole === "ADMIN" ? "Administrator" : "You"})
                </span>
              </span>
              <time className="text-secondary">
                {new Date(msg.createdAt).toLocaleString("en-IN", {
                  timeZone: "Asia/Kolkata",
                })}
              </time>
            </div>
            <p className="mt-1.5 leading-6 whitespace-pre-line">
              {msg.message}
            </p>
            {msg.attachmentFileName && (
              <a
                href={`/api/support/attachments/${msg.id}`}
                className="text-primary mt-2 inline-flex items-center gap-1.5 text-xs font-medium hover:underline"
              >
                <Paperclip className="size-3.5" aria-hidden="true" />
                {msg.attachmentFileName}
              </a>
            )}
          </div>
        ))}
      </div>

      {ticket.status !== "CLOSED" && (
        <form action={action} className="space-y-3 border-t pt-3">
          <input type="hidden" name="ticketId" value={ticket.id} />
          <Textarea
            name="message"
            rows={2}
            required
            placeholder="Write a reply..."
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="file"
              name="attachment"
              accept=".pdf,image/jpeg,image/png,image/webp"
              className="w-full max-w-full min-w-0 text-xs sm:w-auto"
            />
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Sending..." : "Send reply"}
            </Button>
          </div>
          {state.error && <p className="text-danger text-xs">{state.error}</p>}
          {state.success && (
            <p className="text-success text-xs">{state.success}</p>
          )}
        </form>
      )}
    </Card>
  );
}
