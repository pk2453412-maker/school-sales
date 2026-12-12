import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/permissions";
import { getQuotationSettings } from "@/features/pricing/pricing.service";
import { computePartnerCommissionSummary } from "@/features/commissions/commission.calculator";
import { generateCommissionStatementPdf } from "@/features/payouts/statement-pdf";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.status !== "ACTIVE") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "SALES_PARTNER" || !user.salesPartner) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const partnerId = user.salesPartner.id;
    const url = new URL(request.url);
    const from = url.searchParams.get("from")?.trim() || undefined;
    const to = url.searchParams.get("to")?.trim() || undefined;

    const dateFilter =
      from || to
        ? {
            ...(from && !Number.isNaN(Date.parse(`${from}T00:00:00.000Z`))
              ? { gte: new Date(`${from}T00:00:00.000Z`) }
              : {}),
            ...(to && !Number.isNaN(Date.parse(`${to}T23:59:59.999Z`))
              ? { lte: new Date(`${to}T23:59:59.999Z`) }
              : {}),
          }
        : undefined;

    const [
      company,
      allTransactions,
      filteredCommissions,
      filteredAdjustments,
      filteredPayouts,
    ] = await Promise.all([
      getQuotationSettings(),
      db.commissionTransaction.findMany({
        where: { partnerId },
        select: {
          id: true,
          commissionAmount: true,
          status: true,
          adjustments: { select: { adjustmentAmount: true } },
          payoutAllocations: {
            select: {
              allocatedAmount: true,
              payoutRequest: { select: { status: true } },
            },
          },
        },
      }),
      db.commissionTransaction.findMany({
        where: {
          partnerId,
          ...(dateFilter ? { createdAt: dateFilter } : {}),
        },
        select: {
          commissionCode: true,
          eligibleAmount: true,
          commissionRateSnapshot: true,
          commissionAmount: true,
          status: true,
          createdAt: true,
          client: { select: { schoolName: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 250,
      }),
      db.commissionAdjustment.findMany({
        where: {
          commissionTransaction: { partnerId },
          ...(dateFilter ? { createdAt: dateFilter } : {}),
        },
        select: {
          adjustmentType: true,
          adjustmentAmount: true,
          reason: true,
          createdAt: true,
          commissionTransaction: { select: { commissionCode: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 150,
      }),
      db.payoutTransaction.findMany({
        where: {
          partnerId,
          ...(dateFilter ? { paidAt: dateFilter } : {}),
        },
        select: {
          amount: true,
          paymentMethod: true,
          transactionReference: true,
          paidAt: true,
          payoutRequest: { select: { payoutCode: true } },
        },
        orderBy: { paidAt: "desc" },
        take: 150,
      }),
    ]);

    const summary = computePartnerCommissionSummary(
      allTransactions.map((tx) => ({
        id: tx.id,
        commissionAmount: tx.commissionAmount,
        status: tx.status,
        adjustments: tx.adjustments,
        allocations: tx.payoutAllocations,
      })),
    );

    const periodLabel =
      from || to ? `${from || "Start"} to ${to || "Present"}` : "All-time";

    const bytes = await generateCommissionStatementPdf({
      companyName: company.companyName || "ArclivoLabs",
      companyAddress: company.companyAddress,
      companyEmail: company.companyEmail,
      companyPhone: company.companyPhone,
      partnerName: user.fullName,
      partnerCode: user.salesPartner.partnerCode,
      periodLabel,
      generatedAt: new Date(),
      summary: {
        totalNetEarned: summary.totalNetEarned,
        pendingApproval: summary.pendingApproval,
        approvedUnpaid: summary.approvedUnpaid,
        availableForPayout: summary.availableForPayout,
        totalPaid: summary.totalPaid,
        totalAdjustments: summary.totalAdjustments,
      },
      commissions: filteredCommissions.map((item) => ({
        commissionCode: item.commissionCode,
        schoolName: item.client.schoolName,
        eligibleAmount: item.eligibleAmount,
        rate: item.commissionRateSnapshot,
        commissionAmount: item.commissionAmount,
        status: item.status,
        createdAt: item.createdAt,
      })),
      adjustments: filteredAdjustments.map((adj) => ({
        commissionCode: adj.commissionTransaction.commissionCode,
        adjustmentType: adj.adjustmentType,
        adjustmentAmount: adj.adjustmentAmount,
        reason: adj.reason,
        createdAt: adj.createdAt,
      })),
      payouts: filteredPayouts.map((p) => ({
        payoutCode: p.payoutRequest.payoutCode,
        amount: p.amount,
        paymentMethod: p.paymentMethod,
        transactionReference: p.transactionReference,
        paidAt: p.paidAt,
      })),
    });

    const safePartnerCode = user.salesPartner.partnerCode.replace(
      /[^A-Z0-9-]/gi,
      "_",
    );
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="commission-statement-${safePartnerCode}.pdf"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Statement temporarily unavailable" },
      { status: 503 },
    );
  }
}
