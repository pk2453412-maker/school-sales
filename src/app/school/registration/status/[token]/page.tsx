import Link from "next/link";
import { Card } from "@/components/ui/card";
import { getPublicRegistrationStatus } from "@/features/registrations/registration.service";
import { PaymentReportForm } from "@/features/payment-verification/components/payment-report-form";
import { SchoolRegistrationForm } from "@/features/registrations/components/school-registration-form";

const statusLabel: Record<string, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  UNDER_REVIEW: "Under review",
  CHANGES_REQUESTED: "Changes requested",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};

export default async function SchoolRegistrationStatusPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const record = await getPublicRegistrationStatus(token);
  if (!record) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-12">
        <Card className="space-y-2 p-6">
          <h1 className="text-xl font-semibold">Status link unavailable</h1>
          <p className="text-secondary text-sm leading-6">
            This private status link has expired or is no longer valid.
          </p>
        </Card>
      </main>
    );
  }
  const registration = record.registration;
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-12">
      <Card className="space-y-4 p-6 sm:p-8">
        <p className="text-primary text-sm font-semibold">
          Registration status
        </p>
        <h1 className="text-2xl font-semibold">{registration.schoolName}</h1>
        <p className="text-secondary">
          Reference:{" "}
          <span className="font-mono">{registration.registrationCode}</span>
        </p>
        <p className="bg-muted inline-flex rounded-full px-3 py-1 text-sm font-medium">
          {statusLabel[registration.status] ?? registration.status}
        </p>
        {registration.paymentClarification && (
          <div className="bg-warning/10 text-warning rounded-lg p-3 text-sm">
            {registration.paymentClarification}
          </div>
        )}
        {registration.reviewNote &&
          registration.status === "CHANGES_REQUESTED" && (
            <div className="bg-warning/10 text-warning rounded-lg p-3 text-sm">
              Requested corrections: {registration.reviewNote}
            </div>
          )}
        {registration.rejectionReason && (
          <div className="bg-danger/10 text-danger rounded-lg p-3 text-sm">
            {registration.rejectionReason}
          </div>
        )}
        {registration.status === "APPROVED" &&
          registration.attributedPartnerId &&
          registration.quotation?.status === "ACCEPTED" && (
            <PaymentReportForm
              statusToken={token}
              quotationNumber={registration.quotation.quotationNumber}
              totalAmount={registration.quotation.totalAmount.toString()}
              currency={registration.quotation.currency}
            />
          )}
        {registration.status === "CHANGES_REQUESTED" && (
          <SchoolRegistrationForm
            token={token}
            updateRequested
            defaults={{
              schoolName: registration.schoolName,
              contactPersonName: registration.contactPersonName,
              primaryPhone: registration.primaryPhone,
              email: registration.email,
              website: registration.website,
              city: registration.city,
              state: registration.state,
              district: registration.district,
              address: registration.address,
              pinCode: registration.pinCode,
              studentCount: registration.studentCount,
              udiseCode: registration.udiseCode,
              existingSoftware: registration.existingSoftware,
              requirements: registration.requirements,
            }}
          />
        )}
        {registration.payments.length > 0 && (
          <section className="space-y-2 border-t pt-4">
            <h2 className="font-semibold">Payment reports</h2>
            {registration.payments.map((payment) => (
              <p key={payment.paymentCode} className="text-secondary text-sm">
                {payment.paymentCode} · {payment.amount.toString()}{" "}
                {payment.currency} ·{" "}
                {payment.verificationStatus.replaceAll("_", " ")}
              </p>
            ))}
            <p className="text-secondary text-xs">
              A submitted payment report or receipt is not confirmation of
              payment. An administrator will verify actual receipt.
            </p>
          </section>
        )}
        {registration.activities.length > 0 && (
          <section className="space-y-2 border-t pt-4">
            <h2 className="font-semibold">Registration history</h2>
            {registration.activities.map((activity, index) => (
              <p
                key={`${activity.createdAt.toISOString()}-${index}`}
                className="text-secondary text-sm"
              >
                {activity.description} ·{" "}
                {activity.createdAt.toLocaleDateString("en-IN")}
              </p>
            ))}
          </section>
        )}
        <p className="text-secondary text-sm leading-6">
          Approval does not mean payment has been received or the ERP account
          has been activated.
        </p>
        <Link href="/" className="text-primary text-sm underline">
          ArclivoLabs
        </Link>
      </Card>
    </main>
  );
}
