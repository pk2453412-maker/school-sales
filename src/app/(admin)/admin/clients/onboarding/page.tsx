import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { ClientAdminNavigation } from "@/features/clients/components/client-admin-navigation";
import { OnboardingControls } from "@/features/clients/components/onboarding-controls";
import { getAdminOnboardingQueue } from "@/features/clients/client.service";
import { requireUser } from "@/lib/permissions";

export default async function AdminClientOnboardingPage() {
  await requireUser("ADMIN");
  const onboardingItems = await getAdminOnboardingQueue();
  return (
    <div className="space-y-7">
      <PageHeader
        title="School onboarding"
        description="Manage applicable onboarding tasks, record manual provisioning in the separate ERP, and activate only after verification."
      />
      <ClientAdminNavigation />
      {onboardingItems.length ? (
        <div className="space-y-4">
          {onboardingItems.map((item) => (
            <Card key={item.id} className="space-y-4 p-5">
              <header>
                <h2 className="font-semibold">{item.client.schoolName}</h2>
                <p className="text-secondary mt-1 text-sm">
                  {item.client.clientCode} · {item.client.city} ·{" "}
                  {item.client.salesPartner.user.fullName} ·{" "}
                  {item.onboardingStatus.replaceAll("_", " ")}
                </p>
              </header>
              <OnboardingControls
                clientId={item.client.id}
                tasks={item.tasks}
                externalSchoolId={item.externalSchoolId}
                schoolPortalUrl={item.schoolPortalUrl}
              />
            </Card>
          ))}
        </div>
      ) : (
        <Card className="text-secondary p-5 text-sm">
          No school onboarding is currently in progress.
        </Card>
      )}
    </div>
  );
}
