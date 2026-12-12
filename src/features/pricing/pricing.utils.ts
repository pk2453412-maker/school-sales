import { Prisma } from "@prisma/client";

export function toDecimal(value: string | Prisma.Decimal | null | undefined) {
  if (value === null || value === undefined) return null;
  return value instanceof Prisma.Decimal ? value : new Prisma.Decimal(value);
}

export function formatIndianCurrency(
  amount: string | Prisma.Decimal,
  currency = "INR",
) {
  const decimal = toDecimal(amount);
  if (!decimal) return `${currency} 0.00`;
  const fixed = decimal.toFixed(2);
  const negative = fixed.startsWith("-");
  const [whole, fraction] = (negative ? fixed.slice(1) : fixed).split(".");
  const lastThree = whole.slice(-3);
  const leading = whole.slice(0, -3);
  const groupedLeading = leading.replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  const grouped = groupedLeading ? `${groupedLeading},${lastThree}` : lastThree;
  const symbol = currency === "INR" ? "\u20b9" : currency;
  return `${negative ? "-" : ""}${symbol}${grouped}.${fraction}`;
}

export function getPricingTypeLabel(
  pricingType: "PER_STUDENT" | "FLAT_RATE" | "HYBRID",
) {
  if (pricingType === "PER_STUDENT") return "Per student";
  if (pricingType === "FLAT_RATE") return "Flat rate";
  return "Hybrid (fixed + per student)";
}
