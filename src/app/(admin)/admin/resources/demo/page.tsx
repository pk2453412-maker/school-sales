import { PageHeader } from "@/components/shared/page-header";
import { PageSection } from "@/components/shared/page-section";
import { DemoEnvironmentAdmin } from "@/features/demos/components/demo-environment-admin";
import { getAdminDemoEnvironments } from "@/features/demos/demo.service";

export default async function AdminDemoEnvironmentPage() {
  const data = await getAdminDemoEnvironments();
  return (
    <>
      <PageHeader
        title="Demo environments"
        description="Configure approved external product demonstrations for sales partners."
      />
      <PageSection
        title="Published demonstrations"
        description="Only active, verified environments appear in partner resources."
      >
        <DemoEnvironmentAdmin
          environments={data.environments}
          durations={data.durations}
          isolationAcknowledged={data.isolationAcknowledged}
        />
      </PageSection>
    </>
  );
}
