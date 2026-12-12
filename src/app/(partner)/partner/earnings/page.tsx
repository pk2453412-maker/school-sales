import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  CircleDollarSign,
  Clock3,
  FileSpreadsheet,
  HandCoins,
  Scale,
  Wallet,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSection } from "@/components/shared/page-section";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import { requireUser } from "@/lib/permissions";
import { formatIndianCurrency } from "@/features/pricing/pricing.utils";
import { getPartnerEarningsSummary } from "@/features/commissions/commission.service";
import { EarningsNav } from "@/features/commissions/components/earnings-nav";
import { EarningsChart } from "@/features/commissions/components/earnings-chart";

export default async function PartnerEarningsPage() {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return null;

  const summary = await getPartnerEarningsSummary(user.salesPartner.id);

  const cards = [
    {
      label: "Total net earned",
      value: formatIndianCurrency(summary.totalNetEarned),
      note: "Approved and paid commissions after adjustments.",
      icon: CircleDollarSign,
    },
    {
      label: "Pending approval",
      value: formatIndianCurrency(summary.pendingApproval),
      note: "Generated from verified payments; awaiting admin approval.",
      icon: Clock3,
    },
    {
      label: "Approved unpaid",
      value: formatIndianCurrency(summary.approvedUnpaid),
      note: "Approved commissions not yet paid out.",
      icon: BadgeCheck,
    },
    {
      label: "Available for payout",
      value: formatIndianCurrency(summary.availableForPayout),
      note: "Withdrawable balance not reserved by active payout requests.",
      icon: Wallet,
    },
    {
      label: "Payout in process",
      value: formatIndianCurrency(summary.payoutInProcess),
      note: "Reserved in pending or processing payout requests.",
      icon: HandCoins,
    },
    {
      label: "Total paid",
      value: formatIndianCurrency(summary.totalPaid),
      note: "Confirmed payouts transferred to your payout account.",
      icon: BadgeCheck,
    },
    {
      label: "This month earned",
      value: formatIndianCurrency(summary.monthlyEarnings),
      note: "Approved commissions earned this calendar month.",
      icon: CircleDollarSign,
    },
    {
      label: "Adjustments",
      value: formatIndianCurrency(summary.totalAdjustments),
      note: "Net refunds, reversals, or administrator adjustments.",
      icon: Scale,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Earnings"
        description="Track verified commissions, payout availability, and confirmed disbursements."
        action={
          <div className="flex flex-wrap gap-2">
            <a
              href="/api/partner/earnings/statement"
              className={buttonVariants({ variant: "outline" })}
            >
              <FileSpreadsheet className="size-4" aria-hidden="true" />
              Download PDF statement
            </a>
            <Link
              href="/partner/earnings/payouts"
              className={buttonVariants({ variant: "primary" })}
            >
              Request payout
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        }
      />

      <EarningsNav current="overview" />

      {summary.recoverableDeficit.greaterThan(0) && (
        <Card className="border-warning/40 bg-warning/5 p-4 text-sm">
          <p className="font-medium">
            Recoverable adjustment balance:{" "}
            {formatIndianCurrency(summary.recoverableDeficit)}
          </p>
          <p className="text-secondary mt-1 text-xs">
            A previously paid commission had a payment reversal or adjustment.
            This balance offsets future approved payouts automatically.
          </p>
        </Card>
      )}

      <PageSection title="Commission overview">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => (
            <StatCard
              key={card.label}
              label={card.label}
              value={card.value}
              note={card.note}
              icon={card.icon}
            />
          ))}
        </div>
      </PageSection>

      <EarningsChart points={summary.chartSeries} />

      <PageSection
        title="Payout readiness"
        description={`Minimum payout amount: ${formatIndianCurrency(summary.policy.minimumPayoutAmount)}. ${summary.policy.payoutScheduleNote}`}
      >
        <Card className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
          <div>
            <p className="text-sm font-medium">
              {summary.hasVerifiedPayoutAccount
                ? "Verified payout account ready"
                : "Payout account verification required"}
            </p>
            <p className="text-secondary mt-1 text-xs">
              {summary.hasVerifiedPayoutAccount
                ? "You can request a payout whenever your available balance meets the minimum."
                : "Add and verify your bank or UPI payout account in Profile before requesting a payout."}
            </p>
          </div>
          <Link
            href={
              summary.hasVerifiedPayoutAccount
                ? "/partner/earnings/payouts"
                : "/partner/profile"
            }
            className={buttonVariants({ variant: "outline" })}
          >
            {summary.hasVerifiedPayoutAccount
              ? "Go to payout requests"
              : "Manage payout account"}
          </Link>
        </Card>
      </PageSection>
    </div>
  );
}
