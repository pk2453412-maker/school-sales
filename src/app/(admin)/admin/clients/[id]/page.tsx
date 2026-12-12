import { notFound } from "next/navigation";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { ClientAdminNavigation } from "@/features/clients/components/client-admin-navigation";
import { ClientLifecycleControl } from "@/features/clients/components/client-lifecycle-control";
import { OnboardingControls } from "@/features/clients/components/onboarding-controls";
import { getAdminClientDetail } from "@/features/clients/client.service";
import { PaymentReversalControl } from "@/features/payment-verification/components/payment-reversal-control";
import { PaymentEvidenceDeleteControl } from "@/features/payment-verification/components/payment-evidence-delete-control";
import { requireUser } from "@/lib/permissions";

function label(value: string) {
  return value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/^\w/, (letter) => letter.toUpperCase());
}

export default async function AdminClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireUser("ADMIN");
  const { id } = await params;
  const client = await getAdminClientDetail(id);
  if (!client) notFound();
  const subscription = client.subscriptions[0];
  return (
    <div className="space-y-7">
      <PageHeader
        title={client.schoolName}
        description={`${client.clientCode} · ${label(client.status)} · Converted ${client.convertedAt.toLocaleDateString("en-IN")}`}
      />
      <ClientAdminNavigation />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3 p-5">
          <h2 className="font-semibold">School and sales ownership</h2>
          <p className="text-sm">
            {client.contactPersonName} · {client.primaryPhone} ·{" "}
            {client.email ?? "No email"}
          </p>
          <p className="text-secondary text-sm">
            {[
              client.address,
              client.city,
              client.district,
              client.state,
              client.pinCode,
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
          <p className="text-sm">
            Partner: {client.salesPartner.user.fullName} ·{" "}
            {client.salesPartner.partnerCode}
          </p>
          <p className="text-sm">
            Source: {label(client.clientSource)} · Students:{" "}
            {client.studentCount.toLocaleString("en-IN")}
          </p>
        </Card>
        <Card className="space-y-3 p-5">
          <h2 className="font-semibold">Subscription snapshot</h2>
          {subscription ? (
            <>
              <p className="text-sm">
                {subscription.planNameSnapshot} ·{" "}
                {label(subscription.billingCycle)} ·{" "}
                {subscription.studentCount.toLocaleString("en-IN")} students
              </p>
              <p className="text-sm">
                Contract value {subscription.contractAmount.toString()}{" "}
                {subscription.currency} · Tax{" "}
                {subscription.taxAmount.toString()} {subscription.currency}
              </p>
              <p className="text-secondary text-sm">
                {label(subscription.status)}
                {subscription.startDate
                  ? ` · ${subscription.startDate.toLocaleDateString("en-IN")} – ${subscription.endDate?.toLocaleDateString("en-IN") ?? "—"}`
                  : " · Pending activation"}
              </p>
            </>
          ) : (
            <p className="text-secondary text-sm">No subscription record.</p>
          )}
        </Card>
      </div>
      <Card className="space-y-4 p-5">
        <h2 className="font-semibold">Payment history</h2>
        {client.payments.length ? (
          client.payments.map((payment) => (
            <div key={payment.id} className="border-border border-t pt-3">
              <p className="text-sm font-medium">
                {payment.paymentCode} · {payment.amount.toString()}{" "}
                {payment.currency} · {label(payment.verificationStatus)} ·{" "}
                {label(payment.paymentMethod)}
              </p>
              <p className="text-secondary mt-1 text-xs">
                {payment.paymentDate.toLocaleDateString("en-IN")} · Reference:{" "}
                {payment.transactionReference ?? "Not provided"}
              </p>
              {payment.evidence.map((evidence) => (
                <div key={evidence.id}>
                  <a
                    className="text-primary mt-2 inline-block text-sm underline"
                    href={`/api/payments/evidence/${evidence.id}`}
                  >
                    View {evidence.originalFileName}
                  </a>
                  <PaymentEvidenceDeleteControl evidenceId={evidence.id} />
                </div>
              ))}
              {payment.verificationStatus === "VERIFIED" &&
                payment.reversesPaymentId === null &&
                !payment.reversal && (
                  <PaymentReversalControl
                    paymentId={payment.id}
                    paymentCode={payment.paymentCode}
                  />
                )}
            </div>
          ))
        ) : (
          <p className="text-secondary text-sm">
            No payments are linked to this client.
          </p>
        )}
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">Onboarding</h2>
          {client.onboarding ? (
            <OnboardingControls
              clientId={client.id}
              tasks={client.onboarding.tasks}
              externalSchoolId={client.onboarding.externalSchoolId}
              schoolPortalUrl={client.onboarding.schoolPortalUrl}
            />
          ) : (
            <p className="text-secondary text-sm">No onboarding record.</p>
          )}
        </Card>
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">Lifecycle status</h2>
          <p className="text-secondary text-sm">
            Changing lifecycle status does not edit the historical contract
            amount or verified payment history.
          </p>
          <ClientLifecycleControl clientId={client.id} status={client.status} />
        </Card>
      </div>
      <Card className="space-y-4 p-5">
        <h2 className="font-semibold">Client activity</h2>
        {client.activities.map((activity, index) => (
          <div
            key={`${activity.createdAt.toISOString()}-${index}`}
            className="border-border border-l pl-3"
          >
            <p className="text-sm">{activity.description}</p>
            <p className="text-secondary mt-1 text-xs">
              {activity.createdAt.toLocaleString("en-IN")}
            </p>
          </div>
        ))}
      </Card>
    </div>
  );
}
