import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { requireUser } from "@/lib/permissions";
import { getPartnerClientDetail } from "@/features/clients/client.service";
import { LeadWorkspaceNav } from "@/features/leads/components/lead-workspace-nav";

function money(amount: { toString(): string }, currency: string) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(Number(amount.toString()));
}

function label(value: string) {
  return value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/^\w/, (letter) => letter.toUpperCase());
}

export default async function PartnerClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser("SALES_PARTNER");
  if (!user.salesPartner) return null;
  const { id } = await params;
  const client = await getPartnerClientDetail(id, user.salesPartner.id);
  if (!client) notFound();

  const verified = client.payments
    .filter((payment) => payment.verificationStatus === "VERIFIED")
    .reduce((sum, payment) => sum + Number(payment.amount.toString()), 0);
  const reversed = client.payments
    .filter((payment) => payment.verificationStatus === "REVERSED")
    .reduce((sum, payment) => sum + Number(payment.amount.toString()), 0);
  const subscription = client.subscriptions[0];

  return (
    <div className="space-y-7">
      <PageHeader
        title={client.schoolName}
        description={`${client.clientCode} · ${label(client.status)} · Converted ${client.convertedAt.toLocaleDateString("en-IN")}`}
        action={
          <Link
            className="text-primary text-sm font-medium"
            href="/partner/leads/clients"
          >
            Back to clients
          </Link>
        }
      />
      <LeadWorkspaceNav current="clients" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">School information</h2>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-secondary">Contact person</dt>
              <dd className="mt-1">{client.contactPersonName}</dd>
            </div>
            <div>
              <dt className="text-secondary">Phone</dt>
              <dd className="mt-1">{client.primaryPhone}</dd>
            </div>
            <div>
              <dt className="text-secondary">Email</dt>
              <dd className="mt-1">{client.email ?? "Not provided"}</dd>
            </div>
            <div>
              <dt className="text-secondary">Students</dt>
              <dd className="mt-1">
                {client.studentCount.toLocaleString("en-IN")}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-secondary">Location</dt>
              <dd className="mt-1">
                {[
                  client.address,
                  client.city,
                  client.district,
                  client.state,
                  client.pinCode,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </dd>
            </div>
            <div>
              <dt className="text-secondary">Assigned partner</dt>
              <dd className="mt-1">
                {client.salesPartner.user.fullName} ·{" "}
                {client.salesPartner.partnerCode}
              </dd>
            </div>
          </dl>
        </Card>
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">Subscription and payments</h2>
          {subscription ? (
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-secondary">Package</dt>
                <dd className="mt-1">{subscription.planNameSnapshot}</dd>
              </div>
              <div>
                <dt className="text-secondary">Billing cycle</dt>
                <dd className="mt-1">{label(subscription.billingCycle)}</dd>
              </div>
              <div>
                <dt className="text-secondary">Contract value</dt>
                <dd className="mt-1">
                  {money(subscription.contractAmount, subscription.currency)}
                </dd>
              </div>
              <div>
                <dt className="text-secondary">Subscription status</dt>
                <dd className="mt-1">{label(subscription.status)}</dd>
              </div>
              <div>
                <dt className="text-secondary">Verified received</dt>
                <dd className="mt-1">
                  {money(
                    { toString: () => (verified - reversed).toFixed(2) },
                    subscription.currency,
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-secondary">Validity</dt>
                <dd className="mt-1">
                  {subscription.startDate?.toLocaleDateString("en-IN") ??
                    "Pending activation"}
                  {subscription.endDate
                    ? ` – ${subscription.endDate.toLocaleDateString("en-IN")}`
                    : ""}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-secondary text-sm">
              Subscription details are not available.
            </p>
          )}
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-4 p-5">
          <div>
            <h2 className="font-semibold">Onboarding progress</h2>
            <p className="text-secondary mt-1 text-sm">
              {client.onboarding
                ? label(client.onboarding.onboardingStatus)
                : "Not started"}
            </p>
          </div>
          {client.onboarding?.schoolPortalUrl && (
            <a
              className="text-primary text-sm font-medium underline"
              href={client.onboarding.schoolPortalUrl}
              target="_blank"
              rel="noreferrer"
            >
              Open school ERP portal
            </a>
          )}
          {client.onboarding?.schoolWebsiteUrl && (
            <a
              className="text-primary block text-sm font-medium underline"
              href={client.onboarding.schoolWebsiteUrl}
              target="_blank"
              rel="noreferrer"
            >
              Open school website
            </a>
          )}
          <ol className="space-y-3">
            {client.onboarding?.tasks.map((task) => (
              <li
                key={task.id}
                className="flex items-start justify-between gap-3 text-sm"
              >
                <span>{task.title}</span>
                <span className="text-secondary">{label(task.status)}</span>
              </li>
            ))}
          </ol>
        </Card>
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">Client activity</h2>
          {client.activities.length ? (
            <ol className="space-y-4">
              {client.activities.map((activity, index) => (
                <li
                  key={`${activity.createdAt.toISOString()}-${index}`}
                  className="border-border border-l pl-3"
                >
                  <p className="text-sm">{activity.description}</p>
                  <p className="text-secondary mt-1 text-xs">
                    {activity.createdAt.toLocaleString("en-IN")}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-secondary text-sm">No activity recorded yet.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
