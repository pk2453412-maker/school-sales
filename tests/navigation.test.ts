import assert from "node:assert/strict";
import test from "node:test";
import {
  adminNavigation,
  getPageTitle,
  partnerNavigation,
} from "../src/config/navigation";

test("partner navigation contains exactly the five requested destinations", () => {
  assert.deepEqual(
    partnerNavigation.map(({ label, href }) => [label, href]),
    [
      ["Home", "/partner/dashboard"],
      ["Leads", "/partner/leads"],
      ["Resources", "/partner/resources"],
      ["Earnings", "/partner/earnings"],
      ["Profile", "/partner/profile"],
    ],
  );
});

test("admin navigation contains the seven administration destinations", () => {
  assert.deepEqual(
    adminNavigation.map(({ label, href }) => [label, href]),
    [
      ["Dashboard", "/admin/dashboard"],
      ["Sales Partners", "/admin/partners"],
      ["All Leads", "/admin/leads"],
      ["Clients", "/admin/clients"],
      ["Payments", "/admin/payments"],
      ["Resources", "/admin/resources"],
      ["Settings", "/admin/settings"],
    ],
  );
});

test("navigation titles resolve nested routes and fall back safely", () => {
  assert.equal(
    getPageTitle("/partner/profile/security", partnerNavigation),
    "Profile",
  );
  assert.equal(getPageTitle("/unknown", partnerNavigation), "Workspace");
});
