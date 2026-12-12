"use client";

import { useActionState } from "react";
import { Paperclip, Send } from "lucide-react";
import type { SupportTicketStatus } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  replyAdminSupportTicketAction,
  updateSupportTicketStatusAction,
} from "@/features/support/actions/support";

type TicketRow = {
  id: string;
  ticketCode: string;
  subject: string;
  category: string;
  priority: string;
  status: SupportTicketStatus;
  partnerName: string;
  partnerCode: string;
  createdAt: string;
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

type ActionFeedback = { error?: string; success?: string };
const INITIAL_FEEDBACK: ActionFeedback = {};

function TicketReplyForm({
  ticketId,
  currentStatus,
}: {
  ticketId: string;
  currentStatus: SupportTicketStatus;
}) {
  const [state, action, pending] = useActionState<ActionFeedback, FormData>(
    (prev, fd) => replyAdminSupportTicketAction(prev, fd),
    INITIAL_FEEDBACK,
  );
  return (
    <form action={action} className="border-border space-y-3 border-t pt-3">
      <input type="hidden" name="ticketId" value={ticketId} />
      <div className="space-y-1">
        <Label htmlFor={`reply-${ticketId}`}>Reply to Partner</Label>
        <Textarea
          id={`reply-${ticketId}`}
          name="message"
          rows={3}
          required
          minLength={2}
          placeholder="Write helpful resolution or next steps..."
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Label htmlFor={`next-status-${ticketId}`} className="text-xs">
            After Reply Set Status:
          </Label>
          <Select
            id={`next-status-${ticketId}`}
            name="status"
            defaultValue={
              currentStatus === "OPEN" ? "WAITING_FOR_PARTNER" : currentStatus
            }
          >
            <option value="IN_PROGRESS">In Progress</option>
            <option value="WAITING_FOR_PARTNER">Waiting for Partner</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
          </Select>
        </div>
        <Button type="submit" size="sm" disabled={pending} className="gap-1.5">
          <Send className="size-3.5" />
          {pending ? "Sending..." : "Send Reply"}
        </Button>
      </div>
      {state?.error && <p className="text-danger text-xs">{state.error}</p>}
      {state?.success && (
        <p className="text-success text-xs">{state.success}</p>
      )}
    </form>
  );
}

export function AdminSupportClient({ tickets }: { tickets: TicketRow[] }) {
  if (tickets.length === 0) {
    return (
      <Card className="p-6">
        <p className="text-secondary text-sm">
          No support tickets match the selected filter.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {tickets.map((ticket) => (
        <Card key={ticket.id} className="space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-foreground font-semibold">
                  {ticket.subject}
                </span>
                <Badge>{ticket.ticketCode}</Badge>
                <Badge>{ticket.category.replaceAll("_", " ")}</Badge>
                <Badge
                  className={
                    ticket.status === "RESOLVED" || ticket.status === "CLOSED"
                      ? "bg-success/10 text-success"
                      : "bg-warning/10 text-warning"
                  }
                >
                  {ticket.status.replaceAll("_", " ")}
                </Badge>
              </div>
              <p className="text-secondary mt-1 text-xs">
                From {ticket.partnerName} ({ticket.partnerCode}) &middot;
                Priority: {ticket.priority} &middot; Updated{" "}
                {new Date(ticket.updatedAt).toLocaleString("en-IN")}
              </p>
            </div>

            <form
              action={updateSupportTicketStatusAction}
              className="flex items-center gap-2"
            >
              <input type="hidden" name="ticketId" value={ticket.id} />
              <Select
                name="status"
                aria-label="Update status"
                defaultValue={ticket.status}
              >
                <option value="OPEN">OPEN</option>
                <option value="IN_PROGRESS">IN_PROGRESS</option>
                <option value="WAITING_FOR_PARTNER">WAITING_FOR_PARTNER</option>
                <option value="RESOLVED">RESOLVED</option>
                <option value="CLOSED">CLOSED</option>
              </Select>
              <Button type="submit" size="sm" variant="outline">
                Set Status
              </Button>
            </form>
          </div>

          <div className="space-y-2.5">
            {ticket.messages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-xl border p-3 text-sm ${
                  msg.senderRole === "ADMIN"
                    ? "border-primary/25 bg-primary/5"
                    : "border-border bg-muted/30"
                }`}
              >
                <div className="text-secondary mb-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-foreground font-medium">
                    {msg.senderName} (
                    {msg.senderRole === "ADMIN" ? "Support Team" : "Partner"})
                  </span>
                  <span>{new Date(msg.createdAt).toLocaleString("en-IN")}</span>
                </div>
                <p className="whitespace-pre-wrap">{msg.message}</p>
                {msg.attachmentFileName && (
                  <a
                    href={`/api/support/attachments/${msg.id}`}
                    className="text-primary mt-2 inline-flex items-center gap-1 text-xs underline"
                  >
                    <Paperclip className="size-3.5" />
                    {msg.attachmentFileName}
                  </a>
                )}
              </div>
            ))}
          </div>

          <TicketReplyForm ticketId={ticket.id} currentStatus={ticket.status} />
        </Card>
      ))}
    </div>
  );
}
