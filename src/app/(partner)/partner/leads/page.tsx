import Link from "next/link";
import {
  Building2,
  CircleDot,
  Lightbulb,
  Presentation,
  Plus,
  Upload,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { LeadFiltersBar } from "@/features/leads/components/lead-filters";
import { LeadList } from "@/features/leads/components/lead-list";
import { LeadWorkspaceNav } from "@/features/leads/components/lead-workspace-nav";
import { getBusinessTimezone } from "@/features/follow-ups/services/follow-up.service";
import {
  getPartnerDuplicateReviews,
  getPartnerLeadList,
  parseLeadFilters,
} from "@/features/leads/services/lead.service";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function PartnerLeadsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const filters = parseLeadFilters(await searchParams);
  const [result, duplicateReviews, timeZone] = await Promise.all([
    getPartnerLeadList(filters),
    getPartnerDuplicateReviews(),
    getBusinessTimezone(),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Leads"
        description="Keep your school opportunities organized in one place."
        action={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
            <Link
              href="/partner/leads/clients"
              className={buttonVariants({ variant: "outline" })}
            >
              <Building2 className="size-4" aria-hidden="true" />
              My Clients
            </Link>
            <Link
              href="/partner/leads/import"
              className={buttonVariants({ variant: "outline" })}
            >
              <Upload className="size-4" aria-hidden="true" />
              Import CSV
            </Link>
            <Link
              href="/partner/leads/new"
              className={`${buttonVariants({ variant: "primary" })} col-span-2 sm:col-span-1`}
            >
              <Plus className="size-4" aria-hidden="true" />
              Add School
            </Link>
          </div>
        }
      />

      <LeadWorkspaceNav current="leads" />

      <section
        aria-label="Lead summary"
        className="grid grid-cols-2 gap-3 xl:grid-cols-4"
      >
        {[
          {
            label: "Total leads",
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

      {duplicateReviews.length > 0 && (
        <section
          aria-labelledby="duplicate-review-status"
          className="space-y-3"
        >
          <div>
            <h2 id="duplicate-review-status" className="font-semibold">
              Duplicate review status
            </h2>
            <p className="text-secondary mt-1 text-sm">
              Administrator decisions about your school submissions.
            </p>
          </div>
          <div className="space-y-2">
            {duplicateReviews.map((review) => (
              <Card
                key={review.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div>
                  <p className="font-medium">{review.schoolName}</p>
                  <p className="text-secondary mt-1 text-sm">{review.city}</p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    review.status === "OPEN"
                      ? "bg-warning/10 text-warning"
                      : review.status === "CONFIRMED_DUPLICATE"
                        ? "bg-danger/10 text-danger"
                        : "bg-success/10 text-success"
                  }`}
                >
                  {review.status === "OPEN"
                    ? "Under review"
                    : review.status === "CONFIRMED_DUPLICATE"
                      ? "Confirmed duplicate"
                      : "Separate campus"}
                </span>
                {review.status === "SEPARATE_CAMPUS" && (
                  <p className="text-secondary basis-full text-sm">
                    The administrator confirmed this is a separate campus. You
                    can retry adding it.
                  </p>
                )}
              </Card>
            ))}
          </div>
        </section>
      )}

      <LeadFiltersBar filters={result.filters} />
      <LeadList result={result} timeZone={timeZone} />
    </div>
  );
}
