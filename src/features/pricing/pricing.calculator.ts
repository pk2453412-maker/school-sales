import { Prisma } from "@prisma/client";

const ZERO = new Prisma.Decimal(0);
const HUNDRED = new Prisma.Decimal(100);

export type PricingCalculationInput = {
  pricingType: "PER_STUDENT" | "FLAT_RATE" | "HYBRID";
  pricePerStudent: Prisma.Decimal | null;
  flatSubscriptionPrice: Prisma.Decimal | null;
  minimumSubscriptionAmount: Prisma.Decimal | null;
  setupFee: Prisma.Decimal;
  monthlyDiscount: Prisma.Decimal;
  annualDiscount: Prisma.Decimal;
  billingCycle: "MONTHLY" | "ANNUAL";
  studentCount: number | null;
  addons: {
    id: string;
    name: string;
    description: string | null;
    pricingType: "PER_STUDENT" | "FLAT_RATE" | "HYBRID";
    price: Prisma.Decimal;
    billingCycle: "MONTHLY" | "ANNUAL" | "ONE_TIME";
  }[];
  partnerDiscountPercent: Prisma.Decimal;
  taxRate: Prisma.Decimal;
};

export class PricingCalculationError extends Error {
  constructor(
    public readonly code:
      | "STUDENT_COUNT_REQUIRED"
      | "BILLING_CYCLE_UNAVAILABLE"
      | "ANNUAL_ADDON_REQUIRES_ANNUAL_PLAN",
  ) {
    super(code);
    this.name = "PricingCalculationError";
  }
}

export type PricingCalculation = {
  billingCycle: "MONTHLY" | "ANNUAL";
  studentCount: number | null;
  baseSubscription: Prisma.Decimal;
  addonCharges: Prisma.Decimal;
  subtotal: Prisma.Decimal;
  planDiscount: Prisma.Decimal;
  partnerDiscount: Prisma.Decimal;
  discountAmount: Prisma.Decimal;
  setupFee: Prisma.Decimal;
  taxableAmount: Prisma.Decimal;
  taxRate: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  totalAmount: Prisma.Decimal;
  lineItems: {
    itemName: string;
    description: string;
    quantity: Prisma.Decimal;
    unitPrice: Prisma.Decimal;
    amount: Prisma.Decimal;
    itemType: "SUBSCRIPTION" | "SETUP_FEE" | "ADDON" | "DISCOUNT" | "TAX";
  }[];
};

function roundMoney(value: Prisma.Decimal) {
  return value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

function multiplyByCycle(
  amount: Prisma.Decimal,
  billingCycle: "MONTHLY" | "ANNUAL",
) {
  return billingCycle === "ANNUAL" ? amount.mul(12) : amount;
}

export function calculatePricing(
  input: PricingCalculationInput,
): PricingCalculation {
  if (
    (input.pricingType === "PER_STUDENT" || input.pricingType === "HYBRID") &&
    (input.studentCount === null || input.studentCount < 1)
  ) {
    throw new PricingCalculationError("STUDENT_COUNT_REQUIRED");
  }
  const studentCount = input.studentCount;
  const students = studentCount ? new Prisma.Decimal(studentCount) : ZERO;
  const perStudentBase = input.pricePerStudent?.mul(students) ?? ZERO;
  const fixedBase = input.flatSubscriptionPrice ?? ZERO;
  const baseMonthly =
    input.pricingType === "PER_STUDENT"
      ? perStudentBase
      : input.pricingType === "FLAT_RATE"
        ? fixedBase
        : perStudentBase.add(fixedBase);
  let baseSubscription = roundMoney(
    multiplyByCycle(baseMonthly, input.billingCycle),
  );
  if (
    input.minimumSubscriptionAmount &&
    baseSubscription.lessThan(input.minimumSubscriptionAmount)
  ) {
    baseSubscription = roundMoney(input.minimumSubscriptionAmount);
  }

  const cycleDiscount =
    input.billingCycle === "ANNUAL"
      ? input.annualDiscount
      : input.monthlyDiscount;
  const planDiscount = roundMoney(
    baseSubscription.mul(cycleDiscount).div(HUNDRED),
  );

  const addonLines = input.addons.map((addon) => {
    if (addon.billingCycle === "ANNUAL" && input.billingCycle !== "ANNUAL") {
      throw new PricingCalculationError("ANNUAL_ADDON_REQUIRES_ANNUAL_PLAN");
    }
    if (
      addon.pricingType === "PER_STUDENT" &&
      (studentCount === null || studentCount < 1)
    ) {
      throw new PricingCalculationError("STUDENT_COUNT_REQUIRED");
    }
    const monthlyAddon =
      addon.pricingType === "PER_STUDENT"
        ? addon.price.mul(students)
        : addon.price;
    const amount =
      addon.billingCycle === "ONE_TIME"
        ? roundMoney(monthlyAddon)
        : roundMoney(multiplyByCycle(monthlyAddon, input.billingCycle));
    const quantity =
      addon.pricingType === "PER_STUDENT" ? students : new Prisma.Decimal(1);
    const unitPrice =
      addon.pricingType === "PER_STUDENT"
        ? roundMoney(amount.div(quantity))
        : amount;
    return {
      itemName: addon.name,
      description:
        addon.description ??
        (addon.billingCycle === "ONE_TIME"
          ? "One-time add-on"
          : `${input.billingCycle.toLowerCase()} add-on`),
      quantity,
      unitPrice,
      amount,
      itemType: "ADDON" as const,
    };
  });
  const addonCharges = roundMoney(
    addonLines.reduce((sum, item) => sum.add(item.amount), ZERO),
  );
  const subtotal = roundMoney(baseSubscription.add(addonCharges));
  const discountedSubtotal = roundMoney(subtotal.sub(planDiscount));
  const partnerDiscount = roundMoney(
    discountedSubtotal.mul(input.partnerDiscountPercent).div(HUNDRED),
  );
  const discountAmount = roundMoney(planDiscount.add(partnerDiscount));
  const setupFee = roundMoney(input.setupFee);
  const taxableAmount = roundMoney(subtotal.sub(discountAmount).add(setupFee));
  const taxAmount = roundMoney(taxableAmount.mul(input.taxRate).div(HUNDRED));
  const totalAmount = roundMoney(taxableAmount.add(taxAmount));

  const baseQuantity =
    input.pricingType === "FLAT_RATE" ? new Prisma.Decimal(1) : students;
  const baseUnitPrice = baseQuantity.greaterThan(0)
    ? roundMoney(baseSubscription.div(baseQuantity))
    : baseSubscription;
  const lineItems: PricingCalculation["lineItems"] = [
    {
      itemName: "School ERP subscription",
      description:
        input.pricingType === "HYBRID"
          ? `Hybrid pricing: fixed subscription plus per-student charge; ${input.billingCycle.toLowerCase()} billing`
          : `${input.billingCycle.toLowerCase()} billing`,
      quantity: baseQuantity,
      unitPrice: baseUnitPrice,
      amount: baseSubscription,
      itemType: "SUBSCRIPTION",
    },
    ...addonLines,
  ];
  if (setupFee.greaterThan(0)) {
    lineItems.push({
      itemName: "Setup fee",
      description: "One-time setup",
      quantity: new Prisma.Decimal(1),
      unitPrice: setupFee,
      amount: setupFee,
      itemType: "SETUP_FEE",
    });
  }
  if (planDiscount.greaterThan(0)) {
    lineItems.push({
      itemName:
        input.billingCycle === "ANNUAL"
          ? "Annual billing discount"
          : "Monthly package discount",
      description: "Configured package discount",
      quantity: new Prisma.Decimal(1),
      unitPrice: planDiscount,
      amount: planDiscount,
      itemType: "DISCOUNT",
    });
  }
  if (partnerDiscount.greaterThan(0)) {
    lineItems.push({
      itemName: "Partner discount",
      description: `${input.partnerDiscountPercent.toFixed(2)}% approved discount`,
      quantity: new Prisma.Decimal(1),
      unitPrice: partnerDiscount,
      amount: partnerDiscount,
      itemType: "DISCOUNT",
    });
  }
  if (taxAmount.greaterThan(0)) {
    lineItems.push({
      itemName: "Applicable tax",
      description: `Tax at ${input.taxRate.toFixed(2)}%`,
      quantity: new Prisma.Decimal(1),
      unitPrice: taxAmount,
      amount: taxAmount,
      itemType: "TAX",
    });
  }

  return {
    billingCycle: input.billingCycle,
    studentCount,
    baseSubscription,
    addonCharges,
    subtotal,
    planDiscount,
    partnerDiscount,
    discountAmount,
    setupFee,
    taxableAmount,
    taxRate: input.taxRate,
    taxAmount,
    totalAmount,
    lineItems,
  };
}
