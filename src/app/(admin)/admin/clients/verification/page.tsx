import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { ClientAdminNavigation } from "@/features/clients/components/client-admin-navigation";
import { PaymentReviewCard } from "@/features/payment-verification/components/payment-review-card";
import { getAdminPaymentsQueue } from "@/features/payment-verification/payment.service";
import { requireUser } from "@/lib/permissions";

export default async function AdminClientVerificationPage() {
  await requireUser("ADMIN");
  const payments = await getAdminPaymentsQueue();
  return (
    <div className="space-y-7">
      <PageHeader
        title="Payment verification"
        description="Verify reported payments independently against authorized company financial records. Evidence uploads alone are not proof of receipt."
      />
      <ClientAdminNavigation />
      {payments.length ? (
        <div className="space-y-4">
          {payments.map((payment) => (
            <PaymentReviewCard key={payment.id} payment={payment} />
          ))}
        </div>
      ) : (
        <Card className="text-secondary p-5 text-sm">
          No payments are waiting for verification.
        </Card>
      )}
    </div>
  );
}
