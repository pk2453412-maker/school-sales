import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getPartnerReferralHistory } from "@/features/referrals/services/referral.service";

function dateLabel(date: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

export default async function PartnerReferralHistoryPage() {
  const history = await getPartnerReferralHistory();
  if (!history) {
    return (
      <PageHeader
        title="Referral history unavailable"
        description="Your active partner profile is required."
      />
    );
  }
  return (
    <div className="space-y-6">
      <PageHeader
        title="Referral history"
        description={`${history.visits.toLocaleString("en-IN")} recorded unique referral sessions`}
        action={
          <Link
            href="/partner/resources/referral"
            className={buttonVariants({ variant: "outline" })}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Referral dashboard
          </Link>
        }
      />
      {history.registrations.length ? (
        <div className="space-y-2">
          {history.registrations.map((registration) => (
            <Card
              key={registration.registrationCode}
              className="flex flex-wrap items-center justify-between gap-3 p-4"
            >
              <div>
                <p className="font-semibold">{registration.schoolName}</p>
                <p className="text-secondary mt-1 text-sm">
                  {registration.registrationCode} · {registration.city}
                </p>
                <p className="text-secondary mt-1 text-xs">
                  Submitted {dateLabel(registration.submittedAt)}
                </p>
              </div>
              <span className="bg-muted rounded-full px-3 py-1 text-xs font-medium">
                {registration.status.replaceAll("_", " ")}
              </span>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No attributed registrations yet"
          description="Completed school registrations submitted through your referral link will appear here."
        />
      )}
    </div>
  );
}
