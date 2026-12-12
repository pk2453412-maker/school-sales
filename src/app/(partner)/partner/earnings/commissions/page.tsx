import Link from "next/link";
import { Prisma } from "@prisma/client";
import { Download, Search } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/permissions";
import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { formatIndianCurrency } from "@/features/pricing/pricing.utils";
import { EarningsNav } from "@/features/commissions/components/earnings-nav";

const PAGE_SIZE = 20;

export default async function PartnerCommissionsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    source?: string;
    from?: string;
    to?: string;
    page?: string;
  }>;
}) {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return null;

  const params = await searchParams;
  const q = params.q?.trim() || "";
  const status = params.status?.trim() || "";
  const source = params.source?.trim() || "";
  const from = params.from?.trim() || "";
  const to = params.to?.trim() || "";
  const page = Math.max(1, Number(params.page || 1) || 1);

  const where: Prisma.CommissionTransactionWhereInput = {
    partnerId: user.salesPartner.id,
    ...(status &&
    [
      "PENDING_APPROVAL",
      "APPROVED",
      "PARTIALLY_PAID",
      "PAID",
      "REJECTED",
      "REVERSED",
    ].includes(status)
      ? { status: status as Prisma.EnumCommissionStatusFilter["equals"] }
      : {}),
    ...(source &&
    [
      "SELF_GENERATED",
      "COMPANY_ASSIGNED",
      "REFERRAL",
      "WEBSITE_ENQUIRY",
    ].includes(source)
      ? { leadSourceSnapshot: source as Prisma.EnumLeadSourceFilter["equals"] }
      : {}),
    ...(q
      ? {
          client: {
            OR: [
              { schoolName: { contains: q, mode: "insensitive" } },
              { clientCode: { contains: q, mode: "insensitive" } },
            ],
          },
        }
      : {}),
    ...(from || to
      ? {
          createdAt: {
            ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}),
            ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}),
          },
        }
      : {}),
  };

  const [totalCount, items] = await Promise.all([
    db.commissionTransaction.count({ where }),
    db.commissionTransaction.findMany({
      where,
      select: {
        id: true,
        commissionCode: true,
        eligibleAmount: true,
        commissionRateSnapshot: true,
        commissionAmount: true,
        currency: true,
        leadSourceSnapshot: true,
        status: true,
        createdAt: true,
        rejectionReason: true,
        client: { select: { schoolName: true, clientCode: true } },
        adjustments: {
          select: { adjustmentAmount: true, adjustmentType: true },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const exportQuery = new URLSearchParams();
  if (status) exportQuery.set("status", status);
  if (source) exportQuery.set("source", source);
  if (from) exportQuery.set("from", from);
  if (to) exportQuery.set("to", to);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Commission history"
        description="Commissions generated from verified, non-reversed school payments."
        action={
          <a
            href={`/api/partner/earnings/commissions/export${exportQuery.size ? `?${exportQuery.toString()}` : ""}`}
            className={buttonVariants({ variant: "outline" })}
          >
            <Download className="size-4" aria-hidden="true" />
            Export CSV
          </a>
        }
      />

      <EarningsNav current="commissions" />

      <Card className="p-4">
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <label className="relative lg:col-span-2">
            <span className="sr-only">Search school or client code</span>
            <Search
              className="text-secondary absolute top-3 left-3 size-4"
              aria-hidden="true"
            />
            <input
              name="q"
              defaultValue={q}
              placeholder="School name or client code"
              className="border-border bg-card h-11 w-full rounded-lg border pr-3 pl-9 text-sm"
            />
          </label>
          <select
            name="status"
            defaultValue={status}
            aria-label="Filter by status"
            className="border-border bg-card h-11 rounded-lg border px-3 text-sm"
          >
            <option value="">All statuses</option>
            <option value="PENDING_APPROVAL">Pending approval</option>
            <option value="APPROVED">Approved</option>
            <option value="PARTIALLY_PAID">Partially paid</option>
            <option value="PAID">Paid</option>
            <option value="REJECTED">Rejected</option>
            <option value="REVERSED">Reversed</option>
          </select>
          <select
            name="source"
            defaultValue={source}
            aria-label="Filter by lead source"
            className="border-border bg-card h-11 rounded-lg border px-3 text-sm"
          >
            <option value="">All sources</option>
            <option value="SELF_GENERATED">Self generated</option>
            <option value="COMPANY_ASSIGNED">Company assigned</option>
            <option value="REFERRAL">Referral</option>
            <option value="WEBSITE_ENQUIRY">Website enquiry</option>
          </select>
          <input
            type="date"
            name="from"
            defaultValue={from}
            aria-label="From date"
            className="border-border bg-card h-11 rounded-lg border px-3 text-sm"
          />
          <div className="flex gap-2">
            <input
              type="date"
              name="to"
              defaultValue={to}
              aria-label="To date"
              className="border-border bg-card h-11 min-w-0 flex-1 rounded-lg border px-3 text-sm"
            />
            <button
              type="submit"
              className="bg-primary min-h-11 rounded-lg px-4 text-sm font-medium text-white"
            >
              Filter
            </button>
          </div>
        </form>
      </Card>

      {items.length ? (
        <>
          <div className="hidden overflow-x-auto rounded-xl border md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-secondary">
                <tr>
                  <th className="p-3 font-medium">School</th>
                  <th className="p-3 font-medium">Client code</th>
                  <th className="p-3 font-medium">Eligible payment</th>
                  <th className="p-3 font-medium">Rate</th>
                  <th className="p-3 font-medium">Commission</th>
                  <th className="p-3 font-medium">Source</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 font-medium">Date</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-t">
                    <td className="p-3 font-medium">
                      {item.client.schoolName}
                      <p className="text-secondary text-xs font-normal">
                        {item.commissionCode}
                      </p>
                    </td>
                    <td className="p-3 font-mono text-xs">
                      {item.client.clientCode}
                    </td>
                    <td className="p-3 tabular-nums">
                      {formatIndianCurrency(item.eligibleAmount)}
                    </td>
                    <td className="p-3 tabular-nums">
                      {item.commissionRateSnapshot.toFixed(1)}%
                    </td>
                    <td className="p-3 font-semibold tabular-nums">
                      {formatIndianCurrency(item.commissionAmount)}
                    </td>
                    <td className="p-3 text-xs">
                      {item.leadSourceSnapshot.replaceAll("_", " ")}
                    </td>
                    <td className="p-3">
                      <span className="bg-muted rounded-full px-2.5 py-1 text-xs font-medium">
                        {item.status.replaceAll("_", " ")}
                      </span>
                    </td>
                    <td className="text-secondary p-3 text-xs">
                      {item.createdAt.toLocaleDateString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-3 md:hidden">
            {items.map((item) => (
              <Card key={item.id} className="space-y-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">{item.client.schoolName}</h3>
                    <p className="text-secondary text-xs">
                      {item.commissionCode} · {item.client.clientCode}
                    </p>
                  </div>
                  <span className="bg-muted rounded-full px-2.5 py-1 text-xs font-medium">
                    {item.status.replaceAll("_", " ")}
                  </span>
                </div>
                <div className="flex items-baseline justify-between pt-1">
                  <span className="text-secondary text-xs">
                    Eligible: {formatIndianCurrency(item.eligibleAmount)} @{" "}
                    {item.commissionRateSnapshot.toFixed(1)}%
                  </span>
                  <span className="text-base font-semibold tabular-nums">
                    {formatIndianCurrency(item.commissionAmount)}
                  </span>
                </div>
                <p className="text-secondary text-xs">
                  {item.leadSourceSnapshot.replaceAll("_", " ")} ·{" "}
                  {item.createdAt.toLocaleDateString("en-IN")}
                </p>
              </Card>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-sm">
              <p className="text-secondary">
                Page {page} of {totalPages} ({totalCount} records)
              </p>
              <div className="flex gap-2">
                {page > 1 && (
                  <Link
                    href={`/partner/earnings/commissions?page=${page - 1}`}
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    Previous
                  </Link>
                )}
                {page < totalPages && (
                  <Link
                    href={`/partner/earnings/commissions?page=${page + 1}`}
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    Next
                  </Link>
                )}
              </div>
            </div>
          )}
        </>
      ) : (
        <EmptyState
          title="No commission records found"
          description="Commissions are created automatically after school payments are verified by an administrator."
        />
      )}
    </div>
  );
}
