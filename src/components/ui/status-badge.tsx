import type { AccountStatus } from "@prisma/client";
import { cn } from "@/lib/utils";

const statusClassNames: Record<AccountStatus, string> = {
  ACTIVE: "bg-success/10 text-success",
  PENDING: "bg-warning/10 text-warning",
  SUSPENDED: "bg-danger/10 text-danger",
  INACTIVE: "bg-muted text-secondary",
};

export function StatusBadge({ status }: { status: AccountStatus }) {
  return (
    <span
      className={cn(
        "inline-flex min-h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium",
        statusClassNames[status],
      )}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </span>
  );
}
