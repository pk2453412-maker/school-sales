import type { ReactNode } from "react";
import { Inbox } from "lucide-react";

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="border-border flex flex-col items-center rounded-xl border border-dashed px-6 py-12 text-center">
      <span className="text-secondary mb-3 [&_svg]:size-8" aria-hidden="true">
        {icon ?? <Inbox />}
      </span>
      <h2 className="font-medium">{title}</h2>
      <p className="text-secondary mt-1 max-w-sm text-sm">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
