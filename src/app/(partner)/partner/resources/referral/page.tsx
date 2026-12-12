import Link from "next/link";
import { Activity, ArrowRight, BadgeCheck, Building2, Eye } from "lucide-react";
import QRCode from "qrcode";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { ReferralDashboard } from "@/features/referrals/components/referral-dashboard";
import { getPartnerReferralDashboard } from "@/features/referrals/services/referral.service";

function Metric({
  label,
  value,
  icon: Icon,
  detail,
}: {
  label: string;
  value: number;
  icon: typeof Eye;
  detail: string;
}) {
  return (
    <Card className="space-y-2 p-4">
      <Icon className="text-primary size-5" aria-hidden="true" />
      <p className="text-secondary text-xs">{label}</p>
      <p className="text-2xl font-semibold tabular-nums">
        {value.toLocaleString("en-IN")}
      </p>
      <p className="text-secondary text-xs">{detail}</p>
    </Card>
  );
}

export default async function PartnerReferralPage() {
  const dashboard = await getPartnerReferralDashboard();
  if (!dashboard) {
    return (
      <PageHeader
        title="Referral link unavailable"
        description="Your active partner profile is required to create a referral link."
      />
    );
  }
  const qrCodeDataUrl = await QRCode.toDataURL(dashboard.referralUrl, {
    errorCorrectionLevel: "H",
    margin: 1,
    width: 360,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Refer a school"
        description="Share your approved ArclivoLabs link. School enquiries and registrations are tracked only when the link is active."
        action={
          <Link
            href="/partner/resources/referral/history"
            className={buttonVariants({ variant: "outline" })}
          >
            <Activity className="size-4" aria-hidden="true" />
            Referral history
          </Link>
        }
      />
      <ReferralDashboard
        referralCode={dashboard.referralCode}
        referralUrl={dashboard.referralUrl}
        qrCodeDataUrl={qrCodeDataUrl}
        isActive={dashboard.isActive}
      />
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Recorded referral visits"
          value={dashboard.visits}
          icon={Eye}
          detail="Unique first-party browser sessions, not page refreshes."
        />
        <Metric
          label="School enquiries"
          value={dashboard.enquiries}
          icon={Building2}
          detail="Referral enquiries attached to your active leads."
        />
        <Metric
          label="Submitted registrations"
          value={dashboard.registrationsSubmitted}
          icon={ArrowRight}
          detail="Submitted, under review, changes requested, or approved."
        />
        <Metric
          label="Verified clients"
          value={dashboard.verifiedClients}
          icon={BadgeCheck}
          detail="Clients created after administrator verification."
        />
      </section>
      <Card className="space-y-3 p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Recent registration activity</h2>
            <p className="text-secondary mt-1 text-sm">
              Only schools attributed to your partner account are shown.
            </p>
          </div>
          <Link
            href="/partner/resources/referral/history"
            className="text-primary text-sm font-medium underline-offset-4 hover:underline"
          >
            View all
          </Link>
        </div>
        {dashboard.recentRegistrations.length ? (
          <ul className="divide-border divide-y">
            {dashboard.recentRegistrations.map((registration) => (
              <li
                key={registration.registrationCode}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div>
                  <p className="font-medium">{registration.schoolName}</p>
                  <p className="text-secondary text-xs">
                    {registration.registrationCode} · {registration.city}
                  </p>
                </div>
                <span className="bg-muted rounded-full px-2.5 py-1 text-xs">
                  {registration.status.replaceAll("_", " ")}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-secondary rounded-lg border border-dashed p-4 text-sm">
            No school registrations have arrived through this link yet.
          </p>
        )}
      </Card>
    </div>
  );
}
