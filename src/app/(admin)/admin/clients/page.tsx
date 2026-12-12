import Link from "next/link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { ClientAdminNavigation } from "@/features/clients/components/client-admin-navigation";
import { getAdminClientList } from "@/features/clients/client.service";
import { requireUser } from "@/lib/permissions";

export default async function AdminClientsPage() {
  await requireUser("ADMIN");
  const clients = await getAdminClientList();
  return (
    <div className="space-y-7">
      <PageHeader
        title="Clients"
        description="Review verified school clients, contract snapshots, and onboarding status."
      />
      <ClientAdminNavigation />
      {clients.length ? (
        <div className="grid gap-3">
          {clients.map((client) => {
            const subscription = client.subscriptions[0];
            return (
              <Card
                key={client.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <Link
                    href={`/admin/clients/${client.id}`}
                    className="font-semibold hover:underline"
                  >
                    {client.schoolName}
                  </Link>
                  <p className="text-secondary mt-1 text-sm">
                    {client.clientCode} · {client.city}
                    {client.state ? `, ${client.state}` : ""} ·{" "}
                    {client.salesPartner.user.fullName} (
                    {client.salesPartner.partnerCode})
                  </p>
                </div>
                <div className="text-sm sm:text-right">
                  <p>
                    {subscription?.planNameSnapshot ?? "Subscription pending"} ·{" "}
                    {subscription?.contractAmount.toString() ?? "—"}{" "}
                    {subscription?.currency}
                  </p>
                  <p className="text-secondary mt-1">
                    {client.status.replaceAll("_", " ")} ·{" "}
                    {subscription?.status.replaceAll("_", " ") ??
                      "No subscription"}
                  </p>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="text-secondary p-5 text-sm">
          No verified clients yet. Approved registrations will appear in the
          registration conversion queue.
        </Card>
      )}
    </div>
  );
}
