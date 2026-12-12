import Link from "next/link";
import { ArrowRight, CalendarClock, MapPin, Plus, School } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  LeadPriorityLabel,
  LeadSourceBadge,
  LeadStatusBadge,
} from "@/features/leads/components/lead-status";
import type { LeadListResult } from "@/features/leads/services/lead.service";
import { CallButton } from "@/features/calling/components/call-button";
import { toIndianE164 } from "@/features/leads/lead.utils";

function formatActivity(date: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function buildPageHref(path: string, search: string, page: number) {
  const params = new URLSearchParams(search);
  if (page > 1) params.set("page", String(page));
  else params.delete("page");
  return `${path}${params.size ? `?${params.toString()}` : ""}`;
}

export function LeadList({
  result,
  timeZone,
}: {
  result: LeadListResult;
  timeZone: string;
}) {
  const { leads, filters, page, pageCount, totalFiltered } = result;
  const search = new URLSearchParams();
  if (filters.query) search.set("q", filters.query);
  if (filters.status) search.set("status", filters.status);
  if (filters.source) search.set("source", filters.source);
  if (filters.priority) search.set("priority", filters.priority);
  if (filters.state) search.set("state", filters.state);
  if (filters.city) search.set("city", filters.city);
  if (filters.createdFrom) search.set("from", filters.createdFrom);
  if (filters.createdTo) search.set("to", filters.createdTo);
  if (filters.sort !== "recent") search.set("sort", filters.sort);
  const query = search.toString();

  if (!leads.length) {
    return (
      <Card className="p-6 sm:p-8">
        <EmptyState
          icon={<School className="size-6" aria-hidden="true" />}
          title={
            filters.query || filters.status
              ? "No matching school leads"
              : "No school leads yet"
          }
          description={
            filters.query || filters.status || filters.city || filters.state
              ? "Try changing your search or filters."
              : "Add your first school to start building your sales network."
          }
          action={
            <Link
              href="/partner/leads/new"
              className={buttonVariants({ variant: "primary" })}
            >
              <Plus className="size-4" aria-hidden="true" />
              Add School
            </Link>
          }
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-secondary text-sm">
          {totalFiltered} {totalFiltered === 1 ? "school" : "schools"}
        </p>
        <p className="text-secondary text-sm">
          Page {page} of {pageCount}
        </p>
      </div>

      <div className="border-border bg-card hidden overflow-hidden rounded-xl border md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-muted/50 text-secondary text-xs font-medium">
              <tr>
                <th scope="col" className="px-5 py-3.5">
                  School
                </th>
                <th scope="col" className="px-5 py-3.5">
                  Contact
                </th>
                <th scope="col" className="px-5 py-3.5">
                  City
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
                <tr key={lead.id} className="align-middle">
                  <td className="px-5 py-4">
                    <Link
                      href={`/partner/leads/${lead.id}`}
                      className="text-foreground hover:text-primary font-medium"
                    >
                      {lead.schoolName}
                    </Link>
                    <p className="text-secondary mt-1 text-xs">
                      {lead.leadCode}
                    </p>
                    {lead.priority === "HIGH" && (
                      <div className="mt-1">
                        <LeadPriorityLabel priority={lead.priority} />
                      </div>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <p>{lead.contactPersonName ?? "School contact"}</p>
                    {lead.contactOptOutAt || lead.phoneNeedsVerification ? (
                      <p className="text-secondary mt-1 text-xs">
                        {lead.contactOptOutAt
                          ? "No further contact requested"
                          : "Phone needs verification"}
                      </p>
                    ) : (
                      <>
                        <a
                          className="text-secondary hover:text-primary mt-1 inline-block text-xs"
                          href={`tel:${toIndianE164(lead.primaryPhone) ?? lead.primaryPhone}`}
                        >
                          {lead.primaryPhone}
                        </a>
                        <Link
                          href={`/partner/leads/${lead.id}`}
                          className="text-primary ml-2 inline-block text-xs"
                        >
                          Log result
                        </Link>
                      </>
                    )}
                  </td>
                  <td className="text-secondary px-5 py-4">{lead.city}</td>
                  <td className="px-5 py-4">
                    <LeadSourceBadge source={lead.source} />
                  </td>
                  <td className="px-5 py-4">
                    <LeadStatusBadge status={lead.status} />
                  </td>
                  <td className="text-secondary px-5 py-4 text-xs">
                    {formatActivity(lead.lastActivityAt)}
                  </td>
                  <td className="px-5 py-4">
                    <Link
                      href={`/partner/leads/${lead.id}`}
                      aria-label={`View ${lead.schoolName}`}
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

      <div className="grid gap-3 md:hidden">
        {leads.map((lead) => (
          <Card key={lead.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link
                  href={`/partner/leads/${lead.id}`}
                  className="hover:text-primary font-semibold"
                >
                  {lead.schoolName}
                </Link>
                <p className="text-secondary mt-1 text-xs">{lead.leadCode}</p>
              </div>
              <LeadStatusBadge status={lead.status} />
            </div>
            <p className="text-secondary mt-3 flex items-center gap-1.5 text-sm">
              <MapPin className="size-4" aria-hidden="true" /> {lead.city}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <LeadSourceBadge source={lead.source} />
              {lead.priority === "HIGH" && (
                <LeadPriorityLabel priority={lead.priority} />
              )}
            </div>
            <p className="text-secondary mt-3 flex items-center gap-1.5 text-xs">
              <CalendarClock className="size-3.5" aria-hidden="true" />
              {formatActivity(lead.lastActivityAt)}
            </p>
            <div className="border-border mt-4 flex items-center justify-between gap-2 border-t pt-3">
              <CallButton
                leadId={lead.id}
                schoolName={lead.schoolName}
                contactPersonName={lead.contactPersonName}
                phone={lead.primaryPhone}
                alternatePhone={lead.alternatePhone}
                phoneNeedsVerification={lead.phoneNeedsVerification}
                optedOut={Boolean(lead.contactOptOutAt)}
                timeZone={timeZone}
                compact
              />
              <Link
                href={`/partner/leads/${lead.id}`}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Details <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </Card>
        ))}
      </div>

      {pageCount > 1 && (
        <nav
          className="flex items-center justify-between gap-3 pt-1"
          aria-label="Lead pages"
        >
          <span className="text-secondary text-sm">
            Page {page} of {pageCount}
          </span>
          <div className="flex gap-2">
            <Link
              href={buildPageHref(
                "/partner/leads",
                query,
                Math.max(1, page - 1),
              )}
              aria-disabled={page <= 1}
              tabIndex={page <= 1 ? -1 : undefined}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Previous
            </Link>
            <Link
              href={buildPageHref(
                "/partner/leads",
                query,
                Math.min(pageCount, page + 1),
              )}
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
