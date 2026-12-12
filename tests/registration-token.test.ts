import assert from "node:assert/strict";
import test from "node:test";
import { publicRegistrationTokenSchema } from "../src/features/registrations/registration.validation";

test("public registration actions accept random tokens, not partner codes", () => {
  assert.equal(
    publicRegistrationTokenSchema.safeParse({
      token: "ARC-000125",
    }).success,
    false,
  );
  assert.equal(
    publicRegistrationTokenSchema.safeParse({
      token: "a".repeat(43),
    }).success,
    true,
  );
});
