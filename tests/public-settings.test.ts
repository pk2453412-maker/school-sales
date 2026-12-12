import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_PUBLIC_COMPANY_SETTINGS,
  resolvePublicCompanySettings,
} from "../src/features/pricing/public-settings";

test("public legal pages retain safe company defaults during a database outage", async () => {
  const settings = await resolvePublicCompanySettings(async () => {
    throw new Error("database unavailable");
  });

  assert.deepEqual(settings, DEFAULT_PUBLIC_COMPANY_SETTINGS);
});

test("public legal pages use configured company contact details when available", async () => {
  const configured = {
    companyName: "Configured Company",
    companyEmail: "support@example.com",
    companyPhone: "+91 98765 43210",
  };

  assert.deepEqual(
    await resolvePublicCompanySettings(async () => configured),
    configured,
  );
});
