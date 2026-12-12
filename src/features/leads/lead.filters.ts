import type { LeadPriority, LeadSource, LeadStatus } from "@prisma/client";

export type LeadSort = "recent" | "updated" | "school" | "oldest";

export interface LeadFilters {
  query: string;
  status?: LeadStatus;
  source?: LeadSource;
  priority?: LeadPriority;
  state: string;
  city: string;
  createdFrom?: string;
  createdTo?: string;
  archived: boolean;
  sort: LeadSort;
  page: number;
}

export function parseLeadFilters(
  params: Record<string, string | string[] | undefined>,
): LeadFilters {
  const first = (key: string) => {
    const value = params[key];
    return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
  };
  const statusValue = first("status");
  const sourceValue = first("source");
  const priorityValue = first("priority");
  const sortValue = first("sort");
  const pageValue = Number.parseInt(first("page"), 10);

  const isLeadStatus = (value: string): value is LeadStatus =>
    [
      "NEW",
      "CONTACTED",
      "INTERESTED",
      "DEMO_SCHEDULED",
      "NEGOTIATION",
      "CLOSED_WON",
      "CLOSED_LOST",
    ].includes(value);
  const isLeadSource = (value: string): value is LeadSource =>
    [
      "SELF_GENERATED",
      "COMPANY_ASSIGNED",
      "REFERRAL",
      "WEBSITE_ENQUIRY",
    ].includes(value);
  const isLeadPriority = (value: string): value is LeadPriority =>
    ["LOW", "MEDIUM", "HIGH"].includes(value);
  const isSort = (value: string): value is LeadSort =>
    ["recent", "updated", "school", "oldest"].includes(value);
  const isDate = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00.000Z`);
    return (
      Number.isFinite(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  };

  const createdFrom = first("from");
  const createdTo = first("to");

  return {
    query: first("q").trim().slice(0, 100),
    status: isLeadStatus(statusValue) ? statusValue : undefined,
    source: isLeadSource(sourceValue) ? sourceValue : undefined,
    priority: isLeadPriority(priorityValue) ? priorityValue : undefined,
    state: first("state").trim().slice(0, 100),
    city: first("city").trim().slice(0, 100),
    createdFrom: isDate(createdFrom) ? createdFrom : undefined,
    createdTo: isDate(createdTo) ? createdTo : undefined,
    archived: first("archived") === "1",
    sort: isSort(sortValue) ? sortValue : "recent",
    page: Number.isSafeInteger(pageValue) && pageValue > 0 ? pageValue : 1,
  };
}

export function getLeadPageWindow(
  requestedPage: number,
  totalRows: number,
  pageSize: number,
) {
  const pageCount = Math.max(1, Math.ceil(totalRows / pageSize));
  const page = Math.min(Math.max(1, requestedPage), pageCount);
  return {
    page,
    pageCount,
    skip: (page - 1) * pageSize,
    take: pageSize,
  };
}
