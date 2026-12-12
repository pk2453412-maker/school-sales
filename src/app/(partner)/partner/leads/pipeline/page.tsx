import Link from "next/link";
import { ArrowLeft, ArrowRight, BarChart3 } from "lucide-react";
import type { LeadStatus } from "@prisma/client";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { LeadWorkspaceNav } from "@/features/leads/components/lead-workspace-nav";
import { PipelineLeadCard } from "@/features/pipeline/components/pipeline-lead-card";
import { LEAD_STATUS_LABELS } from "@/features/leads/lead.constants";
import {
  getPartnerLeadList,
  parseLeadFilters,
} from "@/features/leads/services/lead.service";
import { getBusinessTimezone } from "@/features/follow-ups/services/follow-up.service";

type SearchParams = Record<string, string | string[] | undefined>;

const STAGES: LeadStatus[] = [
  "NEW",
  "CONTACTED",
  "INTERESTED",
  "DEMO_SCHEDULED",
  "NEGOTIATION",
  "CLOSED_WON",
  "CLOSED_LOST",
];

export default async function PartnerPipelinePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const stageParam = Array.isArray(params.stage)
    ? params.stage[0]
    : params.stage;
  const selectedStage = STAGES.find((stage) => stage === stageParam) ?? "NEW";
  const pageParams = { ...params, status: selectedStage };
  const filters = parseLeadFilters(pageParams);
  const [result, timeZone] = await Promise.all([
    getPartnerLeadList(filters),
    getBusinessTimezone(),
  ]);
  const stages = STAGES.map((status) => ({
    status,
    count: result.summary.statusCounts[status],
  }));
  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales pipeline"
        description="See the next step for every school and move leads forward with a simple stage update."
      />
      <LeadWorkspaceNav current="pipeline" />

      <section
        aria-label="Pipeline stages"
        className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7"
      >
        {stages.map(({ status, count }) => {
          const active = selectedStage === status;
          return (
            <Link
              key={status}
              href={`/partner/leads/pipeline?stage=${status}`}
              aria-current={active ? "page" : undefined}
              className={`rounded-xl border p-3 transition-colors focus-visible:ring-2 focus-visible:outline-none sm:p-4 ${
                active
                  ? "border-primary bg-primary/5"
                  : "border-border bg-card hover:bg-muted/40"
              }`}
            >
              <span className="text-secondary block text-xs sm:text-sm">
                {LEAD_STATUS_LABELS[status]}
              </span>
              <span className="mt-2 block text-xl font-semibold tabular-nums">
                {count.toLocaleString("en-IN")}
              </span>
            </Link>
          );
        })}
      </section>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">
            {LEAD_STATUS_LABELS[selectedStage]} schools
          </h2>
          <p className="text-secondary mt-1 text-sm">
            {result.totalFiltered.toLocaleString("en-IN")} schools in this stage
          </p>
        </div>
        <p className="text-secondary text-sm">
          Page {result.page} of {result.pageCount}
        </p>
      </div>

      {result.leads.length ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {result.leads.map((lead) => (
            <PipelineLeadCard key={lead.id} lead={lead} timeZone={timeZone} />
          ))}
        </div>
      ) : (
        <Card className="p-6 sm:p-8">
          <EmptyState
            icon={<BarChart3 className="size-6" aria-hidden="true" />}
            title={`No ${LEAD_STATUS_LABELS[selectedStage].toLowerCase()} schools`}
            description="Choose another pipeline stage or add a new school lead."
            action={
              <Link
                href="/partner/leads/new"
                className={buttonVariants({ variant: "primary" })}
              >
                Add school
              </Link>
            }
          />
        </Card>
      )}

      {result.pageCount > 1 && (
        <nav
          className="flex items-center justify-between gap-3"
          aria-label="Pipeline pages"
        >
          <Link
            href={`/partner/leads/pipeline?${new URLSearchParams({ stage: selectedStage, page: String(Math.max(1, result.page - 1)) })}`}
            aria-disabled={result.page <= 1}
            tabIndex={result.page <= 1 ? -1 : undefined}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Previous
          </Link>
          <span className="text-secondary text-sm">
            {result.totalFiltered.toLocaleString("en-IN")} leads
          </span>
          <Link
            href={`/partner/leads/pipeline?${new URLSearchParams({ stage: selectedStage, page: String(Math.min(result.pageCount, result.page + 1)) })}`}
            aria-disabled={result.page >= result.pageCount}
            tabIndex={result.page >= result.pageCount ? -1 : undefined}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Next
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </nav>
      )}
    </div>
  );
}
