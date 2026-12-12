import assert from "node:assert/strict";
import test from "node:test";
import {
  getLeadPageWindow,
  parseLeadFilters,
} from "@/features/leads/lead.filters";

test("lead filters accept valid values and discard invalid or oversized input", () => {
  const filters = parseLeadFilters({
    q: "  Green Valley  ",
    status: ["INTERESTED", "CLOSED_WON"],
    source: "SELF_GENERATED",
    priority: "HIGH",
    from: "2026-04-01",
    to: "2026-02-31",
    sort: "updated",
    page: "4",
    archived: "1",
  });
  assert.equal(filters.query, "Green Valley");
  assert.equal(filters.status, "INTERESTED");
  assert.equal(filters.source, "SELF_GENERATED");
  assert.equal(filters.priority, "HIGH");
  assert.equal(filters.createdFrom, "2026-04-01");
  assert.equal(filters.createdTo, undefined);
  assert.equal(filters.sort, "updated");
  assert.equal(filters.page, 4);
  assert.equal(filters.archived, true);

  const invalid = parseLeadFilters({
    status: "NOT_A_STATUS",
    sort: "random",
    page: "-4",
    q: "x".repeat(150),
  });
  assert.equal(invalid.status, undefined);
  assert.equal(invalid.sort, "recent");
  assert.equal(invalid.page, 1);
  assert.equal(invalid.query.length, 100);
});

test("lead pagination clamps page bounds and avoids empty result offsets", () => {
  assert.deepEqual(getLeadPageWindow(8, 41, 20), {
    page: 3,
    pageCount: 3,
    skip: 40,
    take: 20,
  });
  assert.deepEqual(getLeadPageWindow(8, 0, 20), {
    page: 1,
    pageCount: 1,
    skip: 0,
    take: 20,
  });
});
