import assert from "node:assert/strict";
import test from "node:test";
import {
  addCalendarDays,
  dateTimeInTimeZoneToUtc,
  getBusinessDayRange,
  getDateInTimeZone,
} from "@/features/follow-ups/date.utils";
import {
  getCallOutcomeLeadStatus,
  getPartnerLeadTransitions,
  isValidPartnerLeadTransition,
} from "@/features/pipeline/pipeline.rules";

test("pipeline transitions prevent unverified demo, conversion, and reopening", () => {
  assert.equal(isValidPartnerLeadTransition("NEW", "CONTACTED"), true);
  assert.equal(isValidPartnerLeadTransition("NEW", "DEMO_SCHEDULED"), false);
  assert.equal(isValidPartnerLeadTransition("NEGOTIATION", "NEW"), false);
  assert.equal(
    isValidPartnerLeadTransition("CLOSED_LOST", "INTERESTED"),
    false,
  );
  assert.equal(
    isValidPartnerLeadTransition("NEGOTIATION", "CLOSED_WON"),
    false,
  );
  assert.deepEqual(getPartnerLeadTransitions("CLOSED_WON"), []);
});

test("call outcomes update only the supported lead stages", () => {
  assert.equal(
    getCallOutcomeLeadStatus("NEW", "CONNECTED", false),
    "CONTACTED",
  );
  assert.equal(getCallOutcomeLeadStatus("NEW", "NO_ANSWER", false), null);
  assert.equal(
    getCallOutcomeLeadStatus("CONTACTED", "DEMO_REQUESTED", false),
    "INTERESTED",
  );
  assert.equal(getCallOutcomeLeadStatus("NEW", "NOT_INTERESTED", false), null);
  assert.equal(
    getCallOutcomeLeadStatus("NEW", "NOT_INTERESTED", true),
    "CLOSED_LOST",
  );
  assert.equal(
    getCallOutcomeLeadStatus("CLOSED_LOST", "INTERESTED", false),
    null,
  );
});

test("follow-up dates convert from Asia/Kolkata to UTC and respect local days", () => {
  const scheduled = dateTimeInTimeZoneToUtc(
    "2026-12-13",
    "10:00",
    "Asia/Kolkata",
  );
  assert.equal(scheduled.toISOString(), "2026-12-13T04:30:00.000Z");
  assert.equal(getDateInTimeZone(scheduled, "Asia/Kolkata"), "2026-12-13");
  assert.deepEqual(getBusinessDayRange("2026-12-13", "Asia/Kolkata"), {
    start: new Date("2026-12-12T18:30:00.000Z"),
    end: new Date("2026-12-13T18:30:00.000Z"),
  });
  assert.equal(addCalendarDays("2026-12-31", 1), "2027-01-01");
  assert.throws(() =>
    dateTimeInTimeZoneToUtc("2026-02-31", "10:00", "Asia/Kolkata"),
  );
});
