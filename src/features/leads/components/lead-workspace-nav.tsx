import { Tabs } from "@/components/ui/tabs";

const LEAD_SECTIONS = [
  { label: "Leads", href: "/partner/leads", key: "leads" },
  { label: "Follow-ups", href: "/partner/leads/follow-ups", key: "follow-ups" },
  { label: "Pipeline", href: "/partner/leads/pipeline", key: "pipeline" },
  { label: "Demos", href: "/partner/leads/demos", key: "demos" },
  {
    label: "Quotations",
    href: "/partner/leads/quotations/new",
    key: "quotations",
  },
  { label: "My Clients", href: "/partner/leads/clients", key: "clients" },
  {
    label: "Call history",
    href: "/partner/leads/call-history",
    key: "call-history",
  },
] as const;

export function LeadWorkspaceNav({
  current,
}: {
  current: (typeof LEAD_SECTIONS)[number]["key"];
}) {
  return (
    <Tabs
      items={LEAD_SECTIONS.map((section) => ({
        label: section.label,
        href: section.href,
        current: section.key === current,
      }))}
    />
  );
}
