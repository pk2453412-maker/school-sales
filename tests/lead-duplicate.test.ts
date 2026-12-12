import assert from "node:assert/strict";
import test from "node:test";
import { classifyLeadDuplicates } from "@/features/leads/duplicate.utils";

test("a confirmed identity owned by another partner does not disclose ownership", () => {
  const result = classifyLeadDuplicates(
    [
      {
        id: "lead-secret",
        leadCode: "LEAD-000001",
        assignedPartnerId: "other",
      },
    ],
    [],
    "current",
  );
  assert.deepEqual(result, { kind: "confirmed" });
});

test("a confirmed identity owned by the current partner links to their lead", () => {
  const result = classifyLeadDuplicates(
    [{ id: "own-lead", leadCode: "LEAD-000123", assignedPartnerId: "current" }],
    [],
    "current",
  );
  assert.deepEqual(result, {
    kind: "own",
    leadId: "own-lead",
    leadCode: "LEAD-000123",
  });
});

test("shared identity hints remain possible matches rather than ownership blocks", () => {
  const result = classifyLeadDuplicates(
    [],
    [
      {
        id: "lead-secret",
        leadCode: "LEAD-000001",
        assignedPartnerId: "other",
      },
    ],
    "current",
  );
  assert.deepEqual(result, { kind: "possible" });
});
