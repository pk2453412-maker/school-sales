import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/permissions";
import { normalizeCsvExportCell } from "@/features/leads/lead.utils";

export async function GET(request: Request) {
  const admin = await requireAdmin();
  const url = new URL(request.url);
  const reportType = url.searchParams.get("type") || "payments";
  const from = url.searchParams.get("from")?.trim() || "";
  const to = url.searchParams.get("to")?.trim() || "";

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

  let lines: string[] = [];
  let filename = `arclivolabs-${reportType}.csv`;

  if (reportType === "leads") {
    const rows = await db.schoolLead.findMany({
      where: {
        archivedAt: null,
        ...(dateFilter ? { createdAt: dateFilter } : {}),
      },
      select: {
        leadCode: true,
        schoolName: true,
        city: true,
        state: true,
        source: true,
        status: true,
        priority: true,
        assignedPartner: { select: { partnerCode: true } },
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 5000,
    });
    lines = [
      [
        "Lead Code",
        "School Name",
        "City",
        "State",
        "Source",
        "Status",
        "Priority",
        "Partner Code",
        "Created",
      ]
        .map(normalizeCsvExportCell)
        .join(","),
      ...rows.map((r) =>
        [
          r.leadCode,
          r.schoolName,
          r.city,
          r.state ?? "",
          r.source,
          r.status,
          r.priority,
          r.assignedPartner?.partnerCode ?? "Unassigned",
          r.createdAt.toISOString(),
        ]
          .map(normalizeCsvExportCell)
          .join(","),
      ),
    ];
  } else if (reportType === "partners") {
    const partners = await db.salesPartner.findMany({
      select: {
        partnerCode: true,
        city: true,
        state: true,
        joiningDate: true,
        user: { select: { fullName: true, email: true, status: true } },
        _count: {
          select: {
            assignedLeads: true,
            schoolClients: true,
            demoBookings: true,
          },
        },
      },
      orderBy: { joiningDate: "desc" },
      take: 1000,
    });
    lines = [
      [
        "Partner Code",
        "Name",
        "Email",
        "Status",
        "Territory",
        "Leads",
        "Demos",
        "Clients",
        "Joined",
      ]
        .map(normalizeCsvExportCell)
        .join(","),
      ...partners.map((p) =>
        [
          p.partnerCode,
          p.user.fullName,
          p.user.email,
          p.user.status,
          [p.city, p.state].filter(Boolean).join(", "),
          String(p._count.assignedLeads),
          String(p._count.demoBookings),
          String(p._count.schoolClients),
          p.joiningDate.toISOString(),
        ]
          .map(normalizeCsvExportCell)
          .join(","),
      ),
    ];
  } else if (reportType === "clients") {
    const rows = await db.schoolClient.findMany({
      where: dateFilter ? { convertedAt: dateFilter } : undefined,
      select: {
        clientCode: true,
        schoolName: true,
        city: true,
        studentCount: true,
        clientSource: true,
        status: true,
        convertedAt: true,
        salesPartner: { select: { partnerCode: true } },
      },
      orderBy: { convertedAt: "desc" },
      take: 5000,
    });
    lines = [
      [
        "Client Code",
        "School Name",
        "City",
        "Students",
        "Source",
        "Status",
        "Partner Code",
        "Converted",
      ]
        .map(normalizeCsvExportCell)
        .join(","),
      ...rows.map((r) =>
        [
          r.clientCode,
          r.schoolName,
          r.city,
          String(r.studentCount),
          r.clientSource,
          r.status,
          r.salesPartner.partnerCode,
          r.convertedAt.toISOString(),
        ]
          .map(normalizeCsvExportCell)
          .join(","),
      ),
    ];
  } else if (reportType === "commissions") {
    const rows = await db.commissionTransaction.findMany({
      where: dateFilter ? { createdAt: dateFilter } : undefined,
      select: {
        commissionCode: true,
        eligibleAmount: true,
        commissionRateSnapshot: true,
        commissionAmount: true,
        currency: true,
        leadSourceSnapshot: true,
        status: true,
        createdAt: true,
        partner: { select: { partnerCode: true } },
        client: { select: { clientCode: true, schoolName: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 5000,
    });
    lines = [
      [
        "Commission Code",
        "Partner Code",
        "Client Code",
        "School",
        "Eligible Amount",
        "Rate %",
        "Commission Amount",
        "Currency",
        "Source",
        "Status",
        "Created",
      ]
        .map(normalizeCsvExportCell)
        .join(","),
      ...rows.map((r) =>
        [
          r.commissionCode,
          r.partner.partnerCode,
          r.client.clientCode,
          r.client.schoolName,
          r.eligibleAmount.toFixed(2),
          r.commissionRateSnapshot.toFixed(2),
          r.commissionAmount.toFixed(2),
          r.currency,
          r.leadSourceSnapshot,
          r.status,
          r.createdAt.toISOString(),
        ]
          .map(normalizeCsvExportCell)
          .join(","),
      ),
    ];
  } else if (reportType === "payouts") {
    const rows = await db.payoutTransaction.findMany({
      where: dateFilter ? { paidAt: dateFilter } : undefined,
      select: {
        amount: true,
        currency: true,
        paymentMethod: true,
        transactionReference: true,
        paidAt: true,
        partner: {
          select: { partnerCode: true, user: { select: { fullName: true } } },
        },
        payoutRequest: { select: { payoutCode: true } },
      },
      orderBy: { paidAt: "desc" },
      take: 5000,
    });
    lines = [
      [
        "Payout Code",
        "Partner Code",
        "Partner Name",
        "Amount",
        "Currency",
        "Method",
        "Reference",
        "Paid At",
      ]
        .map(normalizeCsvExportCell)
        .join(","),
      ...rows.map((r) =>
        [
          r.payoutRequest.payoutCode,
          r.partner.partnerCode,
          r.partner.user.fullName,
          r.amount.toFixed(2),
          r.currency,
          r.paymentMethod,
          r.transactionReference,
          r.paidAt.toISOString(),
        ]
          .map(normalizeCsvExportCell)
          .join(","),
      ),
    ];
  } else if (reportType === "subscriptions") {
    const rows = await db.schoolSubscription.findMany({
      where: dateFilter ? { createdAt: dateFilter } : undefined,
      select: {
        planNameSnapshot: true,
        studentCount: true,
        billingCycle: true,
        contractAmount: true,
        currency: true,
        status: true,
        startDate: true,
        endDate: true,
        client: { select: { clientCode: true, schoolName: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 5000,
    });
    lines = [
      [
        "Client Code",
        "School",
        "Package",
        "Students",
        "Billing Cycle",
        "Contract Amount",
        "Currency",
        "Status",
        "Start Date",
        "End Date",
      ]
        .map(normalizeCsvExportCell)
        .join(","),
      ...rows.map((r) =>
        [
          r.client.clientCode,
          r.client.schoolName,
          r.planNameSnapshot,
          String(r.studentCount),
          r.billingCycle,
          r.contractAmount.toFixed(2),
          r.currency,
          r.status,
          r.startDate?.toISOString() ?? "",
          r.endDate?.toISOString() ?? "",
        ]
          .map(normalizeCsvExportCell)
          .join(","),
      ),
    ];
  } else if (reportType === "onboarding") {
    const rows = await db.clientOnboarding.findMany({
      where: dateFilter ? { createdAt: dateFilter } : undefined,
      select: {
        onboardingStatus: true,
        externalSchoolId: true,
        schoolPortalUrl: true,
        startedAt: true,
        completedAt: true,
        client: { select: { clientCode: true, schoolName: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 5000,
    });
    lines = [
      [
        "Client Code",
        "School",
        "Onboarding Status",
        "External School ID",
        "Portal URL",
        "Started",
        "Completed",
      ]
        .map(normalizeCsvExportCell)
        .join(","),
      ...rows.map((r) =>
        [
          r.client.clientCode,
          r.client.schoolName,
          r.onboardingStatus,
          r.externalSchoolId ?? "",
          r.schoolPortalUrl ?? "",
          r.startedAt?.toISOString() ?? "",
          r.completedAt?.toISOString() ?? "",
        ]
          .map(normalizeCsvExportCell)
          .join(","),
      ),
    ];
  } else {
    filename = "arclivolabs-payments.csv";
    const rows = await db.clientPayment.findMany({
      where: dateFilter ? { paymentDate: dateFilter } : undefined,
      select: {
        paymentCode: true,
        amount: true,
        currency: true,
        paymentMethod: true,
        transactionReference: true,
        verificationStatus: true,
        paymentDate: true,
        registration: { select: { registrationCode: true, schoolName: true } },
      },
      orderBy: { paymentDate: "desc" },
      take: 5000,
    });
    lines = [
      [
        "Payment Code",
        "Registration Code",
        "School",
        "Amount",
        "Currency",
        "Method",
        "Reference",
        "Status",
        "Payment Date",
      ]
        .map(normalizeCsvExportCell)
        .join(","),
      ...rows.map((r) =>
        [
          r.paymentCode,
          r.registration.registrationCode,
          r.registration.schoolName,
          r.amount.toFixed(2),
          r.currency,
          r.paymentMethod,
          r.transactionReference ?? "",
          r.verificationStatus,
          r.paymentDate.toISOString(),
        ]
          .map(normalizeCsvExportCell)
          .join(","),
      ),
    ];
  }

  await db.activityLog.create({
    data: {
      userId: admin.id,
      action: "ADMIN_REPORT_EXPORTED",
      entityType: "Report",
      metadata: { reportType, rowCount: Math.max(0, lines.length - 1) },
    },
  });

  return new NextResponse(lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
