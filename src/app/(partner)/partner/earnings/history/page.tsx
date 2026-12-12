import { Download } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/permissions";
import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { formatIndianCurrency } from "@/features/pricing/pricing.utils";
import { EarningsNav } from "@/features/commissions/components/earnings-nav";

export default async function PartnerPayoutHistoryPage() {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return null;

  const transactions = await db.payoutTransaction.findMany({
    where: { partnerId: user.salesPartner.id },
    select: {
      id: true,
      amount: true,
      currency: true,
      paymentMethod: true,
      transactionReference: true,
      paidAt: true,
      notes: true,
      payoutRequest: { select: { payoutCode: true, status: true } },
    },
    orderBy: { paidAt: "desc" },
    take: 100,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payment history"
        description="Confirmed payout transfers and downloadable PDF commission statements."
      />

      <EarningsNav current="history" />

      <Card className="p-4 sm:p-5">
        <h2 className="font-semibold">Download PDF commission statement</h2>
        <p className="text-secondary mt-1 text-xs">
          Generates a statement summarizing your verified commissions,
          adjustments, and paid payouts.
        </p>
        <form
          method="get"
          action="/api/partner/earnings/statement"
          className="mt-4 flex flex-wrap items-end gap-3"
        >
          <label className="space-y-1 text-xs">
            <span className="text-secondary block">From date (optional)</span>
            <input
              type="date"
              name="from"
              className="border-border bg-card h-10 rounded-lg border px-3 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-secondary block">To date (optional)</span>
            <input
              type="date"
              name="to"
              className="border-border bg-card h-10 rounded-lg border px-3 text-sm"
            />
          </label>
          <button
            type="submit"
            className="bg-primary inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium text-white"
          >
            <Download className="size-4" aria-hidden="true" />
            Download PDF statement
          </button>
        </form>
      </Card>

      {transactions.length ? (
        <>
          <div className="hidden overflow-x-auto rounded-xl border md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-secondary">
                <tr>
                  <th className="p-3 font-medium">Payout reference</th>
                  <th className="p-3 font-medium">Paid amount</th>
                  <th className="p-3 font-medium">Method</th>
                  <th className="p-3 font-medium">Payment date</th>
                  <th className="p-3 font-medium">Transaction reference</th>
                  <th className="p-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx.id} className="border-t">
                    <td className="p-3 font-medium">
                      {tx.payoutRequest.payoutCode}
                    </td>
                    <td className="p-3 font-semibold tabular-nums">
                      {formatIndianCurrency(tx.amount)}
                    </td>
                    <td className="p-3 text-xs">
                      {tx.paymentMethod.replaceAll("_", " ")}
                    </td>
                    <td className="text-secondary p-3 text-xs">
                      {tx.paidAt.toLocaleDateString("en-IN")}
                    </td>
                    <td className="p-3 font-mono text-xs">
                      {tx.transactionReference}
                    </td>
                    <td className="p-3">
                      <span className="bg-success/10 text-success rounded-full px-2.5 py-1 text-xs font-medium">
                        {tx.payoutRequest.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-3 md:hidden">
            {transactions.map((tx) => (
              <Card key={tx.id} className="space-y-2 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold">{tx.payoutRequest.payoutCode}</p>
                  <span className="bg-success/10 text-success rounded-full px-2.5 py-0.5 text-xs font-medium">
                    PAID
                  </span>
                </div>
                <p className="text-lg font-semibold tabular-nums">
                  {formatIndianCurrency(tx.amount)}
                </p>
                <p className="text-secondary text-xs">
                  {tx.paymentMethod.replaceAll("_", " ")} ·{" "}
                  {tx.paidAt.toLocaleDateString("en-IN")} · Ref:{" "}
                  <span className="font-mono">{tx.transactionReference}</span>
                </p>
              </Card>
            ))}
          </div>
        </>
      ) : (
        <EmptyState
          title="No confirmed payout transfers yet"
          description="Once an administrator confirms a bank or UPI payout transfer, it will appear here with its transaction reference."
        />
      )}
    </div>
  );
}
