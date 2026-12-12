import nodemailer from "nodemailer";
import { getServerEnv } from "@/lib/env";
import { logEvent } from "@/lib/logger";

export type EmailDeliveryOutcome = {
  delivered: boolean;
  providerReference?: string;
  errorSummary?: string;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function isMailConfigured(): boolean {
  try {
    const env = getServerEnv();
    return Boolean(env.SMTP_HOST && env.EMAIL_FROM);
  } catch {
    return false;
  }
}

function buildEmailHtml(input: {
  title: string;
  bodyParagraphs: string[];
  actionLabel?: string;
  actionUrl?: string;
  footerNote?: string;
}) {
  const paragraphsHtml = input.bodyParagraphs
    .map(
      (p) =>
        `<p style="margin:0 0 14px;color:#334155;font-size:15px;line-height:1.6;">${escapeHtml(p)}</p>`,
    )
    .join("");
  const buttonHtml =
    input.actionLabel && input.actionUrl
      ? `<p style="margin:22px 0;"><a href="${escapeHtml(input.actionUrl)}" style="display:inline-block;background:#2563EB;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:12px 20px;border-radius:8px;">${escapeHtml(input.actionLabel)}</a></p>`
      : "";
  const footer =
    input.footerNote ??
    "ArclivoLabs Sales Partner Portal · Do not reply with passwords, OTPs, or banking credentials.";

  return `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="padding:20px 24px;border-bottom:1px solid #E2E8F0;">
        <strong style="font-size:16px;color:#2563EB;">ArclivoLabs Sales</strong>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;">
        <h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:#0F172A;">${escapeHtml(input.title)}</h1>
        ${paragraphsHtml}
        ${buttonHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:16px 24px;background:#F8FAFC;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B;">
        ${escapeHtml(footer)}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendTransactionalEmail(input: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<EmailDeliveryOutcome> {
  const env = getServerEnv();
  if (!env.SMTP_HOST || !env.EMAIL_FROM) {
    return {
      delivered: false,
      errorSummary: "SMTP_HOST and EMAIL_FROM are not configured.",
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      disableFileAccess: true,
      disableUrlAccess: true,
      auth: env.SMTP_USER
        ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD }
        : undefined,
    });

    const info = await transporter.sendMail({
      from: env.EMAIL_FROM,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });
    return {
      delivered: true,
      providerReference: info.messageId || undefined,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Email transport failed.";
    logEvent("error", "mail.send_failed", {
      subject: input.subject,
      error: message,
    });
    return {
      delivered: false,
      errorSummary: message.slice(0, 500),
    };
  }
}

export async function sendPasswordResetEmail(to: string, token: string) {
  const env = getServerEnv();
  const resetUrl = `${env.APP_BASE_URL}/reset-password?token=${encodeURIComponent(token)}`;
  const outcome = await sendTransactionalEmail({
    to,
    subject: "Reset your ArclivoLabs Sales password",
    text: `Use this one-time link to reset your password: ${resetUrl}\n\nThis link expires in 30 minutes. If you did not request it, you can ignore this email.`,
    html: buildEmailHtml({
      title: "Reset your password",
      bodyParagraphs: [
        "We received a request to reset your ArclivoLabs Sales account password.",
        "This one-time link expires in 30 minutes. If you did not request this reset, you can safely ignore this message.",
      ],
      actionLabel: "Reset password",
      actionUrl: resetUrl,
    }),
  });
  return outcome.delivered;
}

export async function sendPartnerInvitationEmail(input: {
  to: string;
  inviteUrl: string;
  recipientName?: string;
}): Promise<EmailDeliveryOutcome> {
  const greeting = input.recipientName
    ? `Hello ${input.recipientName},`
    : "Hello,";
  return sendTransactionalEmail({
    to: input.to,
    subject: "Invitation to ArclivoLabs Sales Partner Portal",
    text: `${greeting}\n\nYou have been invited to join the ArclivoLabs Sales Partner Portal. Complete your registration using this single-use link (valid for 7 days):\n${input.inviteUrl}\n`,
    html: buildEmailHtml({
      title: "You are invited to ArclivoLabs Sales",
      bodyParagraphs: [
        greeting,
        "An administrator has created a single-use invitation for your ArclivoLabs School ERP Sales Partner account.",
        "Use the button below within 7 days to set your password and activate your workspace.",
      ],
      actionLabel: "Accept invitation",
      actionUrl: input.inviteUrl,
    }),
  });
}

export async function sendPortalNotificationEmail(input: {
  to: string;
  title: string;
  message: string;
  actionUrl?: string;
}): Promise<EmailDeliveryOutcome> {
  const env = getServerEnv();
  const resolvedUrl = input.actionUrl
    ? new URL(input.actionUrl, env.APP_BASE_URL).href
    : undefined;
  return sendTransactionalEmail({
    to: input.to,
    subject: `${env.APP_NAME}: ${input.title}`,
    text: resolvedUrl
      ? `${input.title}\n\n${input.message}\n\nOpen portal: ${resolvedUrl}`
      : `${input.title}\n\n${input.message}`,
    html: buildEmailHtml({
      title: input.title,
      bodyParagraphs: [input.message],
      actionLabel: resolvedUrl ? "Open in portal" : undefined,
      actionUrl: resolvedUrl,
    }),
  });
}
