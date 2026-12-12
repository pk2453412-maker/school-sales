import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";

export function StatCard({
  label,
  value,
  icon: Icon,
  note,
}: {
  label: string;
  value: string;
  icon?: LucideIcon;
  note?: string;
}) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-secondary text-sm font-medium">{label}</p>
        {Icon && (
          <Icon aria-hidden="true" className="text-secondary size-4 shrink-0" />
        )}
      </div>
      <p className="mt-4 text-base font-semibold">{value}</p>
      {note && <p className="text-secondary mt-1 text-xs">{note}</p>}
    </Card>
  );
}
