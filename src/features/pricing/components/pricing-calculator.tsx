"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Calculator, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { calculatePricingAction } from "@/features/pricing/actions/pricing";
import {
  formatIndianCurrency,
  getPricingTypeLabel,
} from "@/features/pricing/pricing.utils";

type Addon = {
  id: string;
  name: string;
  description: string | null;
  pricingType: "PER_STUDENT" | "FLAT_RATE" | "HYBRID";
  price: string;
  billingCycle: "MONTHLY" | "ANNUAL" | "ONE_TIME";
};

type Plan = {
  id: string;
  planCode: string;
  name: string;
  description: string;
  pricingType: "PER_STUDENT" | "FLAT_RATE" | "HYBRID";
  currency: string;
  billingCycleOptions: ("MONTHLY" | "ANNUAL")[];
  version: {
    id: string;
    version: number;
    pricePerStudent: string | null;
    flatSubscriptionPrice: string | null;
    minimumSubscriptionAmount: string | null;
    setupFee: string;
    monthlyDiscount: string;
    annualDiscount: string;
    features: {
      featureName: string;
      description: string | null;
      isIncluded: boolean;
      sortOrder: number;
    }[];
  };
  addons: Addon[];
};

type CalculationResult = {
  kind: string;
  message?: string;
  discountStatus?: string;
  plan?: { version: number };
  calculation?: {
    billingCycle: "MONTHLY" | "ANNUAL";
    studentCount: number | null;
    baseSubscription: string;
    addonCharges: string;
    subtotal: string;
    planDiscount: string;
    partnerDiscount: string;
    discountAmount: string;
    setupFee: string;
    taxableAmount: string;
    taxRate: string;
    taxAmount: string;
    totalAmount: string;
    lineItems: {
      itemName: string;
      description: string;
      quantity: string;
      unitPrice: string;
      amount: string;
      itemType: string;
    }[];
  };
};

export function PricingCalculator({
  plans,
  initialPlanId,
  initialStudentCount,
  allowDiscounts,
  maximumDiscount,
}: {
  plans: Plan[];
  initialPlanId?: string;
  initialStudentCount?: number | null;
  allowDiscounts: boolean;
  maximumDiscount: string;
}) {
  const [planId, setPlanId] = useState(initialPlanId ?? plans[0]?.id ?? "");
  const [studentCount, setStudentCount] = useState(
    initialStudentCount ? String(initialStudentCount) : "",
  );
  const [billingCycle, setBillingCycle] = useState<"MONTHLY" | "ANNUAL">(
    "MONTHLY",
  );
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [discountPercent, setDiscountPercent] = useState("0");
  const [result, setResult] = useState<CalculationResult | null>(null);
  const [pending, setPending] = useState(false);
  const requestId = useRef(0);

  const plan = plans.find((item) => item.id === planId);
  const applicableAddons = plan?.addons ?? [];
  const needsStudentCount =
    plan?.pricingType === "PER_STUDENT" || plan?.pricingType === "HYBRID";
  const cycleAvailable = plan?.billingCycleOptions.includes(billingCycle);

  const calculate = useCallback(async () => {
    if (!plan) return;
    const currentRequestId = ++requestId.current;
    setPending(true);
    try {
      const response = await calculatePricingAction({
        planId,
        studentCount: studentCount ? Number(studentCount) : undefined,
        billingCycle,
        addonIds: selectedAddonIds,
        partnerDiscountPercent: discountPercent || "0",
      });
      if (currentRequestId === requestId.current) {
        setResult(response as CalculationResult);
      }
    } catch {
      if (currentRequestId === requestId.current) {
        setResult({
          kind: "error",
          message: "We couldn't calculate this price. Try again.",
        });
      }
    } finally {
      if (currentRequestId === requestId.current) setPending(false);
    }
  }, [
    plan,
    planId,
    studentCount,
    billingCycle,
    selectedAddonIds,
    discountPercent,
  ]);

  useEffect(() => {
    if (!planId || (needsStudentCount && !studentCount) || !cycleAvailable) {
      requestId.current += 1;
      setPending(false);
      setResult(null);
      return;
    }
    requestId.current += 1;
    const timer = window.setTimeout(() => {
      void calculate();
    }, 350);
    return () => window.clearTimeout(timer);
    // Pricing is intentionally recalculated on the server after each settled input change.
  }, [
    planId,
    studentCount,
    billingCycle,
    selectedAddonIds,
    discountPercent,
    cycleAvailable,
    needsStudentCount,
    calculate,
  ]);

  function toggleAddon(addonId: string) {
    setSelectedAddonIds((current) =>
      current.includes(addonId)
        ? current.filter((id) => id !== addonId)
        : [...current, addonId],
    );
  }

  if (!plans.length) {
    return (
      <Card className="border-dashed p-5">
        <h2 className="font-semibold">Pricing is not available</h2>
        <p className="text-secondary mt-1 text-sm leading-6">
          No active pricing packages have been published by an administrator.
        </p>
      </Card>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(19rem,0.9fr)]">
      <Card className="space-y-5 p-4 sm:p-5">
        <div>
          <div className="flex items-center gap-2">
            <Calculator className="text-primary size-5" aria-hidden="true" />
            <h2 className="font-semibold">Pricing calculator</h2>
          </div>
          <p className="text-secondary mt-1 text-sm leading-6">
            The final amount is recalculated on the server using the currently
            effective pricing version.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pricing-plan">Package</Label>
          <select
            id="pricing-plan"
            value={planId}
            onChange={(event) => {
              setPlanId(event.target.value);
              setSelectedAddonIds([]);
            }}
            className="border-border bg-card text-foreground h-11 w-full rounded-lg border px-3 text-sm"
          >
            {plans.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
        {needsStudentCount && (
          <div className="space-y-1.5">
            <Label htmlFor="pricing-students">Number of students</Label>
            <Input
              id="pricing-students"
              type="number"
              min={1}
              max={500000}
              step={1}
              inputMode="numeric"
              value={studentCount}
              onChange={(event) => setStudentCount(event.target.value)}
              required
            />
          </div>
        )}
        {plan && (
          <div className="space-y-1.5">
            <Label htmlFor="pricing-cycle">Billing period</Label>
            <select
              id="pricing-cycle"
              value={billingCycle}
              onChange={(event) =>
                setBillingCycle(event.target.value as "MONTHLY" | "ANNUAL")
              }
              className="border-border bg-card text-foreground h-11 w-full rounded-lg border px-3 text-sm"
            >
              {plan.billingCycleOptions.map((cycle) => (
                <option key={cycle} value={cycle}>
                  {cycle === "ANNUAL" ? "Annual" : "Monthly"}
                </option>
              ))}
            </select>
          </div>
        )}
        {applicableAddons.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Optional add-ons</legend>
            {applicableAddons.map((addon) => (
              <label
                key={addon.id}
                className="border-border flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border p-3"
              >
                <input
                  type="checkbox"
                  checked={selectedAddonIds.includes(addon.id)}
                  onChange={() => toggleAddon(addon.id)}
                  className="accent-primary mt-1 size-4"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">
                    {addon.name}
                  </span>
                  <span className="text-secondary mt-1 block text-xs">
                    {addon.description || addon.billingCycle.toLowerCase()}
                  </span>
                </span>
                <span className="text-sm font-medium">
                  {formatIndianCurrency(addon.price)}
                </span>
              </label>
            ))}
          </fieldset>
        )}
        {allowDiscounts && (
          <div className="space-y-1.5">
            <Label htmlFor="partner-discount">
              Authorized discount request (%)
            </Label>
            <Input
              id="partner-discount"
              type="number"
              min="0"
              max={maximumDiscount}
              step="0.01"
              value={discountPercent}
              onChange={(event) => setDiscountPercent(event.target.value)}
            />
            <p className="text-secondary text-xs">
              Requests above the approval threshold require administrator
              review.
            </p>
          </div>
        )}
        {plan && (
          <div className="bg-muted rounded-xl p-3 text-sm">
            <p className="font-medium">
              {getPricingTypeLabel(plan.pricingType)}
            </p>
            <p className="text-secondary mt-1">
              Hybrid pricing combines a fixed subscription and per-student
              charge. Setup fees are one time.
            </p>
          </div>
        )}
        <Button
          type="button"
          variant="outline"
          onClick={() => void calculate()}
          disabled={pending || !planId}
        >
          {pending ? "Calculating…" : "Recalculate price"}
        </Button>
      </Card>

      <Card className="space-y-4 p-4 sm:p-5">
        <div>
          <h2 className="font-semibold">Price estimate</h2>
          <p className="text-secondary mt-1 text-sm">
            This estimate is not a quotation until saved and issued.
          </p>
        </div>
        {result?.kind === "success" && result.calculation && result.plan ? (
          <>
            <div className="space-y-3">
              {[
                ["Subscription", result.calculation.baseSubscription],
                ["Add-ons", result.calculation.addonCharges],
                ["Subtotal", result.calculation.subtotal],
                ["Discount", `-${result.calculation.discountAmount}`],
                ["Setup fee", result.calculation.setupFee],
                [
                  `Tax (${result.calculation.taxRate}%)`,
                  result.calculation.taxAmount,
                ],
              ].map(([label, amount]) => (
                <div
                  key={label}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  <span className="text-secondary">{label}</span>
                  <span className="font-medium tabular-nums">
                    {label === "Discount" ? "−" : ""}
                    {formatIndianCurrency(
                      label === "Discount"
                        ? String(amount).slice(1)
                        : String(amount),
                    )}
                  </span>
                </div>
              ))}
            </div>
            <div className="border-border border-t pt-4">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-secondary text-sm">Estimated total</p>
                  <p className="text-secondary mt-1 text-xs">
                    {result.calculation.billingCycle.toLowerCase()} billing
                    {result.calculation.studentCount
                      ? ` · ${result.calculation.studentCount.toLocaleString("en-IN")} students`
                      : ""}
                  </p>
                </div>
                <p className="text-primary text-2xl font-semibold tabular-nums">
                  {formatIndianCurrency(result.calculation.totalAmount)}
                </p>
              </div>
            </div>
            {result.discountStatus === "PENDING" && (
              <p className="bg-warning/10 text-warning rounded-lg p-3 text-sm">
                Discount approval is required before this price can be issued.
              </p>
            )}
            <p className="text-secondary text-xs leading-5">
              Effective package version: {result.plan.version}. Quotation totals
              are recalculated and saved on the server.
            </p>
          </>
        ) : result ? (
          <div className="bg-warning/10 text-warning rounded-lg p-3 text-sm">
            {result.message ??
              (result.kind === "student_count_required"
                ? "Enter the number of students to calculate this package."
                : result.kind === "annual_addon_requires_annual_plan"
                  ? "An annual add-on requires annual package billing."
                  : result.kind === "discount_exceeds_limit"
                    ? "The discount exceeds the administrator-authorized limit."
                    : result.kind === "discount_not_allowed"
                      ? "Partner discounts are not currently authorized."
                      : "This package or selection is no longer available.")}
          </div>
        ) : (
          <div className="text-secondary flex min-h-48 items-center justify-center rounded-xl border border-dashed p-5 text-center text-sm">
            Change the package options to see a server-calculated estimate.
          </div>
        )}
        <ul className="space-y-2">
          {plan?.version.features
            .filter((feature) => feature.isIncluded)
            .map((feature) => (
              <li
                key={`${feature.sortOrder}-${feature.featureName}`}
                className="flex gap-2 text-sm"
              >
                <CheckCircle2
                  className="text-success mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{feature.featureName}</span>
              </li>
            ))}
        </ul>
      </Card>
    </div>
  );
}
