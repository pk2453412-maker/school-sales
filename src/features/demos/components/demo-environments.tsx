"use client";

import { useState } from "react";
import { Clipboard, ExternalLink, GraduationCap } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DEMO_ENVIRONMENT_LABELS,
  type DEMO_ENVIRONMENT_LABELS as DemoEnvironmentLabels,
} from "@/features/demos/demo.types";

type DemoEnvironmentRecord = {
  id: string;
  name: string;
  description: string;
  demoUrl: string;
  demoType: keyof typeof DemoEnvironmentLabels;
  instructions: string | null;
};

export function DemoEnvironments({
  environments,
}: {
  environments: DemoEnvironmentRecord[];
}) {
  if (environments.length === 0) {
    return (
      <Card className="space-y-2 border-dashed p-5">
        <h2 className="font-semibold">No live demonstration is available</h2>
        <p className="text-secondary text-sm leading-6">
          An administrator has not configured an approved demonstration
          environment yet. No live demo link is available at this time.
        </p>
      </Card>
    );
  }
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {environments.map((environment) => (
        <DemoEnvironmentCard key={environment.id} environment={environment} />
      ))}
    </div>
  );
}

function DemoEnvironmentCard({
  environment,
}: {
  environment: DemoEnvironmentRecord;
}) {
  const [copying, setCopying] = useState(false);

  async function copyLink() {
    if (copying) return;
    setCopying(true);
    try {
      await navigator.clipboard.writeText(environment.demoUrl);
      toast.success("Demo link copied.");
    } catch {
      toast.error(
        "Clipboard access is unavailable. Open the demo link instead.",
      );
    } finally {
      setCopying(false);
    }
  }

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
          <GraduationCap className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <Badge>{DEMO_ENVIRONMENT_LABELS[environment.demoType]}</Badge>
          <h2 className="mt-2 font-semibold">{environment.name}</h2>
          <p className="text-secondary mt-1 text-sm leading-6">
            {environment.description}
          </p>
        </div>
      </div>
      {environment.instructions && (
        <div className="bg-muted rounded-lg p-3">
          <p className="text-sm font-medium">Before you begin</p>
          <p className="text-secondary mt-1 text-sm leading-5 whitespace-pre-wrap">
            {environment.instructions}
          </p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <a
          href={environment.demoUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-primary hover:bg-primary/90 focus-visible:ring-primary inline-flex min-h-11 items-center gap-2 rounded-lg px-4 font-medium text-white focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          Open live demo
          <ExternalLink className="size-4" aria-hidden="true" />
        </a>
        <Button
          type="button"
          variant="outline"
          onClick={copyLink}
          disabled={copying}
        >
          <Clipboard className="size-4" aria-hidden="true" />
          Copy link
        </Button>
      </div>
    </Card>
  );
}
