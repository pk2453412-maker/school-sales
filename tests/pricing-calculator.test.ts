import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";
import { calculatePricing } from "../src/features/pricing/pricing.calculator";

const decimal = (value: string) => new Prisma.Decimal(value);

function baseInput(
  overrides: Partial<Parameters<typeof calculatePricing>[0]> = {},
): Parameters<typeof calculatePricing>[0] {
  return {
    pricingType: "HYBRID",
    pricePerStudent: decimal("10"),
    flatSubscriptionPrice: decimal("100"),
    minimumSubscriptionAmount: null,
    setupFee: decimal("50"),
    monthlyDiscount: decimal("0"),
    annualDiscount: decimal("10"),
    billingCycle: "ANNUAL",
    studentCount: 5,
    addons: [],
    partnerDiscountPercent: decimal("5"),
    taxRate: decimal("18"),
    ...overrides,
  };
}

test("hybrid annual pricing calculates discounts, setup, and tax exactly", () => {
  const result = calculatePricing(
    baseInput({
      addons: [
        {
          id: "addon-1",
          name: "Annual support",
          description: null,
          pricingType: "PER_STUDENT",
          price: decimal("2"),
          billingCycle: "ANNUAL",
        },
      ],
    }),
  );

  assert.equal(result.baseSubscription.toFixed(2), "1800.00");
  assert.equal(result.addonCharges.toFixed(2), "120.00");
  assert.equal(result.subtotal.toFixed(2), "1920.00");
  assert.equal(result.planDiscount.toFixed(2), "180.00");
  assert.equal(result.partnerDiscount.toFixed(2), "87.00");
  assert.equal(result.taxableAmount.toFixed(2), "1703.00");
  assert.equal(result.taxAmount.toFixed(2), "306.54");
  assert.equal(result.totalAmount.toFixed(2), "2009.54");
});

test("minimum subscription and half-up currency rounding are applied", () => {
  const result = calculatePricing(
    baseInput({
      pricingType: "PER_STUDENT",
      pricePerStudent: decimal("0.105"),
      flatSubscriptionPrice: null,
      minimumSubscriptionAmount: decimal("1.00"),
      setupFee: decimal("0"),
      annualDiscount: decimal("0"),
      partnerDiscountPercent: decimal("0"),
      taxRate: decimal("0"),
      studentCount: 3,
      billingCycle: "MONTHLY",
    }),
  );

  assert.equal(result.baseSubscription.toFixed(2), "1.00");
  assert.equal(result.totalAmount.toFixed(2), "1.00");
});

test("student-based packages require a positive student count", () => {
  assert.throws(
    () =>
      calculatePricing(
        baseInput({
          pricingType: "PER_STUDENT",
          studentCount: null,
        }),
      ),
    { message: "STUDENT_COUNT_REQUIRED" },
  );
});
