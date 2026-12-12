import Link from "next/link";
import {
  Building2,
  CircleDot,
  Lightbulb,
  Plus,
  Presentation,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { LeadFiltersBar } from "@/features/leads/components/lead-filters";
import { AdminLeadList } from "@/features/leads/components/admin-lead-list";
import { AdminDuplicateReviews } from "@/features/leads/components/admin-duplicate-reviews";
import {
  getAdminLeadList,
  getOpenDuplicateReviews,
  parseLeadFilters,
} from "@/features/leads/services/lead.service";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function AdminLeadsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const filters = parseLeadFilters(params);
  const [result, openReviews] = await Promise.all([
    getAdminLeadList(filters),
    getOpenDuplicateReviews(),
  ]);
  const archiveParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string" && value) archiveParams.set(key, value);
    else if (Array.isArray(value) && value[0]) archiveParams.set(key, value[0]);
  }
  if (filters.archived) archiveParams.delete("archived");
  else archiveParams.set("archived", "1");
  archiveParams.delete("page");

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title="All Leads"
        description="Review school leads and ownership across the partner program."
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/admin/leads/activity"
              className={buttonVariants({ variant: "outline" })}
            >
              Sales activity
            </Link>
            <Link
              href="/admin/leads/new"
              className={buttonVariants({ variant: "primary" })}
            >
              <Plus className="size-4" aria-hidden="true" />
              Add company lead
            </Link>
          </div>
        }
      />

      <section
        aria-label="Lead summary"
        className="grid grid-cols-2 gap-3 xl:grid-cols-4"
      >
        {[
          {
            label: "Active leads",
            value: result.summary.total,
            icon: Building2,
          },
          { label: "New leads", value: result.summary.new, icon: CircleDot },
          {
            label: "Interested schools",
            value: result.summary.interested,
            icon: Lightbulb,
          },
          {
            label: "Demo scheduled",
            value: result.summary.demoScheduled,
            icon: Presentation,
          },
        ].map(({ label, value, icon: Icon }) => (
          <Card key={label} className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-secondary text-sm font-medium">{label}</p>
              <Icon className="text-secondary size-4" aria-hidden="true" />
            </div>
            <p className="mt-3 text-2xl font-semibold tabular-nums">
              {value.toLocaleString("en-IN")}
            </p>
          </Card>
        ))}
      </section>

      <section
        aria-labelledby="open-duplicate-reviews-title"
        className="space-y-3"
      >
        <div>
          <h2
            id="open-duplicate-reviews-title"
            className="text-lg font-semibold"
          >
            Duplicate review requests
          </h2>
          <p className="text-secondary mt-1 text-sm">
            Review possible conflicts without exposing partner information to
            other partners.
          </p>
        </div>
        <AdminDuplicateReviews reviews={openReviews} />
      </section>

      <LeadFiltersBar filters={result.filters} />
      <div className="flex justify-end">
        <Link
          href={`/admin/leads${archiveParams.size ? `?${archiveParams.toString()}` : ""}`}
          className={buttonVariants({ variant: "outline", size: "sm" })}
          aria-pressed={filters.archived}
        >
          {filters.archived ? "Show active leads" : "Show archived leads"}
        </Link>
      </div>
      <AdminLeadList result={result} />
    </div>
  );
}
