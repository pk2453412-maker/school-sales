import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { InvitationForm } from "@/components/admin/invitation-form";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/permissions";
import { isMailConfigured } from "@/features/auth/mail";
import { getAdminPartnerDirectory } from "@/features/partners/partner.service";

export default async function AdminPartnersPage({
  searchParams,
}: {
  searchParams: Promise<{
    search?: string;
    status?: string;
    territory?: string;
  }>;
}) {
  await requireUser("ADMIN");
  const params = await searchParams;
  const [partners, pendingInvitations, smtpConfigured] = await Promise.all([
    getAdminPartnerDirectory({
      search: params.search,
      status: params.status,
      territory: params.territory,
    }),
    db.partnerInvitation.findMany({
      where: { usedAt: null },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        email: true,
        expiresAt: true,
        createdAt: true,
      },
    }),
    Promise.resolve(isMailConfigured()),
  ]);

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title="Sales Partners"
        description="Search partners, inspect individual performance, configure territories and targets, and send single-use invitations."
      />

      {/* Invite Partner Card */}
      <Card className="p-5 sm:p-6">
        <h2 className="text-base font-semibold">Invite New Sales Partner</h2>
        <p className="text-secondary mt-1 mb-4 text-xs">
          Generates a single-use expiring onboarding link. Partners with
          financial or client history are never permanently deleted.
        </p>
        <InvitationForm smtpConfigured={smtpConfigured} />
      </Card>

      {/* Filters */}
      <Card className="p-4">
        <form method="get" className="grid gap-3 sm:grid-cols-4 sm:items-end">
          <div className="space-y-1">
            <Label htmlFor="partner-search">Search Name / Email / Code</Label>
            <Input
              id="partner-search"
              name="search"
              defaultValue={params.search ?? ""}
              placeholder="ARC- or name..."
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="partner-status">Account Status</Label>
            <Select
              id="partner-status"
              name="status"
              defaultValue={params.status ?? ""}
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="PENDING">Pending</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="INACTIVE">Inactive</option>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="partner-territory">City / District / State</Label>
            <Input
              id="partner-territory"
              name="territory"
              defaultValue={params.territory ?? ""}
              placeholder="Filter territory..."
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1 gap-1.5">
              <Search className="size-4" />
              Filter
            </Button>
            {(params.search || params.status || params.territory) && (
              <Link
                href="/admin/partners"
                className="border-border bg-card hover:bg-muted inline-flex min-h-10 items-center justify-center rounded-lg border px-3 text-xs font-medium"
              >
                Reset
              </Link>
            )}
          </div>
        </form>
      </Card>

      {/* Partner Directory */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">
            Partner Directory ({partners.length})
          </h2>
          <a
            href="/api/admin/reports/export?type=partners"
            className="text-primary text-xs font-medium underline"
          >
            Export Performance CSV
          </a>
        </div>

        {partners.length > 0 ? (
          <>
            {/* Desktop Table */}
            <Card className="hidden overflow-x-auto lg:block">
              <table className="w-full text-left text-sm">
                <thead className="border-border bg-muted/40 border-b text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3 font-medium">Partner</th>
                    <th className="px-4 py-3 font-medium">Territory</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Leads</th>
                    <th className="px-4 py-3 font-medium">Clients</th>
                    <th className="px-4 py-3 font-medium">Commissions</th>
                    <th className="px-4 py-3 font-medium">Last Login</th>
                    <th className="px-4 py-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-border divide-y">
                  {partners.map((partner) => (
                    <tr key={partner.id} className="hover:bg-muted/30">
                      <td className="px-4 py-3">
                        <p className="font-medium">{partner.user.fullName}</p>
                        <p className="text-secondary text-xs">
                          {partner.partnerCode} &middot; {partner.user.email}
                        </p>
                      </td>
                      <td className="text-secondary px-4 py-3 text-xs">
                        {[partner.city, partner.district, partner.state]
                          .filter(Boolean)
                          .join(", ") || "Not assigned"}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={partner.user.status} />
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {partner._count.assignedLeads}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {partner._count.schoolClients}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {partner._count.commissionTransactions}
                      </td>
                      <td className="text-secondary px-4 py-3 text-xs">
                        {partner.user.lastLoginAt
                          ? new Date(
                              partner.user.lastLoginAt,
                            ).toLocaleDateString("en-IN")
                          : "Never"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/admin/partners/${partner.id}`}
                          className="text-primary inline-flex items-center gap-1 text-xs font-medium underline"
                        >
                          Manage &amp; Performance
                          <ArrowRight className="size-3.5" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>

            {/* Mobile Cards */}
            <div className="grid grid-cols-1 gap-3 lg:hidden">
              {partners.map((partner) => (
                <Card key={partner.id} className="min-w-0 space-y-3 p-4">
                  <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">
                        {partner.user.fullName}
                      </p>
                      <p className="text-secondary text-xs break-all">
                        {partner.partnerCode} &middot; {partner.user.email}
                      </p>
                    </div>
                    <StatusBadge status={partner.user.status} />
                  </div>
                  <div className="text-secondary grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-foreground block font-medium">
                        {partner._count.assignedLeads}
                      </span>
                      Leads
                    </div>
                    <div>
                      <span className="text-foreground block font-medium">
                        {partner._count.schoolClients}
                      </span>
                      Clients
                    </div>
                    <div>
                      <span className="text-foreground block font-medium">
                        {partner._count.commissionTransactions}
                      </span>
                      Commissions
                    </div>
                  </div>
                  <div className="border-border flex items-center justify-between border-t pt-2.5 text-xs">
                    <span className="text-secondary">
                      {[partner.city, partner.state]
                        .filter(Boolean)
                        .join(", ") || "No territory"}
                    </span>
                    <Link
                      href={`/admin/partners/${partner.id}`}
                      className="text-primary font-medium underline"
                    >
                      View Performance
                    </Link>
                  </div>
                </Card>
              ))}
            </div>
          </>
        ) : (
          <EmptyState
            title="No sales partners match your filter"
            description="Invite a partner above or adjust your search filters."
          />
        )}
      </section>

      {/* Pending Invitations */}
      {pendingInvitations.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold">
            Pending Partner Invitations ({pendingInvitations.length})
          </h2>
          <Card className="divide-border divide-y">
            {pendingInvitations.map((inv) => {
              const expired = inv.expiresAt < new Date();
              return (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium">{inv.email}</p>
                    <p className="text-secondary text-xs">
                      Sent {new Date(inv.createdAt).toLocaleDateString("en-IN")}{" "}
                      &middot; Expires{" "}
                      {new Date(inv.expiresAt).toLocaleDateString("en-IN")}
                    </p>
                  </div>
                  <Badge className={expired ? "bg-danger/10 text-danger" : ""}>
                    {expired ? "Expired" : "Pending acceptance"}
                  </Badge>
                </div>
              );
            })}
          </Card>
        </section>
      )}
    </div>
  );
}
