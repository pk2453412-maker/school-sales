import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { PageHeader } from "@/components/shared/page-header";
import { requireUser } from "@/lib/permissions";
import { formatIndianCurrency } from "@/features/pricing/pricing.utils";
import { getAdminPartnerPerformanceDetail } from "@/features/partners/partner.service";
import { AdminPartnerControls } from "@/features/partners/components/admin-partner-controls";

export default async function AdminPartnerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireUser("ADMIN");
  const { id } = await params;
  const detail = await getAdminPartnerPerformanceDetail(id);
  if (!detail) notFound();

  const { partner, metrics } = detail;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/admin/partners"
          className="text-secondary hover:text-foreground inline-flex items-center gap-1.5 text-sm"
        >
          <ArrowLeft className="size-4" />
          Back to Sales Partners
        </Link>
      </div>

      <PageHeader
        title={partner.user.fullName}
        description={`${partner.partnerCode} · ${partner.user.email} · Joined ${new Date(partner.joiningDate).toLocaleDateString("en-IN")}`}
        action={<StatusBadge status={partner.user.status} />}
      />

      {/* Performance Summary */}
      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">
            Verified &amp; Activity Metrics
          </h2>
          <p className="text-secondary text-xs">
            Self-reported call activity and follow-ups are shown alongside
            independently verified school conversions, collections, and approved
            commissions.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Assigned Leads" value={String(metrics.leadsAdded)} />
          <StatCard
            label="Unique Schools Contacted"
            value={String(metrics.uniqueSchoolsContacted)}
            note="Self-reported CallLog entries"
          />
          <StatCard
            label="Interested Pipeline"
            value={String(metrics.interestedSchools)}
          />
          <StatCard
            label="Demos Completed"
            value={String(metrics.demosCompleted)}
          />
          <StatCard
            label="Quotations Issued"
            value={String(metrics.quotationsIssued)}
          />
          <StatCard
            label="Verified Clients"
            value={String(metrics.verifiedClients)}
          />
          <StatCard
            label="Verified Collected Revenue"
            value={formatIndianCurrency(metrics.collectedRevenue.toString())}
          />
          <StatCard
            label="Approved Commission Earned"
            value={formatIndianCurrency(metrics.commissionEarned.toString())}
            note={`Follow-ups: ${metrics.followUpsCompleted}/${metrics.followUpsTotal}`}
          />
        </div>
      </section>

      {/* Admin Controls: Territory, Status, Targets */}
      <AdminPartnerControls
        partnerId={partner.id}
        partnerName={partner.user.fullName}
        currentStatus={partner.user.status}
        city={partner.city}
        district={partner.district}
        state={partner.state}
      />

      {/* Targets, Training, Payout Accounts, Support Tickets */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3 p-5">
          <h3 className="font-semibold">Assigned Targets</h3>
          {partner.targets.length > 0 ? (
            <ul className="divide-border divide-y text-sm">
              {partner.targets.map((t) => (
                <li
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div>
                    <p className="font-medium">
                      {t.targetType.replaceAll("_", " ")}:{" "}
                      {t.targetValue.toString()}
                    </p>
                    <p className="text-secondary text-xs">
                      {new Date(t.periodStart).toLocaleDateString("en-IN")} –{" "}
                      {new Date(t.periodEnd).toLocaleDateString("en-IN")}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-secondary text-sm">No targets assigned yet.</p>
          )}
        </Card>

        <Card className="space-y-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">
              Training &amp; Onboarding Progress
            </h3>
            <Badge>
              {metrics.completedTraining}/{metrics.totalPublishedTraining}{" "}
              modules
            </Badge>
          </div>
          <p className="text-secondary text-xs">
            Onboarding guide:{" "}
            {partner.onboardingCompletedAt
              ? `Completed on ${new Date(partner.onboardingCompletedAt).toLocaleDateString("en-IN")}`
              : "Not yet marked complete"}{" "}
            &middot; Terms accepted:{" "}
            {partner.termsAcceptedAt
              ? new Date(partner.termsAcceptedAt).toLocaleDateString("en-IN")
              : "Pending"}
          </p>
          {partner.trainingProgress.length > 0 ? (
            <ul className="divide-border divide-y text-xs">
              {partner.trainingProgress.map((tp, idx) => (
                <li
                  key={idx}
                  className="flex items-center justify-between gap-2 py-2"
                >
                  <span>{tp.trainingModule.title}</span>
                  <Badge>{tp.status}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-secondary text-sm">
              No training modules started yet.
            </p>
          )}
        </Card>

        <Card className="space-y-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">Payout Accounts (Masked)</h3>
            <Link
              href="/admin/payments?tab=payouts"
              className="text-primary text-xs underline"
            >
              Verify in Payments
            </Link>
          </div>
          {partner.payoutAccounts.length > 0 ? (
            <ul className="divide-border divide-y text-sm">
              {partner.payoutAccounts.map((acc) => (
                <li
                  key={acc.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div>
                    <p className="font-medium">
                      {acc.bankName} &middot; {acc.maskedAccountNumber}
                    </p>
                    <p className="text-secondary text-xs">
                      IFSC: {acc.ifscCode}
                    </p>
                  </div>
                  <Badge>{acc.verificationStatus}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-secondary text-sm">
              Partner has not saved a bank payout account yet.
            </p>
          )}
        </Card>

        <Card className="space-y-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">Recent Support Tickets</h3>
            <Link
              href="/admin/support"
              className="text-primary text-xs underline"
            >
              Support Inbox
            </Link>
          </div>
          {partner.supportTickets.length > 0 ? (
            <ul className="divide-border divide-y text-sm">
              {partner.supportTickets.map((ticket) => (
                <li
                  key={ticket.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div>
                    <p className="font-medium">{ticket.subject}</p>
                    <p className="text-secondary text-xs">
                      {ticket.ticketCode}
                    </p>
                  </div>
                  <Badge>{ticket.status}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-secondary text-sm">
              No support tickets from this partner.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
