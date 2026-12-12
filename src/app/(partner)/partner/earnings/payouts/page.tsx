import Link from "next/link";
import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { requireUser } from "@/lib/permissions";
import { formatIndianCurrency } from "@/features/pricing/pricing.utils";
import { getPartnerEarningsSummary } from "@/features/commissions/commission.service";
import { getPartnerPayoutAccounts } from "@/features/payouts/payout.service";
import { EarningsNav } from "@/features/commissions/components/earnings-nav";
import { PayoutRequestForm } from "@/features/payouts/components/payout-request-form";

export default async function PartnerPayoutsPage() {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return null;

  const [summary, accounts] = await Promise.all([
    getPartnerEarningsSummary(user.salesPartner.id),
    getPartnerPayoutAccounts(user.salesPartner.id),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payout requests"
        description="Withdraw approved commissions once your payout account is verified."
      />

      <EarningsNav current="payouts" />

      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <Card className="space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-4">
            <div>
              <p className="text-secondary text-xs">Available balance</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {formatIndianCurrency(summary.availableForPayout)}
              </p>
            </div>
            <div className="text-right text-xs">
              <p className="text-secondary">Minimum payout</p>
              <p className="font-medium tabular-nums">
                {formatIndianCurrency(summary.policy.minimumPayoutAmount)}
              </p>
            </div>
          </div>

          <PayoutRequestForm
            availableBalance={summary.availableForPayout.toFixed(2)}
            minimumAmount={summary.policy.minimumPayoutAmount}
            requireVerified={summary.policy.requireVerifiedPayoutAccount}
            accounts={accounts}
          />
        </Card>

        <Card className="space-y-3 p-5">
          <h2 className="font-semibold">Payout policy &amp; accounts</h2>
          <p className="text-secondary text-sm leading-6">
            {summary.policy.payoutScheduleNote}
          </p>
          <p className="text-secondary text-xs">
            Supported methods:{" "}
            {summary.policy.supportedPayoutMethods
              .map((m) => m.replaceAll("_", " "))
              .join(", ")}
          </p>
          <div className="border-t pt-3">
            {accounts.length ? (
              <ul className="space-y-2 text-sm">
                {accounts.map((acc) => (
                  <li
                    key={acc.id}
                    className="flex items-center justify-between gap-2"
                  >
                    <span>
                      {acc.bankName} ({acc.maskedAccountNumber})
                    </span>
                    <span className="bg-muted rounded-full px-2 py-0.5 text-xs">
                      {acc.verificationStatus}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-secondary text-sm">
                No bank or UPI payout account saved yet.
              </p>
            )}
            <Link
              href="/partner/profile#payout-account"
              className={`${buttonVariants({ variant: "outline", size: "sm" })} mt-3`}
            >
              Manage payout account in Profile
            </Link>
          </div>
        </Card>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Your payout requests</h2>
        {summary.payouts.length ? (
          <div className="space-y-3">
            {summary.payouts.map((req) => (
              <Card
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div>
                  <p className="font-medium">
                    {req.payoutCode} ·{" "}
                    {formatIndianCurrency(req.requestedAmount)}
                  </p>
                  <p className="text-secondary mt-1 text-xs">
                    Requested {req.requestedAt.toLocaleDateString("en-IN")}
                    {req.payoutTransaction
                      ? ` · Paid ref: ${req.payoutTransaction.transactionReference}`
                      : ""}
                  </p>
                  {req.rejectionReason && (
                    <p className="text-danger mt-1 text-xs">
                      Note: {req.rejectionReason}
                    </p>
                  )}
                </div>
                <span className="bg-muted rounded-full px-3 py-1 text-xs font-medium">
                  {req.status.replaceAll("_", " ")}
                </span>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No payout requests yet"
            description="Submit a payout request above once you have verified approved commissions."
          />
        )}
      </section>
    </div>
  );
}
