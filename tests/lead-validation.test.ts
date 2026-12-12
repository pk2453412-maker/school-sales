import assert from "node:assert/strict";
import test from "node:test";
import { leadFormSchema } from "@/features/leads/lead.validation";
import {
  normalizeCsvExportCell,
  normalizeIdentityText,
  normalizeIndianPhone,
  isIndianMobile,
  toIndianE164,
} from "@/features/leads/lead.utils";
import { PARTNER_EDITABLE_STATUSES } from "@/features/leads/lead.constants";

const minimalLead = {
  schoolName: "  Green Valley School  ",
  primaryPhone: "98765 43210",
  city: " Pune ",
  contactPersonName: "",
  contactPersonRole: "",
  alternatePhone: "",
  email: "",
  website: "",
  schoolType: "",
  state: "",
  district: "",
  address: "",
  pinCode: "",
  udiseCode: "",
  studentCount: "",
  existingSoftware: "",
  requirements: "",
  notes: "",
  priority: "MEDIUM" as const,
};

test("three required fields are enough to create a normalized school lead", () => {
  const parsed = leadFormSchema.parse(minimalLead);
  assert.equal(parsed.schoolName, "Green Valley School");
  assert.equal(parsed.primaryPhone, "9876543210");
  assert.equal(parsed.city, "Pune");
  assert.equal(parsed.priority, "MEDIUM");
  assert.equal(parsed.studentCount, undefined);
});

test("Indian mobile and landline formats normalize consistently", () => {
  assert.equal(normalizeIndianPhone("98765-43210"), "9876543210");
  assert.equal(normalizeIndianPhone("+91 98765 43210"), "9876543210");
  assert.equal(normalizeIndianPhone("011 2345 6789"), "1123456789");
  assert.equal(normalizeIndianPhone("+91 11 2345 6789"), "1123456789");
  assert.equal(normalizeIndianPhone("12345"), null);
  assert.equal(toIndianE164("9876543210"), "+919876543210");
  assert.equal(isIndianMobile("9876543210"), true);
  assert.equal(isIndianMobile("01123456789"), false);
});

test("optional contact and school fields are validated when supplied", () => {
  const parsed = leadFormSchema.parse({
    ...minimalLead,
    email: "principal@example.edu",
    website: "school.example.edu",
    studentCount: "0",
    udiseCode: "12345678901",
  });
  assert.equal(parsed.email, "principal@example.edu");
  assert.equal(parsed.website, "https://school.example.edu/");
  assert.equal(parsed.studentCount, 0);
  assert.equal(parsed.udiseCode, "12345678901");

  assert.equal(
    leadFormSchema.safeParse({ ...minimalLead, email: "not-an-email" }).success,
    false,
  );
  assert.equal(
    leadFormSchema.safeParse({ ...minimalLead, website: "javascript:alert(1)" })
      .success,
    false,
  );
  assert.equal(
    leadFormSchema.safeParse({ ...minimalLead, studentCount: "-1" }).success,
    false,
  );
});

test("school identity normalization removes case, spacing and punctuation variation", () => {
  assert.equal(
    normalizeIdentityText("  GREEN-Valley   School, Pune! "),
    "green valley school pune",
  );
});

test("CSV export cells are quoted and protected from spreadsheet formulas", () => {
  assert.equal(
    normalizeCsvExportCell('=HYPERLINK("x")'),
    `"'=HYPERLINK(""x"")"`,
  );
  assert.equal(normalizeCsvExportCell("Safe school"), '"Safe school"');
});

test("partners cannot manually mark leads as converted", () => {
  assert.equal(
    (PARTNER_EDITABLE_STATUSES as readonly string[]).includes("CLOSED_WON"),
    false,
  );
});
