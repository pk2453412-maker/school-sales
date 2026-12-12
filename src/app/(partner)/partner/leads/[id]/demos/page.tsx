import Link from "next/link";
import { ArrowLeft, CalendarDays, MonitorPlay } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { DemoBookingCard } from "@/features/demos/components/demo-booking-card";
import { DemoBookingCreator } from "@/features/demos/components/demo-booking-creator";
import {
  getDemoDurationOptions,
  getPartnerDemoForLead,
} from "@/features/demos/demo.service";
import { getBusinessTimezone } from "@/features/follow-ups/services/follow-up.service";
import { getPartnerDemoLeadOptions } from "@/features/demos/demo.service";

export default async function PartnerLeadDemosPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [lead, durationOptions, timeZone, leadOptions] = await Promise.all([
    getPartnerDemoForLead(id),
    getDemoDurationOptions(),
    getBusinessTimezone(),
    getPartnerDemoLeadOptions(),
  ]);
  if (!lead) {
    return (
      <PageHeader
        title="School not found"
        description="This school is no longer available in your assigned leads."
      />
    );
  }
  const eligible =
    !lead.archivedAt &&
    !lead.contactOptOutAt &&
    lead.status !== "CLOSED_WON" &&
    lead.status !== "CLOSED_LOST";
  const selectedLead = leadOptions.filter((option) => option.id === lead.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="School demonstrations"
        description={`${lead.schoolName} · ${lead.city}`}
        action={
          <Link
            href={`/partner/leads/${lead.id}`}
            className={buttonVariants({ variant: "outline" })}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            School details
          </Link>
        }
      />
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="bg-primary/10 text-primary flex size-10 items-center justify-center rounded-lg">
            <MonitorPlay className="size-5" aria-hidden="true" />
          </span>
          <div>
            <p className="font-semibold">Show the product</p>
            <p className="text-secondary mt-1 text-sm">
              Open only an approved demo environment.
            </p>
          </div>
        </div>
        <Link
          href="/partner/resources/demo"
          className={buttonVariants({ variant: "outline" })}
        >
          Open live demo
        </Link>
      </Card>

      {eligible ? (
        <DemoBookingCreator
          leads={selectedLead}
          initialLeadId={lead.id}
          durationOptions={durationOptions}
          timeZone={timeZone}
        />
      ) : (
        <Card className="border-dashed p-4">
          <p className="font-medium">A new demo cannot be scheduled</p>
          <p className="text-secondary mt-1 text-sm">
            This lead is archived, closed, or has opted out of contact.
          </p>
        </Card>
      )}

      <section className="space-y-3">
        <div className="flex items-start gap-3">
          <CalendarDays
            className="text-primary mt-0.5 size-5"
            aria-hidden="true"
          />
          <div>
            <h2 className="font-semibold">Demo history</h2>
            <p className="text-secondary mt-1 text-sm">
              Scheduling changes and outcomes are retained.
            </p>
          </div>
        </div>
        {lead.demoBookings.length ? (
          <div className="space-y-3">
            {lead.demoBookings.map((booking) => (
              <DemoBookingCard
                key={booking.id}
                booking={booking}
                timeZone={timeZone}
                durationOptions={durationOptions}
              />
            ))}
          </div>
        ) : (
          <Card className="border-dashed p-5">
            <p className="font-medium">No demos recorded</p>
            <p className="text-secondary mt-1 text-sm">
              Schedule a demo after confirming a suitable time with the school.
            </p>
          </Card>
        )}
      </section>
    </div>
  );
}
