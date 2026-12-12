import { Tabs } from "@/components/ui/tabs";

const EARNINGS_TABS = [
  { label: "Overview", href: "/partner/earnings", key: "overview" },
  {
    label: "Commissions",
    href: "/partner/earnings/commissions",
    key: "commissions",
  },
  { label: "Payouts", href: "/partner/earnings/payouts", key: "payouts" },
  {
    label: "Payment history",
    href: "/partner/earnings/history",
    key: "history",
  },
] as const;

export function EarningsNav({
  current,
}: {
  current: (typeof EARNINGS_TABS)[number]["key"];
}) {
  return (
    <Tabs
      items={EARNINGS_TABS.map((tab) => ({
        label: tab.label,
        href: tab.href,
        current: tab.key === current,
      }))}
    />
  );
}
