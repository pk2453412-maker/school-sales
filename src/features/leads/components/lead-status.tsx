import type { LeadPriority, LeadSource, LeadStatus } from "@prisma/client";
import { AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  LEAD_PRIORITY_LABELS,
  LEAD_SOURCE_LABELS,
  LEAD_STATUS_LABELS,
} from "@/features/leads/lead.constants";

const statusClassNames: Record<LeadStatus, string> = {
  NEW: "bg-primary/10 text-primary",
  CONTACTED:
    "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  INTERESTED: "bg-success/10 text-success",
  DEMO_SCHEDULED:
    "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
  NEGOTIATION: "bg-warning/10 text-warning",
  CLOSED_WON: "bg-success text-white",
  CLOSED_LOST: "bg-muted text-secondary",
};

export function LeadStatusBadge({ status }: { status: LeadStatus }) {
  return (
    <Badge className={statusClassNames[status]}>
      {LEAD_STATUS_LABELS[status]}
    </Badge>
  );
}

export function LeadSourceBadge({ source }: { source: LeadSource }) {
  return (
    <Badge className="border-border text-secondary border bg-transparent font-normal">
      {LEAD_SOURCE_LABELS[source]}
    </Badge>
  );
}

export function LeadPriorityLabel({ priority }: { priority: LeadPriority }) {
  return (
    <span className="text-secondary inline-flex items-center gap-1 text-xs">
      {priority === "HIGH" && (
        <AlertTriangle className="text-warning size-3.5" aria-hidden="true" />
      )}
      {LEAD_PRIORITY_LABELS[priority]} priority
    </span>
  );
}
