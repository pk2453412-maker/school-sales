import Link from "next/link";
import {
  BookOpen,
  CircleDollarSign,
  CalendarPlus,
  IndianRupee,
  MonitorPlay,
  Plus,
  FileText,
  Users,
} from "lucide-react";
import { Card } from "@/components/ui/card";

const actions = [
  {
    label: "Add school",
    description: "Create a school lead",
    icon: Plus,
    href: "/partner/leads/new",
  },
  {
    label: "Live ERP demo",
    description: "Explore approved demo environments",
    icon: MonitorPlay,
    href: "/partner/resources/demo",
  },
  {
    label: "Pricing calculator",
    description: "View current approved packages",
    icon: IndianRupee,
    href: "/partner/resources/pricing",
  },
  {
    label: "Schedule demo",
    description: "Choose an authorized school",
    icon: CalendarPlus,
    href: "/partner/leads/demos?new=1",
  },
  {
    label: "Create quotation",
    description: "Choose an authorized school",
    icon: FileText,
    href: "/partner/leads/quotations/new",
  },
  {
    label: "My leads",
    description: "Open lead workspace",
    icon: Users,
    href: "/partner/leads",
  },
  {
    label: "Sales resources",
    description: "Browse available materials",
    icon: BookOpen,
    href: "/partner/resources",
  },
  {
    label: "My earnings",
    description: "Commission and payments",
    icon: CircleDollarSign,
    href: "/partner/earnings",
  },
] as const;

function ActionContent({ action }: { action: (typeof actions)[number] }) {
  const Icon = action.icon;

  return (
    <Card className="flex min-h-20 items-center gap-3 p-3 transition-colors sm:p-4">
      <span className="bg-muted text-foreground flex size-10 shrink-0 items-center justify-center rounded-lg">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{action.label}</span>
        <span className="text-secondary mt-0.5 block text-xs leading-5">
          {"description" in action ? action.description : ""}
        </span>
      </span>
    </Card>
  );
}

export function QuickActions() {
  return (
    <nav
      aria-label="Dashboard quick actions"
      className="grid grid-cols-2 gap-2.5"
    >
      {actions.map((action) => (
        <Link
          key={action.label}
          href={action.href}
          className="focus-visible:ring-primary block rounded-xl focus-visible:ring-2 focus-visible:outline-none"
        >
          <ActionContent action={action} />
        </Link>
      ))}
    </nav>
  );
}
