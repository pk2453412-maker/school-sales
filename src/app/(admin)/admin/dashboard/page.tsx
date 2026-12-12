import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CheckCircle2,
  Cpu,
  LifeBuoy,
  Megaphone,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { PageHeader } from "@/components/shared/page-header";
import { InvitationForm } from "@/components/admin/invitation-form";
import { requireUser } from "@/lib/permissions";
import { isMailConfigured } from "@/features/auth/mail";
import { formatIndianCurrency } from "@/features/pricing/pricing.utils";
import {
  getAdminDashboardData,
  type AdminRangeKey,
} from "@/features/dashboard/services/admin-dashboard.service";
import { AdminDashboardCharts } from "@/features/dashboard/components/admin-charts";

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  await requireUser("ADMIN");
  const params = await searchParams;
  const rawRange = params.range;
  const range: AdminRangeKey =
    rawRange === "30d" ||
    rawRange === "90d" ||
    rawRange === "365d" ||
    rawRange === "all"
      ? rawRange
      : "90d";

  const [data, smtpConfigured] = await Promise.all([
    getAdminDashboardData(range),
    Promise.resolve(isMailConfigured()),
  ]);
  const {
    kpis,
    attentionItems,
    charts,
    upcomingRenewals,
    activeAnnouncements,
  } = data;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Admin Dashboard"
        description="Live operational, revenue, commission, and partner health across ArclivoLabs."
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/admin/payments"
              className="border-border bg-card hover:bg-muted inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium"
            >
              <Wallet className="size-3.5" />
              Payments &amp; Payouts
            </Link>
            <Link
              href="/admin/support"
              className="border-border bg-card hover:bg-muted inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium"
            >
              <LifeBuoy className="size-3.5" />
              Support ({kpis.openSupportTickets})
            </Link>
            <Link
              href="/admin/announcements"
              className="border-border bg-card hover:bg-muted inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium"
            >
              <Megaphone className="size-3.5" />
              Announcements
            </Link>
            <Link
              href="/admin/automation"
              className="border-border bg-card hover:bg-muted inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium"
            >
              <Cpu className="size-3.5" />
              Automation
            </Link>
          </div>
        }
      />

      {/* Needs Your Attention Action Center */}
      <section aria-labelledby="attention-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="text-warning size-5" aria-hidden="true" />
            <h2 id="attention-heading" className="text-lg font-semibold">
              Needs Your Attention
            </h2>
          </div>
          {attentionItems.length > 0 && (
            <Badge>
              {attentionItems.reduce((sum, item) => sum + item.count, 0)}{" "}
              pending actions
            </Badge>
          )}
        </div>

        {attentionItems.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {attentionItems.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                className="border-border bg-card hover:border-primary/50 focus-visible:ring-primary group rounded-xl border p-4 transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge
                        className={
                          item.urgency === "CRITICAL"
                            ? "bg-danger/10 text-danger"
                            : item.urgency === "HIGH"
                              ? "bg-warning/10 text-warning"
                              : ""
                        }
                      >
                        {item.urgency}
                      </Badge>
                      <span className="text-foreground text-xl font-semibold tabular-nums">
                        {item.count}
                      </span>
                    </div>
                    <p className="text-foreground font-medium">{item.label}</p>
                    <p className="text-secondary text-xs leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                  <ArrowRight className="text-secondary group-hover:text-primary mt-1 size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <Card className="flex items-center gap-3 p-4">
            <CheckCircle2 className="text-success size-5 shrink-0" />
            <p className="text-secondary text-sm">
              No urgent approvals, disputes, payment checks, or automation
              failures need attention right now.
            </p>
          </Card>
        )}
      </section>

      {/* Network & Sales Overview */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Partner &amp; School Pipeline</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Sales Partners"
            value={`${kpis.activePartners} / ${kpis.totalPartners}`}
            note="Active vs total registered"
          />
          <StatCard
            label="Total School Leads"
            value={String(kpis.totalLeads)}
            note={`${kpis.interestedLeads} interested or in negotiation`}
          />
          <StatCard
            label="Scheduled Demos"
            value={String(kpis.scheduledDemos)}
            note="Scheduled demonstrations"
          />
          <StatCard
            label="Converted Schools"
            value={String(kpis.convertedSchools)}
            note={`${kpis.activeSubscriptions} active subscriptions, ${kpis.schoolsUnderOnboarding} onboarding`}
          />
        </div>
      </section>

      {/* Financial Position — Contract Value vs Collected vs Liabilities */}
      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Financial Summary</h2>
          <p className="text-secondary text-xs">
            Collected revenue reflects verified school receipts only. Unpaid
            contract value and commission liabilities are shown separately.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Total Contract Value"
            value={formatIndianCurrency(kpis.totalContractValue)}
            note={`Outstanding receivable: ${formatIndianCurrency(kpis.outstandingClientPayments)}`}
          />
          <StatCard
            label="Verified Collected Revenue"
            value={formatIndianCurrency(kpis.collectedRevenue)}
            note={`Refunds / reversals: ${formatIndianCurrency(kpis.refundsAndReversals)}`}
          />
          <StatCard
            label="Commission Liability"
            value={formatIndianCurrency(kpis.approvedUnpaidCommission)}
            note={`Pending approval: ${formatIndianCurrency(kpis.pendingCommission)}`}
          />
          <StatCard
            label="Commission Paid & Payouts"
            value={formatIndianCurrency(kpis.totalPaidCommission)}
            note={`${kpis.pendingPayoutRequests} open payout requests (${formatIndianCurrency(kpis.pendingPayoutAmount)})`}
          />
        </div>
      </section>

      {/* 4 Responsive Charts */}
      <AdminDashboardCharts range={range} charts={charts} />

      {/* Upcoming Renewals & Announcements */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">
                Upcoming Subscription Renewals
              </h2>
              <p className="text-secondary text-xs">
                Active subscriptions expiring within 30 days.
              </p>
            </div>
            <Link
              href="/admin/clients"
              className="text-primary text-xs underline"
            >
              All clients
            </Link>
          </div>
          {upcomingRenewals.length > 0 ? (
            <ul className="divide-border divide-y text-sm">
              {upcomingRenewals.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/admin/clients/${item.clientId}`}
                      className="text-foreground hover:text-primary font-medium underline"
                    >
                      {item.schoolName}
                    </Link>
                    <p className="text-secondary text-xs">
                      {item.clientCode} &middot; {item.planName} &middot;{" "}
                      {item.partnerName}
                    </p>
                  </div>
                  <Badge className="bg-warning/10 text-warning">
                    {item.endDate
                      ? new Date(item.endDate).toLocaleDateString("en-IN")
                      : "Pending end date"}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-secondary text-sm">
              No active subscriptions are due for renewal within 30 days.
            </p>
          )}
        </Card>

        <Card className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BellRing className="text-primary size-4" />
              <h2 className="text-base font-semibold">Active Announcements</h2>
            </div>
            <Link
              href="/admin/announcements"
              className="text-primary text-xs underline"
            >
              Manage
            </Link>
          </div>
          {activeAnnouncements.length > 0 ? (
            <ul className="divide-border divide-y text-sm">
              {activeAnnouncements.map((item) => (
                <li key={item.id} className="space-y-1 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{item.title}</span>
                    <Badge className="border-border bg-muted text-secondary border">
                      {item.priority}
                    </Badge>
                  </div>
                  <p className="text-secondary line-clamp-2 text-xs">
                    {item.content}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-secondary text-sm">
              No active announcements published.
            </p>
          )}
        </Card>
      </div>

      {/* Invite Sales Partner */}
      <section aria-labelledby="invite-heading">
        <Card className="max-w-2xl p-6">
          <h2 id="invite-heading" className="text-lg font-semibold">
            Invite a Sales Partner
          </h2>
          <p className="text-secondary mt-1 mb-5 text-sm leading-6">
            Generate a single-use expiring onboarding link. Optionally send it
            via SMTP when email configuration is active.
          </p>
          <InvitationForm smtpConfigured={smtpConfigured} />
        </Card>
      </section>
    </div>
  );
}
