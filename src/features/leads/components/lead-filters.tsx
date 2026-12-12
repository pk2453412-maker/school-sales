"use client";

import { useEffect, useState } from "react";
import { Filter, Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import {
  LEAD_SOURCE_LABELS,
  LEAD_STATUS_LABELS,
} from "@/features/leads/lead.constants";
import type { LeadFilters } from "@/features/leads/lead.filters";

export function LeadFiltersBar({ filters }: { filters: LeadFilters }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(filters.query);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({
    status: filters.status ?? "",
    source: filters.source ?? "",
    priority: filters.priority ?? "",
    state: filters.state,
    city: filters.city,
    from: filters.createdFrom ?? "",
    to: filters.createdTo ?? "",
  });

  useEffect(() => setQuery(filters.query), [filters.query]);
  useEffect(() => {
    setDraft({
      status: filters.status ?? "",
      source: filters.source ?? "",
      priority: filters.priority ?? "",
      state: filters.state,
      city: filters.city,
      from: filters.createdFrom ?? "",
      to: filters.createdTo ?? "",
    });
  }, [filters]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (query.trim() !== filters.query)
        updateParams({ q: query.trim(), page: "" });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  function updateParams(updates: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    router.replace(`${pathname}${params.size ? `?${params.toString()}` : ""}`, {
      scroll: false,
    });
  }

  function applyFilters() {
    updateParams({
      status: draft.status,
      source: draft.source,
      priority: draft.priority,
      state: draft.state.trim(),
      city: draft.city.trim(),
      from: draft.from,
      to: draft.to,
      page: "",
    });
    setOpen(false);
  }

  return (
    <section aria-label="Lead search and filters" className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <Search
            className="text-secondary pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <span className="sr-only">Search leads</span>
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search schools, phone, city or lead code"
            className="pl-10"
            type="search"
            maxLength={100}
          />
        </label>
        <Select
          aria-label="Sort leads"
          value={filters.sort}
          onChange={(event) =>
            updateParams({ sort: event.target.value, page: "" })
          }
          className="sm:w-48"
        >
          <option value="recent">Recently added</option>
          <option value="updated">Recently updated</option>
          <option value="school">School name</option>
          <option value="oldest">Oldest first</option>
        </Select>
        <Button type="button" variant="outline" onClick={() => setOpen(true)}>
          <Filter className="size-4" aria-hidden="true" />
          Filters
        </Button>
      </div>

      <div className="flex flex-wrap gap-2" aria-label="Quick lead filters">
        {[
          ["All Leads", ""],
          ["New", "NEW"],
          ["Interested", "INTERESTED"],
          ["Demo", "DEMO_SCHEDULED"],
          ["Converted", "CLOSED_WON"],
        ].map(([label, status]) => {
          const active = (filters.status ?? "") === status;
          const params = new URLSearchParams(searchParams.toString());
          if (status) params.set("status", status);
          else params.delete("status");
          params.delete("page");
          const href = `${pathname}${params.size ? `?${params.toString()}` : ""}`;
          return (
            <a
              key={label}
              href={href}
              aria-current={active ? "page" : undefined}
              className={buttonVariants({
                variant: active ? "primary" : "outline",
                size: "sm",
              })}
            >
              {label}
            </a>
          );
        })}
      </div>

      <Sheet
        open={open}
        title="Filter school leads"
        onClose={() => setOpen(false)}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Filter leads</h2>
            <p className="text-secondary mt-1 text-sm">
              Narrow your list to the schools you want to focus on.
            </p>
          </div>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={() => setOpen(false)}
            aria-label="Close filters"
          >
            <X className="size-5" aria-hidden="true" />
          </Button>
        </div>
        <div className="mt-6 grid gap-4">
          <label className="grid gap-1.5 text-sm font-medium">
            Status
            <Select
              value={draft.status}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  status: event.target.value,
                }))
              }
            >
              <option value="">All statuses</option>
              {Object.entries(LEAD_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Source
            <Select
              value={draft.source}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  source: event.target.value,
                }))
              }
            >
              <option value="">All sources</option>
              {Object.entries(LEAD_SOURCE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Priority
            <Select
              value={draft.priority}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  priority: event.target.value,
                }))
              }
            >
              <option value="">All priorities</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </Select>
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            State
            <Input
              value={draft.state}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  state: event.target.value,
                }))
              }
              maxLength={100}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            City
            <Input
              value={draft.city}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  city: event.target.value,
                }))
              }
              maxLength={100}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1.5 text-sm font-medium">
              Created from
              <Input
                type="date"
                value={draft.from}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    from: event.target.value,
                  }))
                }
              />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Created to
              <Input
                type="date"
                value={draft.to}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    to: event.target.value,
                  }))
                }
              />
            </label>
          </div>
        </div>
        <div className="mt-6 flex gap-3">
          <Button type="button" className="flex-1" onClick={applyFilters}>
            Apply filters
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setDraft({
                status: "",
                source: "",
                priority: "",
                state: "",
                city: "",
                from: "",
                to: "",
              });
            }}
          >
            Clear
          </Button>
        </div>
      </Sheet>
    </section>
  );
}
