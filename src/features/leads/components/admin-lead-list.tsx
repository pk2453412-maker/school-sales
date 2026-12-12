import Link from "next/link";
import { ArrowRight, MapPin, Plus, School } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  LeadSourceBadge,
  LeadStatusBadge,
} from "@/features/leads/components/lead-status";
import type { LeadListResult } from "@/features/leads/services/lead.service";

function activityDate(date: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function pageUrl(query: string, page: number) {
  const params = new URLSearchParams(query);
  if (page > 1) params.set("page", String(page));
  else params.delete("page");
  return `/admin/leads${params.size ? `?${params.toString()}` : ""}`;
}

export function AdminLeadList({ result }: { result: LeadListResult }) {
  const { leads, filters, page, pageCount, totalFiltered } = result;
  const params = new URLSearchParams();
  if (filters.query) params.set("q", filters.query);
  if (filters.status) params.set("status", filters.status);
  if (filters.source) params.set("source", filters.source);
  if (filters.priority) params.set("priority", filters.priority);
  if (filters.state) params.set("state", filters.state);
  if (filters.city) params.set("city", filters.city);
  if (filters.createdFrom) params.set("from", filters.createdFrom);
  if (filters.createdTo) params.set("to", filters.createdTo);
  if (filters.archived) params.set("archived", "1");
  if (filters.sort !== "recent") params.set("sort", filters.sort);
  const query = params.toString();

  if (!leads.length) {
    return (
      <Card className="p-6 sm:p-8">
        <EmptyState
          icon={<School className="size-6" />}
          title={
            filters.query
              ? "No matching leads"
              : filters.archived
                ? "No archived leads"
                : "No school leads yet"
          }
          description={
            filters.query
              ? "Try changing the search or filters."
              : filters.archived
                ? "Archived records will appear here."
                : "Create a company lead or wait for partner-submitted schools."
          }
          action={
            <Link
              href="/admin/leads/new"
              className={buttonVariants({ variant: "primary" })}
            >
              <Plus className="size-4" aria-hidden="true" />
              Add company lead
            </Link>
          }
        />
      </Card>
    );
  }

  return (
    <div className="min-w-0 space-y-4">
      <p className="text-secondary text-sm">
        {totalFiltered} {totalFiltered === 1 ? "lead" : "leads"}
      </p>
      <div className="border-border bg-card hidden min-w-0 overflow-hidden rounded-xl border lg:block">
        <div className="w-full min-w-0 overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-muted/50 text-secondary text-xs font-medium">
              <tr>
                <th scope="col" className="px-5 py-3.5">
                  School
                </th>
                <th scope="col" className="px-5 py-3.5">
                  Partner
                </th>
                <th scope="col" className="px-5 py-3.5">
                  Location
                </th>
                <th scope="col" className="px-5 py-3.5">
                  Source
                </th>
                <th scope="col" className="px-5 py-3.5">
                  Status
                </th>
                <th scope="col" className="px-5 py-3.5">
                  Last activity
                </th>
                <th scope="col" className="px-5 py-3.5">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              {leads.map((lead) => (
                <tr key={lead.id}>
                  <td className="px-5 py-4">
                    <Link
                      href={`/admin/leads/${lead.id}`}
                      className="hover:text-primary font-medium"
                    >
                      {lead.schoolName}
                    </Link>
                    <p className="text-secondary mt-1 text-xs">
                      {lead.leadCode}
                    </p>
                  </td>
                  <td className="px-5 py-4">
                    {lead.assignedPartner ? (
                      <>
                        <p>{lead.assignedPartner.user.fullName}</p>
                        <p className="text-secondary mt-1 text-xs">
                          {lead.assignedPartner.partnerCode}
                        </p>
                      </>
                    ) : (
                      <span className="text-secondary">Unassigned</span>
                    )}
                  </td>
                  <td className="text-secondary px-5 py-4">
                    {lead.city}
                    {lead.state ? `, ${lead.state}` : ""}
                  </td>
                  <td className="px-5 py-4">
                    <LeadSourceBadge source={lead.source} />
                  </td>
                  <td className="px-5 py-4">
                    <LeadStatusBadge status={lead.status} />
                  </td>
                  <td className="text-secondary px-5 py-4 text-xs">
                    {activityDate(lead.lastActivityAt)}
                  </td>
                  <td className="px-5 py-4">
                    <Link
                      href={`/admin/leads/${lead.id}`}
                      aria-label={`Manage ${lead.schoolName}`}
                      className="hover:bg-muted inline-flex size-10 items-center justify-center rounded-lg"
                    >
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="grid gap-3 lg:hidden">
        {leads.map((lead) => (
          <Card key={lead.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link
                  href={`/admin/leads/${lead.id}`}
                  className="hover:text-primary font-semibold"
                >
                  {lead.schoolName}
                </Link>
                <p className="text-secondary mt-1 text-xs">{lead.leadCode}</p>
              </div>
              <LeadStatusBadge status={lead.status} />
            </div>
            <p className="text-secondary mt-3 flex items-center gap-1.5 text-sm">
              <MapPin className="size-4" aria-hidden="true" />
              {lead.city}
              {lead.state ? `, ${lead.state}` : ""}
            </p>
            <p className="mt-2 text-sm">
              {lead.assignedPartner?.user.fullName ?? "Unassigned"}
              {lead.assignedPartner && (
                <span className="text-secondary">
                  {" "}
                  · {lead.assignedPartner.partnerCode}
                </span>
              )}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <LeadSourceBadge source={lead.source} />
              <span className="text-secondary text-xs">
                {activityDate(lead.lastActivityAt)}
              </span>
            </div>
            <Link
              href={`/admin/leads/${lead.id}`}
              className={`${buttonVariants({ variant: "outline", size: "sm" })} mt-4 w-full`}
            >
              Manage lead <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Card>
        ))}
      </div>
      {pageCount > 1 && (
        <nav
          className="flex items-center justify-between gap-3 pt-1"
          aria-label="Admin lead pages"
        >
          <span className="text-secondary text-sm">
            Page {page} of {pageCount}
          </span>
          <div className="flex gap-2">
            <Link
              href={pageUrl(query, Math.max(1, page - 1))}
              aria-disabled={page <= 1}
              tabIndex={page <= 1 ? -1 : undefined}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Previous
            </Link>
            <Link
              href={pageUrl(query, Math.min(pageCount, page + 1))}
              aria-disabled={page >= pageCount}
              tabIndex={page >= pageCount ? -1 : undefined}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Next
            </Link>
          </div>
        </nav>
      )}
    </div>
  );
}
