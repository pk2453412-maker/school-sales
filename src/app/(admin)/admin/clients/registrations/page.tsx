import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { ClientAdminNavigation } from "@/features/clients/components/client-admin-navigation";
import { RegistrationReviewCard } from "@/features/registrations/components/registration-review-card";
import { AttributionResolutionCard } from "@/features/registrations/components/attribution-resolution-card";
import { requireUser } from "@/lib/permissions";
import {
  getAdminRegistrationQueue,
  getRegistrationAttributionCandidates,
} from "@/features/registrations/registration.service";
import { getAdminConversionQueue } from "@/features/clients/client.service";
import { RegistrationConversionQueue } from "@/features/clients/components/registration-conversion-queue";

export default async function AdminRegistrationsPage() {
  await requireUser("ADMIN");
  const [registrations, conflicts, conversions] = await Promise.all([
    getAdminRegistrationQueue(),
    getRegistrationAttributionCandidates(),
    getAdminConversionQueue(),
  ]);
  return (
    <div className="space-y-7">
      <PageHeader
        title="School registrations"
        description="Review school information, preserve existing lead ownership, and convert eligible registrations only after verified funds meet the approved terms."
      />
      <ClientAdminNavigation />
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">
          Attribution conflicts ({conflicts.length})
        </h2>
        {conflicts.length ? (
          conflicts.map((candidate) => (
            <AttributionResolutionCard
              key={candidate.id}
              candidate={candidate}
            />
          ))
        ) : (
          <Card className="text-secondary p-4 text-sm">
            No referral attribution conflicts are waiting for review.
          </Card>
        )}
      </section>
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">
          Registration review ({registrations.length})
        </h2>
        {registrations.length ? (
          registrations.map((registration) => (
            <RegistrationReviewCard
              key={registration.id}
              registration={registration}
            />
          ))
        ) : (
          <Card className="text-secondary p-4 text-sm">
            No registrations need review.
          </Card>
        )}
      </section>
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">
          Approved registrations ready for conversion ({conversions.length})
        </h2>
        {conversions.length ? (
          conversions.map((registration) => (
            <RegistrationConversionQueue
              key={registration.id}
              registration={registration}
            />
          ))
        ) : (
          <Card className="text-secondary p-4 text-sm">
            No approved registrations are waiting for conversion.
          </Card>
        )}
      </section>
    </div>
  );
}
