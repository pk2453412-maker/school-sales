import assert from "node:assert/strict";
import test from "node:test";
import {
  acceptInvitationSchema,
  loginSchema,
  resetPasswordSchema,
} from "../src/validations/auth";

test("login validation rejects malformed email and empty password", () => {
  const result = loginSchema.safeParse({
    email: "not-an-email",
    password: "",
    rememberMe: false,
  });
  assert.equal(result.success, false);
});

test("password reset requires a strong matching password", () => {
  const mismatch = resetPasswordSchema.safeParse({
    token: "a".repeat(32),
    password: "a-strong-password",
    confirmPassword: "different-password",
  });
  const tooShort = resetPasswordSchema.safeParse({
    token: "a".repeat(32),
    password: "short",
    confirmPassword: "short",
  });
  assert.equal(mismatch.success, false);
  assert.equal(tooShort.success, false);
});

test("invitation registration validates the token and matching passwords", () => {
  const result = acceptInvitationSchema.safeParse({
    token: "short",
    fullName: "Alex Partner",
    password: "long-secure-password",
    confirmPassword: "long-secure-password",
  });
  assert.equal(result.success, false);
});
