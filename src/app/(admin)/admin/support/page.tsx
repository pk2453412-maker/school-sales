import Link from "next/link";
import type { SupportTicketStatus } from "@prisma/client";
import { PageHeader } from "@/components/shared/page-header";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/permissions";
import { AdminSupportClient } from "@/features/support/components/admin-support-client";

const STATUS_FILTERS: { key: string; label: string }[] = [
  { key: "ACTIVE", label: "Active Queue" },
  { key: "OPEN", label: "Open" },
  { key: "IN_PROGRESS", label: "In Progress" },
  { key: "WAITING_FOR_PARTNER", label: "Waiting on Partner" },
  { key: "RESOLVED", label: "Resolved" },
  { key: "ALL", label: "All Tickets" },
];

export default async function AdminSupportPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireUser("ADMIN");
  const params = await searchParams;
  const statusFilter = params.status ?? "ACTIVE";

  const whereStatus =
    statusFilter === "ALL"
      ? undefined
      : statusFilter === "ACTIVE"
        ? {
            in: [
              "OPEN",
              "IN_PROGRESS",
              "WAITING_FOR_PARTNER",
            ] as SupportTicketStatus[],
          }
        : [
              "OPEN",
              "IN_PROGRESS",
              "WAITING_FOR_PARTNER",
              "RESOLVED",
              "CLOSED",
            ].includes(statusFilter)
          ? (statusFilter as SupportTicketStatus)
          : undefined;

  const tickets = await db.supportTicket.findMany({
    where: whereStatus ? { status: whereStatus } : undefined,
    orderBy: { updatedAt: "desc" },
    take: 100,
    include: {
      partner: {
        select: { partnerCode: true, user: { select: { fullName: true } } },
      },
      messages: {
        orderBy: { createdAt: "asc" },
        include: {
          sender: { select: { fullName: true, role: true } },
        },
      },
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Partner Support Inbox"
        description="Respond to sales partner questions, lead ownership requests, onboarding queries, and payout tickets."
      />

      <nav
        aria-label="Filter support tickets"
        className="border-border flex flex-wrap gap-1.5 border-b pb-3"
      >
        {STATUS_FILTERS.map((f) => (
          <Link
            key={f.key}
            href={`/admin/support?status=${f.key}`}
            className={`min-h-9 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              statusFilter === f.key
                ? "bg-primary text-white"
                : "border-border bg-card text-secondary hover:text-foreground border"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      <AdminSupportClient
        tickets={tickets.map((t) => ({
          id: t.id,
          ticketCode: t.ticketCode,
          subject: t.subject,
          category: t.category,
          priority: t.priority,
          status: t.status,
          partnerName: t.partner.user.fullName,
          partnerCode: t.partner.partnerCode,
          createdAt: t.createdAt.toISOString(),
          updatedAt: t.updatedAt.toISOString(),
          messages: t.messages.map((m) => ({
            id: m.id,
            senderName: m.sender.fullName,
            senderRole: m.sender.role,
            message: m.message,
            attachmentFileName: m.attachmentFileName,
            createdAt: m.createdAt.toISOString(),
          })),
        }))}
      />
    </div>
  );
}
