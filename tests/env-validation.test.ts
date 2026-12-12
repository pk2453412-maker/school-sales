import assert from "node:assert/strict";
import test from "node:test";
import { validateServerEnv } from "../src/lib/env";

test("empty optional email settings allow deployment without an email provider", () => {
  const result = validateServerEnv({
    DATABASE_URL: "postgresql://postgres:example@localhost:5432/arclivo_sales",
    AUTH_SECRET: "a".repeat(32),
    APP_BASE_URL: "http://localhost:3000",
    APP_NAME: "ArclivoLabs Sales",
    EMAIL_FROM: "",
    SMTP_HOST: "",
    SMTP_USER: "",
    SMTP_PASSWORD: "",
  });
  assert.equal(result.EMAIL_FROM, undefined);
  assert.equal(result.SMTP_HOST, undefined);
});

test("email delivery configuration requires sender and host together", () => {
  assert.throws(() =>
    validateServerEnv({
      DATABASE_URL:
        "postgresql://postgres:example@localhost:5432/arclivo_sales",
      AUTH_SECRET: "a".repeat(32),
      APP_BASE_URL: "http://localhost:3000",
      APP_NAME: "ArclivoLabs Sales",
      SMTP_HOST: "smtp.example.com",
    }),
  );
});

test("the documented placeholder cannot be used as an auth secret", () => {
  assert.throws(() =>
    validateServerEnv({
      DATABASE_URL: "postgresql://postgres:secret@localhost:5432/arclivo_sales",
      AUTH_SECRET: "REPLACE_WITH_SECURE_RANDOM_SECRET",
      APP_BASE_URL: "http://localhost:3000",
    }),
  );
});
