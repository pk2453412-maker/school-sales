import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { DashboardModule } from "@/features/dashboard/dashboard.types";

export function DashboardStatCard({
  label,
  module,
  icon: Icon,
  href,
}: {
  label: string;
  module: DashboardModule<number>;
  icon: LucideIcon;
  href?: string;
}) {
  const isPending =
    module.status === "not_implemented" ||
    module.status === "temporary_failure";
  const card = (
    <Card
      className={`h-full min-h-32 p-4 transition-colors sm:p-5 ${href ? "hover:bg-muted/50" : ""}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-secondary text-sm font-medium">{label}</span>
        <span className="bg-muted text-secondary flex size-9 shrink-0 items-center justify-center rounded-lg">
          <Icon aria-hidden="true" className="size-4" />
        </span>
      </div>
      <p className="mt-3 text-2xl leading-none font-semibold tabular-nums">
        {isPending ? "—" : module.data.toLocaleString("en-IN")}
      </p>
      {isPending && (
        <p className="text-secondary mt-2 text-xs">
          {module.status === "temporary_failure"
            ? "Currently unavailable"
            : "Available in a future phase"}
        </p>
      )}
    </Card>
  );

  return href ? (
    <Link
      href={href}
      aria-label={`View ${label.toLowerCase()}`}
      className="focus-visible:ring-primary block rounded-xl focus-visible:ring-2 focus-visible:outline-none"
    >
      {card}
    </Link>
  ) : (
    card
  );
}
