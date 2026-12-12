import { PageHeader } from "@/components/shared/page-header";
import { isEncryptionConfigured } from "@/lib/crypto";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/permissions";
import { getCommissionPolicy } from "@/features/commissions/commission.service";
import {
  AdminPaymentsClient,
  type AdminPaymentsTab,
} from "@/features/commissions/components/admin-payments-client";

const VALID_TABS: AdminPaymentsTab[] = [
  "payments",
  "verification",
  "rules",
  "approvals",
  "payouts",
  "paid",
  "adjustments",
  "reports",
];

export default async function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await requireUser("ADMIN");
  const { tab } = await searchParams;
  const activeTab: AdminPaymentsTab = VALID_TABS.includes(
    tab as AdminPaymentsTab,
  )
    ? (tab as AdminPaymentsTab)
    : "payments";

  const [
    policy,
    clientPayments,
    commissionRules,
    commissions,
    payoutAccounts,
    payoutRequests,
    paidPayouts,
    adjustments,
    partners,
    pricingPlans,
  ] = await Promise.all([
    getCommissionPolicy(),
    db.clientPayment.findMany({
      orderBy: { paymentDate: "desc" },
      take: 100,
      select: {
        id: true,
        paymentCode: true,
        amount: true,
        currency: true,
        paymentMethod: true,
        transactionReference: true,
        verificationStatus: true,
        paymentDate: true,
        registration: { select: { registrationCode: true, schoolName: true } },
      },
    }),
    db.commissionRule.findMany({
      orderBy: [
        { isActive: "desc" },
        { priority: "asc" },
        { createdAt: "desc" },
      ],
      take: 100,
      select: {
        id: true,
        name: true,
        leadSource: true,
        rate: true,
        priority: true,
        applicablePaymentType: true,
        isActive: true,
        effectiveFrom: true,
        effectiveUntil: true,
        partner: {
          select: { partnerCode: true, user: { select: { fullName: true } } },
        },
        pricingPlan: { select: { name: true } },
      },
    }),
    db.commissionTransaction.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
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
        partner: {
          select: { partnerCode: true, user: { select: { fullName: true } } },
        },
        client: { select: { clientCode: true, schoolName: true } },
      },
    }),
    db.partnerPayoutAccount.findMany({
      orderBy: [{ verificationStatus: "asc" }, { createdAt: "desc" }],
      take: 100,
      select: {
        id: true,
        accountHolderName: true,
        bankName: true,
        maskedAccountNumber: true,
        maskedUpiId: true,
        ifscCode: true,
        verificationStatus: true,
        createdAt: true,
        partner: {
          select: { partnerCode: true, user: { select: { fullName: true } } },
        },
      },
    }),
    db.payoutRequest.findMany({
      orderBy: { requestedAt: "desc" },
      take: 100,
      select: {
        id: true,
        payoutCode: true,
        requestedAmount: true,
        currency: true,
        status: true,
        requestedAt: true,
        payoutAccountSnapshot: true,
        partner: {
          select: { partnerCode: true, user: { select: { fullName: true } } },
        },
      },
    }),
    db.payoutTransaction.findMany({
      orderBy: { paidAt: "desc" },
      take: 100,
      select: {
        id: true,
        amount: true,
        currency: true,
        paymentMethod: true,
        transactionReference: true,
        paidAt: true,
        payoutRequest: { select: { payoutCode: true } },
        partner: {
          select: { partnerCode: true, user: { select: { fullName: true } } },
        },
        recordedBy: { select: { fullName: true } },
      },
    }),
    db.commissionAdjustment.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        adjustmentAmount: true,
        adjustmentType: true,
        reason: true,
        createdAt: true,
        createdBy: { select: { fullName: true } },
        commissionTransaction: {
          select: {
            commissionCode: true,
            partner: { select: { user: { select: { fullName: true } } } },
          },
        },
      },
    }),
    db.salesPartner.findMany({
      orderBy: { user: { fullName: "asc" } },
      take: 300,
      select: {
        id: true,
        partnerCode: true,
        user: { select: { fullName: true } },
      },
    }),
    db.pricingPlan.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      take: 50,
      select: { id: true, name: true },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments, Commissions & Payouts"
        description="Verify client subscription payments, configure commission rules, approve earnings, verify partner payout accounts, record transfers, and export financial reports."
      />
      <AdminPaymentsClient
        activeTab={activeTab}
        policy={policy}
        clientPayments={clientPayments.map((p) => ({
          id: p.id,
          paymentCode: p.paymentCode,
          schoolName: p.registration.schoolName,
          registrationCode: p.registration.registrationCode,
          amount: p.amount.toFixed(2),
          currency: p.currency,
          paymentMethod: p.paymentMethod,
          transactionReference: p.transactionReference,
          verificationStatus: p.verificationStatus,
          paymentDate: p.paymentDate.toISOString(),
        }))}
        commissionRules={commissionRules.map((r) => ({
          id: r.id,
          name: r.name,
          leadSource: r.leadSource,
          partnerLabel: r.partner
            ? `${r.partner.user.fullName} (${r.partner.partnerCode})`
            : null,
          planLabel: r.pricingPlan?.name ?? null,
          rate: r.rate.toFixed(2),
          priority: r.priority,
          applicablePaymentType: r.applicablePaymentType,
          isActive: r.isActive,
          effectiveFrom: r.effectiveFrom.toISOString(),
          effectiveUntil: r.effectiveUntil?.toISOString() ?? null,
        }))}
        commissions={commissions.map((c) => ({
          id: c.id,
          commissionCode: c.commissionCode,
          partnerName: c.partner.user.fullName,
          partnerCode: c.partner.partnerCode,
          schoolName: c.client.schoolName,
          clientCode: c.client.clientCode,
          eligibleAmount: c.eligibleAmount.toFixed(2),
          commissionRateSnapshot: c.commissionRateSnapshot.toFixed(2),
          commissionAmount: c.commissionAmount.toFixed(2),
          currency: c.currency,
          leadSourceSnapshot: c.leadSourceSnapshot,
          status: c.status,
          createdAt: c.createdAt.toISOString(),
        }))}
        payoutAccounts={payoutAccounts.map((a) => ({
          id: a.id,
          partnerName: a.partner.user.fullName,
          partnerCode: a.partner.partnerCode,
          accountHolderName: a.accountHolderName,
          bankName: a.bankName,
          maskedAccountNumber: a.maskedAccountNumber,
          maskedUpiId: a.maskedUpiId,
          ifscCode: a.ifscCode,
          verificationStatus: a.verificationStatus,
          createdAt: a.createdAt.toISOString(),
        }))}
        payoutRequests={payoutRequests.map((req) => {
          const snap = req.payoutAccountSnapshot as {
            bankName?: string;
            maskedAccountNumber?: string;
            ifscCode?: string;
          } | null;
          return {
            id: req.id,
            payoutCode: req.payoutCode,
            partnerName: req.partner.user.fullName,
            partnerCode: req.partner.partnerCode,
            requestedAmount: req.requestedAmount.toFixed(2),
            currency: req.currency,
            status: req.status,
            requestedAt: req.requestedAt.toISOString(),
            accountSummary: snap
              ? `${snap.bankName ?? ""} ${snap.maskedAccountNumber ?? ""} (${snap.ifscCode ?? ""})`
              : "Account snapshot",
          };
        })}
        paidPayouts={paidPayouts.map((t) => ({
          id: t.id,
          payoutCode: t.payoutRequest.payoutCode,
          partnerName: t.partner.user.fullName,
          partnerCode: t.partner.partnerCode,
          amount: t.amount.toFixed(2),
          currency: t.currency,
          paymentMethod: t.paymentMethod,
          transactionReference: t.transactionReference,
          paidAt: t.paidAt.toISOString(),
          recordedByName: t.recordedBy.fullName,
        }))}
        adjustments={adjustments.map((a) => ({
          id: a.id,
          commissionCode: a.commissionTransaction.commissionCode,
          partnerName: a.commissionTransaction.partner.user.fullName,
          adjustmentAmount: a.adjustmentAmount.toFixed(2),
          adjustmentType: a.adjustmentType,
          reason: a.reason,
          createdByName: a.createdBy.fullName,
          createdAt: a.createdAt.toISOString(),
        }))}
        partners={partners.map((p) => ({
          id: p.id,
          label: `${p.user.fullName} (${p.partnerCode})`,
        }))}
        pricingPlans={pricingPlans}
        encryptionConfigured={isEncryptionConfigured()}
      />
    </div>
  );
}
