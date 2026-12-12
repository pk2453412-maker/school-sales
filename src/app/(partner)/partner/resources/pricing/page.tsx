import { PageHeader } from "@/components/shared/page-header";
import { PageSection } from "@/components/shared/page-section";
import { Card } from "@/components/ui/card";
import { PricingCalculator } from "@/features/pricing/components/pricing-calculator";
import {
  getPricingPackagesForPartner,
  getQuotationSettings,
} from "@/features/pricing/pricing.service";
import {
  formatIndianCurrency,
  getPricingTypeLabel,
} from "@/features/pricing/pricing.utils";

export default async function PartnerPricingPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const params = await searchParams;
  const [packages, settings] = await Promise.all([
    getPricingPackagesForPartner(),
    getQuotationSettings(),
  ]);
  const plans = packages.map((plan) => {
    const version = plan.versions[0];
    return {
      id: plan.id,
      planCode: plan.planCode,
      name: plan.name,
      description: plan.description,
      pricingType: plan.pricingType,
      currency: plan.currency,
      billingCycleOptions: plan.billingCycleOptions,
      version: {
        id: version.id,
        version: version.version,
        pricePerStudent: version.pricePerStudent?.toFixed(2) ?? null,
        flatSubscriptionPrice:
          version.flatSubscriptionPrice?.toFixed(2) ?? null,
        minimumSubscriptionAmount:
          version.minimumSubscriptionAmount?.toFixed(2) ?? null,
        setupFee: version.setupFee.toFixed(2),
        monthlyDiscount: version.monthlyDiscount.toFixed(2),
        annualDiscount: version.annualDiscount.toFixed(2),
        features: version.features,
      },
      addons: plan.addons.map((addon) => ({
        ...addon,
        price: addon.price.toFixed(2),
      })),
    };
  });

  return (
    <>
      <PageHeader
        title="Pricing"
        description="Review administrator-approved packages and calculate an estimate for a school."
      />
      <div className="space-y-8">
        <PageSection
          title="Available packages"
          description="Pricing is effective-dated. The server uses the currently active version for every estimate."
        >
          {packages.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {packages.map((plan) => {
                const version = plan.versions[0];
                return (
                  <Card key={plan.id} className="space-y-4 p-4 sm:p-5">
                    <div>
                      <p className="text-secondary text-xs font-medium">
                        {plan.planCode}
                      </p>
                      <h2 className="mt-1 text-lg font-semibold">
                        {plan.name}
                      </h2>
                      <p className="text-secondary mt-1 text-sm leading-6">
                        {plan.description}
                      </p>
                    </div>
                    <div className="bg-muted grid gap-2 rounded-lg p-3 text-sm sm:grid-cols-2">
                      <p>{getPricingTypeLabel(plan.pricingType)}</p>
                      <p>
                        {plan.billingCycleOptions
                          .map((cycle) => cycle.toLowerCase())
                          .join(" and ")}{" "}
                        billing
                      </p>
                      {version.pricePerStudent && (
                        <p>
                          Per student:{" "}
                          {formatIndianCurrency(version.pricePerStudent)}
                        </p>
                      )}
                      {version.flatSubscriptionPrice && (
                        <p>
                          Fixed subscription:{" "}
                          {formatIndianCurrency(version.flatSubscriptionPrice)}
                        </p>
                      )}
                      {version.minimumSubscriptionAmount && (
                        <p>
                          Minimum subscription:{" "}
                          {formatIndianCurrency(
                            version.minimumSubscriptionAmount,
                          )}
                        </p>
                      )}
                      {version.setupFee.greaterThan(0) && (
                        <p>
                          One-time setup:{" "}
                          {formatIndianCurrency(version.setupFee)}
                        </p>
                      )}
                      {version.annualDiscount.greaterThan(0) && (
                        <p>
                          Annual package discount:{" "}
                          {version.annualDiscount.toFixed(2)}%
                        </p>
                      )}
                    </div>
                    {version.features.length > 0 && (
                      <ul className="space-y-2">
                        {version.features
                          .filter((feature) => feature.isIncluded)
                          .map((feature) => (
                            <li
                              key={`${feature.sortOrder}-${feature.featureName}`}
                              className="text-secondary text-sm"
                            >
                              • {feature.featureName}
                            </li>
                          ))}
                      </ul>
                    )}
                    {plan.addons.length > 0 && (
                      <details className="border-border border-t pt-3">
                        <summary className="min-h-8 cursor-pointer text-sm font-medium">
                          Optional add-ons ({plan.addons.length})
                        </summary>
                        <ul className="mt-2 space-y-2">
                          {plan.addons.map((addon) => (
                            <li
                              key={addon.id}
                              className="flex justify-between gap-3 text-sm"
                            >
                              <span>
                                {addon.name} ·{" "}
                                {addon.billingCycle.toLowerCase()}
                              </span>
                              <span>{formatIndianCurrency(addon.price)}</span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </Card>
                );
              })}
            </div>
          ) : (
            <Card className="border-dashed p-5">
              <p className="font-medium">No packages have been published</p>
              <p className="text-secondary mt-1 text-sm leading-6">
                Ask an administrator to configure approved pricing. This portal
                does not use sample or hardcoded commercial prices.
              </p>
            </Card>
          )}
        </PageSection>

        <PageSection
          title="Calculate a price"
          description="This is an estimate, not an issued quotation."
        >
          <PricingCalculator
            plans={plans}
            initialPlanId={params.plan}
            allowDiscounts={settings.partnerDiscountsAllowed}
            maximumDiscount={settings.maxPartnerDiscountPercent}
          />
        </PageSection>
      </div>
    </>
  );
}
