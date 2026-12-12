import { PageHeader } from "@/components/shared/page-header";
import { PageSection } from "@/components/shared/page-section";
import { AdminPricingSettings } from "@/features/pricing/components/admin-pricing-settings";
import { getAdminPricingSettings } from "@/features/pricing/pricing.service";

export default async function AdminPricingSettingsPage() {
  const data = await getAdminPricingSettings();
  const plans = data.plans.map((plan) => ({
    ...plan,
    versions: plan.versions.map((version) => ({
      ...version,
      pricePerStudent: version.pricePerStudent?.toFixed(2) ?? null,
      flatSubscriptionPrice: version.flatSubscriptionPrice?.toFixed(2) ?? null,
      minimumSubscriptionAmount:
        version.minimumSubscriptionAmount?.toFixed(2) ?? null,
      setupFee: version.setupFee.toFixed(2),
      monthlyDiscount: version.monthlyDiscount.toFixed(2),
      annualDiscount: version.annualDiscount.toFixed(2),
    })),
  }));
  const addons = data.addons.map((addon) => ({
    ...addon,
    price: addon.price.toFixed(2),
  }));
  return (
    <>
      <PageHeader
        title="Pricing packages"
        description="Configure effective-dated subscription packages and optional add-ons."
      />
      <PageSection
        title="Pricing configuration"
        description="Commercial amounts are stored and calculated using exact decimal values."
      >
        <AdminPricingSettings plans={plans} addons={addons} />
      </PageSection>
    </>
  );
}
