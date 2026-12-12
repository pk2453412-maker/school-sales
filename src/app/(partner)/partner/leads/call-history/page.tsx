import Link from "next/link";
import { ArrowLeft, ArrowRight, Phone } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button, buttonVariants } from "@/components/ui/button";
import { LeadWorkspaceNav } from "@/features/leads/components/lead-workspace-nav";
import { CALL_OUTCOME_LABELS } from "@/features/calling/call.constants";
import { getPartnerCallHistory } from "@/features/calling/services/call.service";

type SearchParams = Record<string, string | string[] | undefined>;

const OUTCOMES = [
  "INTERESTED",
  "NOT_INTERESTED",
  "NO_ANSWER",
  "CALL_BACK_LATER",
  "DEMO_REQUESTED",
  "WRONG_NUMBER",
  "BUSY",
  "CONNECTED",
  "OTHER",
] as const;

export default async function PartnerCallHistoryPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const result = await getPartnerCallHistory(params);
  const query = new URLSearchParams();
  if (result.filter.range !== "today") query.set("range", result.filter.range);
  if (result.filter.outcome) query.set("outcome", result.filter.outcome);
  if (result.filter.query) query.set("q", result.filter.query);
  const pageHref = (page: number) => {
    const pageParams = new URLSearchParams(query);
    pageParams.set("page", String(page));
    return `/partner/leads/call-history?${pageParams.toString()}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Call history"
        description="A record of calls you manually reported. Calls are not verified by the portal."
      />
      <LeadWorkspaceNav current="call-history" />

      <div
        className="flex flex-wrap gap-2"
        aria-label="Call history date range"
      >
        {[
          { label: "Today", value: "today" },
          { label: "Last 7 days", value: "7d" },
          { label: "Last 30 days", value: "30d" },
        ].map((item) => {
          const href = new URLSearchParams(query);
          if (item.value === "today") href.delete("range");
          else href.set("range", item.value);
          href.delete("page");
          return (
            <Link
              key={item.value}
              href={`/partner/leads/call-history${href.size ? `?${href.toString()}` : ""}`}
              className={buttonVariants({
                size: "sm",
                variant:
                  result.filter.range === item.value ? "primary" : "outline",
              })}
              aria-current={
                result.filter.range === item.value ? "page" : undefined
              }
            >
              {item.label}
            </Link>
          );
        })}
      </div>

      <form
        method="get"
        className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem_auto]"
      >
        <Input
          name="q"
          defaultValue={result.filter.query}
          placeholder="Search schools or lead code"
          aria-label="Search call history by school"
          maxLength={100}
        />
        <Select
          name="outcome"
          defaultValue={result.filter.outcome ?? ""}
          aria-label="Filter calls by outcome"
        >
          <option value="">All outcomes</option>
          {OUTCOMES.map((outcome) => (
            <option value={outcome} key={outcome}>
              {CALL_OUTCOME_LABELS[outcome]}
            </option>
          ))}
        </Select>
        <input type="hidden" name="range" value={result.filter.range} />
        <Button type="submit" variant="outline">
          Apply filters
        </Button>
      </form>

      {result.callLogs.length ? (
        <div className="space-y-3">
          {result.callLogs.map((call) => (
            <Card key={call.id} className="space-y-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <Link
                    href={`/partner/leads/${call.lead.id}`}
                    className="font-semibold hover:underline"
                  >
                    {call.lead.schoolName}
                  </Link>
                  <p className="text-secondary mt-1 text-xs">
                    {call.lead.leadCode} · {call.lead.city}
                  </p>
                </div>
                <span className="bg-primary/10 text-primary rounded-full px-3 py-1 text-xs font-medium">
                  {CALL_OUTCOME_LABELS[call.callOutcome]}
                </span>
              </div>
              <p className="text-secondary flex items-center gap-2 text-sm">
                <Phone className="size-4" aria-hidden="true" />
                {call.callDirection === "INBOUND" ? "Inbound" : "Outbound"}
                {call.contactNumber ? ` · ${call.contactNumber}` : ""}
              </p>
              <time
                dateTime={call.occurredAt.toISOString()}
                className="text-secondary block text-xs"
              >
                {new Intl.DateTimeFormat("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                  timeZone: result.timeZone,
                }).format(call.occurredAt)}
              </time>
              {call.notes && (
                <p className="text-sm whitespace-pre-wrap">{call.notes}</p>
              )}
              <p className="text-secondary text-xs">
                Self-reported activity; no call connection or duration is
                verified.
              </p>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="p-6 sm:p-8">
          <EmptyState
            icon={<Phone className="size-6" aria-hidden="true" />}
            title="No calls reported in this period"
            description="Call results you record after speaking with a school will appear here."
            action={
              <Link
                href="/partner/leads"
                className={buttonVariants({ variant: "primary" })}
              >
                View my leads
              </Link>
            }
          />
        </Card>
      )}

      {result.pageCount > 1 && (
        <nav
          className="flex items-center justify-between gap-3"
          aria-label="Call history pages"
        >
          <Link
            href={pageHref(Math.max(1, result.page - 1))}
            aria-disabled={result.page <= 1}
            tabIndex={result.page <= 1 ? -1 : undefined}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Previous
          </Link>
          <span className="text-secondary text-sm">
            {result.total} calls · Page {result.page} of {result.pageCount}
          </span>
          <Link
            href={pageHref(Math.min(result.pageCount, result.page + 1))}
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
