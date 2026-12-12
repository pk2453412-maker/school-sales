import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/permissions";
import { PageHeader } from "@/components/shared/page-header";
import { PageSection } from "@/components/shared/page-section";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import {
  NewSupportTicketForm,
  PartnerTicketThread,
} from "@/features/support/components/support-tickets-client";

export default async function PartnerSupportPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; ticket?: string }>;
}) {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return null;

  const params = await searchParams;
  const tickets = await db.supportTicket.findMany({
    where: { partnerId: user.salesPartner.id },
    select: {
      id: true,
      ticketCode: true,
      subject: true,
      category: true,
      priority: true,
      status: true,
      updatedAt: true,
      messages: {
        select: {
          id: true,
          message: true,
          attachmentFileName: true,
          createdAt: true,
          sender: { select: { fullName: true, role: true } },
        },
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 50,
  });

  return (
    <div className="space-y-8">
      <PageHeader
        title="Help & support"
        description="Submit questions, lead ownership requests, commission queries, or privacy/data requests."
        action={
          <Link
            href="/partner/profile"
            className={buttonVariants({ variant: "outline" })}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to Profile
          </Link>
        }
      />

      <PageSection title="Create a support request">
        <Card className="p-5 sm:p-6">
          <NewSupportTicketForm defaultCategory={params.category} />
        </Card>
      </PageSection>

      <PageSection title="Your support tickets">
        {tickets.length ? (
          <div className="space-y-4">
            {tickets.map((ticket) => (
              <PartnerTicketThread
                key={ticket.id}
                ticket={{
                  ...ticket,
                  updatedAt: ticket.updatedAt.toISOString(),
                  messages: ticket.messages.map((m) => ({
                    id: m.id,
                    senderName: m.sender.fullName,
                    senderRole: m.sender.role,
                    message: m.message,
                    attachmentFileName: m.attachmentFileName,
                    createdAt: m.createdAt.toISOString(),
                  })),
                }}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No support tickets yet"
            description="Your conversations with the ArclivoLabs administration team will appear here."
          />
        )}
      </PageSection>
    </div>
  );
}
