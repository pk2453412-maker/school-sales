import { PageHeader } from "@/components/shared/page-header";
import { PageSection } from "@/components/shared/page-section";
import { QuotationSettingsForm } from "@/features/pricing/components/quotation-settings-form";
import { getQuotationSettings } from "@/features/pricing/pricing.service";
import { requireAdmin } from "@/lib/permissions";

export default async function AdminQuotationSettingsPage() {
  await requireAdmin();
  const settings = await getQuotationSettings();
  return (
    <>
      <PageHeader
        title="Quotation settings"
        description="Set verified company information, terms, taxes, and partner discount limits."
      />
      <PageSection
        title="Quotation configuration"
        description="Business details are intentionally blank until an administrator enters verified information."
      >
        <QuotationSettingsForm settings={settings} />
      </PageSection>
    </>
  );
}
