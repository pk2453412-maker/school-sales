import Link from "next/link";
import { ArrowUpRight, Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { requireUser } from "@/lib/permissions";
import { getPartnerClientList } from "@/features/clients/client.service";
import { getPartnerRegistrations } from "@/features/registrations/registration.service";
import { PaymentReportForm } from "@/features/payment-verification/components/payment-report-form";
import { LeadWorkspaceNav } from "@/features/leads/components/lead-workspace-nav";

type SearchParams = Promise<{ q?: string; status?: string }>;

function money(value: { toString(): string }) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value.toString()));
}

function statusLabel(status: string) {
  return status
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/^\w/, (letter) => letter.toUpperCase());
}

export default async function PartnerClientsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return null;
  const params = await searchParams;
  const [{ clients, metrics }, registrations] = await Promise.all([
    getPartnerClientList(user.salesPartner.id, {
      search: params.q,
      status: params.status,
    }),
    getPartnerRegistrations(user.salesPartner.id),
  ]);
  const metricsList = [
    ["Verified clients", metrics.totalClients.toString()],
    ["Active schools", metrics.activeClients.toString()],
    ["Onboarding", metrics.onboardingClients.toString()],
    ["Expired subscriptions", metrics.expiredSubscriptions.toString()],
    ["Contract value", money(metrics.contractAmount)],
    ["Verified payments", money(metrics.verifiedPayments)],
  ];

  return (
    <div className="space-y-7">
      <PageHeader
        title="My clients"
        description="Track schools you've converted. Contract value and verified payments are shown separately."
      />
      <LeadWorkspaceNav current="clients" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {metricsList.map(([label, value]) => (
          <Card key={label} className="p-4">
            <p className="text-secondary text-sm">{label}</p>
            <p className="mt-2 text-xl font-semibold">{value}</p>
          </Card>
        ))}
      </div>
      <Card className="p-4">
        <form method="get" className="grid gap-3 sm:grid-cols-[1fr_200px_auto]">
          <label className="relative">
            <span className="sr-only">Search clients</span>
            <Search
              className="text-secondary absolute top-3 left-3 size-4"
              aria-hidden="true"
            />
            <input
              name="q"
              defaultValue={params.q}
              placeholder="School, client code, city or contact"
              className="border-border bg-card h-11 w-full rounded-lg border pr-3 pl-9 text-sm"
            />
          </label>
          <label>
            <span className="sr-only">Filter by client status</span>
            <select
              name="status"
              defaultValue={params.status ?? ""}
              className="border-border bg-card h-11 w-full rounded-lg border px-3 text-sm"
            >
              <option value="">All clients</option>
              <option value="ONBOARDING">Onboarding</option>
              <option value="ACTIVE">Active</option>
              <option value="EXPIRED">Expired</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </label>
          <button
            className="bg-primary min-h-11 rounded-lg px-4 font-medium text-white"
            type="submit"
          >
            Search
          </button>
        </form>
      </Card>
      {clients.length ? (
        <>
          <div className="hidden overflow-hidden rounded-xl border md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-secondary">
                <tr>
                  <th className="p-3 font-medium">School</th>
                  <th className="p-3 font-medium">Location</th>
                  <th className="p-3 font-medium">Package</th>
                  <th className="p-3 font-medium">Students</th>
                  <th className="p-3 font-medium">Contract</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3" />
                </tr>
              </thead>
              <tbody>
                {clients.map((client) => {
                  const subscription = client.subscriptions[0];
                  return (
                    <tr key={client.id} className="border-t">
                      <td className="p-3">
                        <Link
                          className="font-medium hover:underline"
                          href={`/partner/leads/clients/${client.id}`}
                        >
                          {client.schoolName}
                        </Link>
                        <p className="text-secondary mt-1 text-xs">
                          {client.clientCode}
                        </p>
                      </td>
                      <td className="p-3">
                        {client.city}
                        {client.state ? `, ${client.state}` : ""}
                      </td>
                      <td className="p-3">
                        {subscription?.planNameSnapshot ?? "—"}
                      </td>
                      <td className="p-3">
                        {client.studentCount.toLocaleString("en-IN")}
                      </td>
                      <td className="p-3">
                        {subscription
                          ? money(subscription.contractAmount)
                          : "—"}
                      </td>
                      <td className="p-3">{statusLabel(client.status)}</td>
                      <td className="p-3">
                        <Link
                          href={`/partner/leads/clients/${client.id}`}
                          aria-label={`View ${client.schoolName}`}
                        >
                          <ArrowUpRight className="size-4" aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="grid gap-3 md:hidden">
            {clients.map((client) => {
              const subscription = client.subscriptions[0];
              const tasks = client.onboarding?.tasks ?? [];
              const completed = tasks.filter(
                (task) =>
                  task.status === "COMPLETED" || task.status === "SKIPPED",
              ).length;
              return (
                <Card key={client.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-semibold">{client.schoolName}</h2>
                      <p className="text-secondary mt-1 text-sm">
                        {client.city} ·{" "}
                        {subscription?.planNameSnapshot ?? "Package pending"}
                      </p>
                    </div>
                    <span className="bg-muted rounded-full px-2.5 py-1 text-xs">
                      {statusLabel(client.status)}
                    </span>
                  </div>
                  <p className="text-secondary text-sm">
                    {client.studentCount.toLocaleString("en-IN")} students
                    {tasks.length
                      ? ` · Onboarding ${completed}/${tasks.length}`
                      : ""}
                  </p>
                  <Link
                    className="text-primary inline-flex items-center gap-1 text-sm font-medium"
                    href={`/partner/leads/clients/${client.id}`}
                  >
                    View client{" "}
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Link>
                </Card>
              );
            })}
          </div>
        </>
      ) : (
        <Card className="p-6 text-center">
          <h2 className="font-semibold">No clients found</h2>
          <p className="text-secondary mt-2 text-sm">
            Verified school clients will appear here.
          </p>
        </Card>
      )}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">School registrations</h2>
          <p className="text-secondary mt-1 text-sm">
            Registrations become clients only after required payment
            verification and administrator conversion.
          </p>
        </div>
        {registrations.length ? (
          registrations.map((registration) => (
            <Card key={registration.id} className="space-y-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-medium">{registration.schoolName}</h3>
                  <p className="text-secondary mt-1 text-sm">
                    {registration.registrationCode} · {registration.city} ·{" "}
                    {statusLabel(registration.status)}
                  </p>
                </div>
                {registration.quotation && (
                  <p className="text-sm">
                    {registration.quotation.quotationNumber} ·{" "}
                    {money(registration.quotation.totalAmount)}{" "}
                    {registration.quotation.currency}
                  </p>
                )}
              </div>
              {registration.status === "APPROVED" && registration.quotation && (
                <PaymentReportForm
                  registrationId={registration.id}
                  quotationNumber={registration.quotation.quotationNumber}
                  totalAmount={registration.quotation.totalAmount.toString()}
                  currency={registration.quotation.currency}
                />
              )}
              {registration.payments.length > 0 && (
                <p className="text-secondary text-xs">
                  Latest payment: {registration.payments[0].paymentCode} ·{" "}
                  {registration.payments[0].amount.toString()}{" "}
                  {registration.payments[0].currency} ·{" "}
                  {statusLabel(registration.payments[0].verificationStatus)}
                </p>
              )}
            </Card>
          ))
        ) : (
          <Card className="text-secondary p-4 text-sm">
            No school registrations yet.
          </Card>
        )}
      </section>
    </div>
  );
}
