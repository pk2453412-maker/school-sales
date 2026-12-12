import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";

export function ModuleUnavailable({
  title,
  message,
  icon: Icon,
}: {
  title: string;
  message: string;
  icon: LucideIcon;
}) {
  return (
    <Card role="status" className="flex min-h-32 items-start gap-3 p-4 sm:p-5">
      <span className="bg-muted text-secondary flex size-10 shrink-0 items-center justify-center rounded-lg">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <div className="min-w-0 pt-0.5">
        <p className="font-medium">{title}</p>
        <p className="text-secondary mt-1 text-sm leading-5">{message}</p>
      </div>
    </Card>
  );
}
