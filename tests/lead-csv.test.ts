import assert from "node:assert/strict";
import test from "node:test";
import { parseLeadCsvText } from "@/features/leads/csv.utils";

test("CSV headers normalize while preserving all row values", () => {
  const result = parseLeadCsvText(
    "School Name,phone,City,contact-person\nGreen Valley,9876543210,Pune,Anita",
    500,
  );
  assert.deepEqual(result, {
    kind: "success",
    headers: ["school_name", "phone", "city", "contact_person"],
    rows: [["Green Valley", "9876543210", "Pune", "Anita"]],
  });
});

test("CSV import rejects missing required columns and duplicate headers", () => {
  const missing = parseLeadCsvText(
    "school_name,phone\nGreen Valley,9876543210",
    500,
  );
  assert.equal(missing.kind, "error");
  if (missing.kind === "error") {
    assert.match(missing.message, /school_name, phone and city/);
  }

  const repeated = parseLeadCsvText(
    "school_name,phone,city,City\nGreen Valley,9876543210,Pune,Pune",
    500,
  );
  assert.equal(repeated.kind, "error");
  if (repeated.kind === "error") {
    assert.match(repeated.message, /duplicate column names/);
  }
});

test("malformed rows and files over the row limit are rejected safely", () => {
  const malformed = parseLeadCsvText(
    "school_name,phone,city\nGreen Valley,9876543210",
    500,
  );
  assert.equal(malformed.kind, "error");
  if (malformed.kind === "error") {
    assert.match(malformed.message, /malformed/);
  }

  const tooManyRows = parseLeadCsvText(
    "school_name,phone,city\nA,9876543210,Pune\nB,9876543211,Delhi",
    1,
  );
  assert.equal(tooManyRows.kind, "error");
  if (tooManyRows.kind === "error") {
    assert.match(tooManyRows.message, /limited to 1 schools/);
  }
});
