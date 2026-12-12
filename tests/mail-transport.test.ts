import assert from "node:assert/strict";
import test from "node:test";
import nodemailer from "nodemailer";

test("the patched mail transport renders ordinary messages without external access", async () => {
  const transport = nodemailer.createTransport({
    jsonTransport: true,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  const result = await transport.sendMail({
    from: "portal@example.com",
    to: "partner@example.com",
    subject: "Portal notification",
    text: "Your portal notification is ready.",
  });

  assert.match(result.message.toString(), /Portal notification/);
  assert.ok(result.messageId);
});
