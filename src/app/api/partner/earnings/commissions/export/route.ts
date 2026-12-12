import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/permissions";
import { normalizeCsvExportCell } from "@/features/leads/lead.utils";

export async function GET(request: Request) {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  const url = new URL(request.url);
  const status = url.searchParams.get("status")?.trim() || undefined;
  const source = url.searchParams.get("source")?.trim() || undefined;
  const from = url.searchParams.get("from")?.trim() || undefined;
  const to = url.searchParams.get("to")?.trim() || undefined;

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
    ...(from || to
      ? {
          createdAt: {
            ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}),
            ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}),
          },
        }
      : {}),
  };

  const rows = await db.commissionTransaction.findMany({
    where,
    select: {
      commissionCode: true,
      eligibleAmount: true,
      commissionRateSnapshot: true,
      commissionAmount: true,
      currency: true,
      leadSourceSnapshot: true,
      status: true,
      createdAt: true,
      client: { select: { schoolName: true, clientCode: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 2000,
  });

  const headers = [
    "Commission Code",
    "School Name",
    "Client Code",
    "Eligible Payment",
    "Rate (%)",
    "Commission Amount",
    "Currency",
    "Lead Source",
    "Status",
    "Date (UTC)",
  ];
  const lines = [
    headers.map(normalizeCsvExportCell).join(","),
    ...rows.map((row) =>
      [
        row.commissionCode,
        row.client.schoolName,
        row.client.clientCode,
        row.eligibleAmount.toFixed(2),
        row.commissionRateSnapshot.toFixed(2),
        row.commissionAmount.toFixed(2),
        row.currency,
        row.leadSourceSnapshot,
        row.status,
        row.createdAt.toISOString(),
      ]
        .map(normalizeCsvExportCell)
        .join(","),
    ),
  ];

  return new NextResponse(lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="arclivolabs-commissions-${user.salesPartner.partnerCode}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
