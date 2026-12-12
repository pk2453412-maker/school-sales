import {
  BarChart3,
  Building2,
  CircleCheck,
  CircleX,
  MessageCircle,
  Presentation,
  Sparkles,
} from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Card } from "@/components/ui/card";
import { ModuleUnavailable } from "@/features/dashboard/components/module-unavailable";
import type {
  DashboardModule,
  PipelineStageKey,
  SalesPipelineData,
} from "@/features/dashboard/dashboard.types";

const stageStyles: Record<PipelineStageKey, string> = {
  new: "bg-primary",
  contacted: "bg-slate-500",
  interested: "bg-success",
  demo_scheduled: "bg-violet-500",
  negotiation: "bg-warning",
  closed_won: "bg-success",
  closed_lost: "bg-secondary",
};

const stageIcons = {
  new: Building2,
  contacted: MessageCircle,
  interested: Sparkles,
  demo_scheduled: Presentation,
  negotiation: BarChart3,
  closed_won: CircleCheck,
  closed_lost: CircleX,
} satisfies Record<PipelineStageKey, typeof Building2>;

export function SalesPipeline({
  module,
}: {
  module: DashboardModule<SalesPipelineData>;
}) {
  if (
    module.status === "not_implemented" ||
    module.status === "temporary_failure"
  ) {
    return (
      <ModuleUnavailable
        title={
          module.status === "temporary_failure"
            ? "Pipeline is temporarily unavailable"
            : "Your pipeline will appear here"
        }
        message={module.message}
        icon={BarChart3}
      />
    );
  }

  if (module.status === "empty") {
    return (
      <Card className="p-4 sm:p-5">
        <EmptyState
          title="No schools in your pipeline yet"
          description="School lead stages will appear here as you build your network."
        />
      </Card>
    );
  }

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      {module.data.stages.map((stage) => {
        const Icon = stageIcons[stage.key];
        const percentage =
          module.data.total > 0
            ? Math.round((stage.count / module.data.total) * 100)
            : 0;

        return (
          <div
            key={stage.key}
            className="grid grid-cols-[minmax(0,1fr)_2.5rem] items-center gap-x-3 gap-y-2"
          >
            <div className="flex min-w-0 items-center gap-2">
              <Icon
                aria-hidden="true"
                className="text-secondary size-4 shrink-0"
              />
              <span className="truncate text-sm">{stage.label}</span>
            </div>
            <span className="text-right text-sm font-medium tabular-nums">
              {stage.count.toLocaleString("en-IN")}
            </span>
            <div
              role="meter"
              aria-label={`${stage.label} share of school pipeline`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percentage}
              aria-valuetext={`${stage.count} of ${module.data.total} schools`}
              className="bg-muted col-span-2 h-2 overflow-hidden rounded-full"
            >
              <div
                className={`h-full rounded-full transition-[width] duration-200 motion-reduce:transition-none ${stageStyles[stage.key]}`}
                style={{ width: `${percentage}%` }}
              />
            </div>
          </div>
        );
      })}
    </Card>
  );
}
