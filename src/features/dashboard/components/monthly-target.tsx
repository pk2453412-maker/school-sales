import { Target } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ModuleUnavailable } from "@/features/dashboard/components/module-unavailable";
import type {
  DashboardModule,
  MonthlyTargetData,
} from "@/features/dashboard/dashboard.types";

export function MonthlyTarget({
  module,
}: {
  module: DashboardModule<MonthlyTargetData>;
}) {
  if (
    module.status === "not_implemented" ||
    module.status === "temporary_failure"
  ) {
    return (
      <ModuleUnavailable
        title="Monthly target"
        message={module.message}
        icon={Target}
      />
    );
  }

  if (module.status === "empty") return null;

  const progress = Math.max(0, Math.min(100, module.data.progressPercent));

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="bg-muted text-secondary flex size-10 shrink-0 items-center justify-center rounded-lg">
          <Target aria-hidden="true" className="size-5" />
        </span>
        <div>
          <h3 className="font-semibold">Monthly target</h3>
          <p className="text-secondary mt-1 text-sm">
            {module.data.converted} of {module.data.target} schools converted
          </p>
        </div>
      </div>
      <div
        role="progressbar"
        aria-label="Monthly school conversion target"
        aria-valuemin={0}
        aria-valuemax={module.data.target}
        aria-valuenow={module.data.converted}
        aria-valuetext={`${progress}% completed`}
        className="bg-muted h-2 overflow-hidden rounded-full"
      >
        <div
          className="bg-primary h-full rounded-full transition-[width] duration-200 motion-reduce:transition-none"
          style={{ width: `${progress}%` }}
        />
      </div>
      <div className="text-secondary flex justify-between text-sm">
        <span>{progress}% completed</span>
        <span>{module.data.remainingDays} days left</span>
      </div>
    </Card>
  );
}
