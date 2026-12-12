"use server";

import { argon2id, hash, verify } from "argon2";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { AccountStatus, UserRole } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  acceptInvitationSchema,
  changePasswordSchema,
  resetPasswordSchema,
} from "@/validations/auth";
import { db } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import { logEvent } from "@/lib/logger";
import { requireAdmin, requireUser } from "@/lib/permissions";
import { ensurePartnerReferralLink } from "@/features/referrals/services/referral.service";
import {
  isMailConfigured,
  sendPartnerInvitationEmail,
  sendPasswordResetEmail,
  sendPortalNotificationEmail,
} from "@/features/auth/mail";

function tokenDigest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

const emailSchema = z.string().trim().email().max(254);
const RESET_THROTTLE_MS = 60 * 1000;

async function allowResetRequest(email: string) {
  const secret = getServerEnv().AUTH_SECRET;
  const keyHash = createHmac("sha256", secret)
    .update(`password-reset:${email.toLowerCase()}`)
    .digest("hex");
  const now = new Date();

  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${keyHash}))`;
    const previous = await tx.loginRateLimit.findUnique({ where: { keyHash } });
    if (
      previous &&
      now.getTime() - previous.updatedAt.getTime() < RESET_THROTTLE_MS
    ) {
      return false;
    }
    await tx.loginRateLimit.upsert({
      where: { keyHash },
      create: { keyHash, attempts: 1, windowStarted: now },
      update: {
        attempts: { increment: 1 },
        windowStarted: now,
        blockedUntil: null,
      },
    });
    return true;
  });
}

export async function requestPasswordReset(
  _previousState: unknown,
  formData: FormData,
) {
  const parsedEmail = emailSchema.safeParse(formData.get("email"));
  if (!parsedEmail.success) return { error: "Enter a valid email address." };

  try {
    if (!isMailConfigured()) {
      return {
        error:
          "Password reset email is not configured. Contact your administrator.",
      };
    }
    if (!(await allowResetRequest(parsedEmail.data))) {
      return {
        success:
          "If an active account uses that email, a reset link has been sent.",
      };
    }

    const user = await db.user.findUnique({
      where: { email: parsedEmail.data.toLowerCase() },
      select: { id: true, email: true, status: true },
    });
    if (user && user.status === AccountStatus.ACTIVE) {
      const token = randomBytes(32).toString("base64url");
      const tokenHash = tokenDigest(token);
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
      await db.$transaction([
        db.passwordResetToken.updateMany({
          where: { userId: user.id, usedAt: null },
          data: { usedAt: new Date() },
        }),
        db.passwordResetToken.create({
          data: { userId: user.id, tokenHash, expiresAt },
        }),
      ]);
      const sent = await sendPasswordResetEmail(user.email, token);
      if (!sent) {
        await db.passwordResetToken.update({
          where: { tokenHash },
          data: { usedAt: new Date() },
        });
        return {
          error:
            "Password reset email is not configured. Contact your administrator.",
        };
      }
      await db.activityLog.create({
        data: { userId: user.id, action: "AUTH_PASSWORD_RESET_REQUESTED" },
      });
      logEvent("info", "auth.password_reset_requested", { userId: user.id });
    }
    return {
      success:
        "If an active account uses that email, a reset link has been sent.",
    };
  } catch (error) {
    logEvent("error", "auth.password_reset_request_failed", { error });
    return {
      error:
        "Unable to send a password reset email right now. Please try again later.",
    };
  }
}

export async function resetPassword(
  _previousState: unknown,
  formData: FormData,
) {
  const parsed = resetPasswordSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message ?? "Check your details." };

  const tokenHash = tokenDigest(parsed.data.token);
  const token = await db.passwordResetToken.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      usedAt: true,
      user: { select: { email: true } },
    },
  });
  if (!token || token.usedAt || token.expiresAt <= new Date()) {
    return { error: "This password reset link is invalid or has expired." };
  }

  const passwordHash = await hash(parsed.data.password, { type: argon2id });
  const now = new Date();
  const passwordUpdated = await db.$transaction(async (tx) => {
    const claimed = await tx.passwordResetToken.updateMany({
      where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) return false;

    await tx.user.update({
      where: { id: token.userId },
      data: { passwordHash, passwordChangedAt: now },
    });
    await tx.passwordResetToken.updateMany({
      where: { userId: token.userId, id: { not: token.id }, usedAt: null },
      data: { usedAt: now },
    });
    await tx.activityLog.create({
      data: { userId: token.userId, action: "AUTH_PASSWORD_RESET_COMPLETED" },
    });
    return true;
  });
  if (!passwordUpdated)
    return { error: "This password reset link is invalid or has expired." };
  logEvent("info", "auth.password_reset_completed", { userId: token.userId });
  if (isMailConfigured()) {
    await sendPortalNotificationEmail({
      to: token.user.email,
      title: "Password updated",
      message:
        "Your ArclivoLabs Sales account password was changed. Earlier sessions have been signed out.",
    });
  }
  redirect("/login?passwordReset=1");
}

export async function changePasswordAction(
  _previousState: unknown,
  formData: FormData,
) {
  const sessionUser = await requireUser();
  const parsed = changePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check your passwords.",
    };
  }

  const user = await db.user.findUnique({
    where: { id: sessionUser.id },
    select: { id: true, email: true, passwordHash: true, status: true },
  });
  if (!user || user.status !== AccountStatus.ACTIVE) {
    return { error: "Account is unavailable." };
  }

  const matches = await verify(user.passwordHash, parsed.data.currentPassword);
  if (!matches) {
    return { error: "Current password is incorrect." };
  }

  const now = new Date();
  const newHash = await hash(parsed.data.newPassword, { type: argon2id });
  await db.$transaction([
    db.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash, passwordChangedAt: now },
    }),
    db.activityLog.create({
      data: { userId: user.id, action: "AUTH_PASSWORD_CHANGED" },
    }),
  ]);
  logEvent("info", "auth.password_changed", { userId: user.id });
  if (isMailConfigured()) {
    await sendPortalNotificationEmail({
      to: user.email,
      title: "Account password changed",
      message:
        "Your ArclivoLabs Sales password was changed. Please sign in again on any other devices.",
    });
  }
  redirect("/login?passwordReset=1");
}

async function issuePartnerInvitation(email: string, invitedBy: string) {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  await db.$transaction(async (tx) => {
    await tx.partnerInvitation.updateMany({
      where: { email, usedAt: null },
      data: { usedAt: now },
    });
    await tx.partnerInvitation.create({
      data: {
        email,
        tokenHash: tokenDigest(token),
        expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
        invitedBy,
      },
    });
    await tx.activityLog.create({
      data: {
        userId: invitedBy,
        action: "AUTH_PARTNER_INVITATION_CREATED",
        entityType: "PartnerInvitation",
        metadata: { email },
      },
    });
  });
  logEvent("info", "auth.partner_invitation_created", { invitedBy });
  return token;
}

export async function createPartnerInvitation(emailInput: string) {
  const admin = await requireAdmin();
  const email = emailSchema.parse(emailInput).toLowerCase();
  const existingUser = await db.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existingUser)
    throw new Error("An account already exists for this email.");

  return issuePartnerInvitation(email, admin.id);
}

export async function createPartnerInvitationAction(
  _previousState: unknown,
  formData: FormData,
) {
  const parsedEmail = emailSchema.safeParse(formData.get("email"));
  if (!parsedEmail.success) return { error: "Enter a valid email address." };
  const admin = await requireAdmin();
  const email = parsedEmail.data.toLowerCase();
  const sendEmailFlag = formData.get("sendEmail") === "on";
  const recipientNameRaw = String(formData.get("recipientName") ?? "").trim();

  const existingUser = await db.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existingUser)
    return { error: "An account already exists for this email." };

  const token = await issuePartnerInvitation(email, admin.id);
  const baseUrl = getServerEnv().APP_BASE_URL;
  const inviteUrl = `${baseUrl}/invite/${encodeURIComponent(token)}`;

  let emailStatus: "sent" | "not_configured" | "failed" | "skipped" = "skipped";
  let emailError: string | undefined;
  if (sendEmailFlag) {
    if (!isMailConfigured()) {
      emailStatus = "not_configured";
    } else {
      const outcome = await sendPartnerInvitationEmail({
        to: email,
        inviteUrl,
        recipientName: recipientNameRaw || undefined,
      });
      emailStatus = outcome.delivered ? "sent" : "failed";
      emailError = outcome.errorSummary;
    }
  }

  revalidatePath("/admin/partners");
  revalidatePath("/admin/dashboard");
  return { inviteUrl, emailStatus, emailError };
}

export async function acceptPartnerInvitation(
  _previousState: unknown,
  formData: FormData,
) {
  const parsed = acceptInvitationSchema.safeParse({
    token: formData.get("token"),
    fullName: formData.get("fullName"),
    phone: formData.get("phone") || undefined,
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message ?? "Check your details." };

  const tokenHash = tokenDigest(parsed.data.token);
  const invitation = await db.partnerInvitation.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      email: true,
      expiresAt: true,
      usedAt: true,
      invitedBy: true,
    },
  });
  const now = new Date();
  if (!invitation || invitation.usedAt || invitation.expiresAt <= now) {
    return { error: "This invitation is invalid or has expired." };
  }

  const passwordHash = await hash(parsed.data.password, { type: argon2id });
  try {
    await db.$transaction(async (tx) => {
      const claimed = await tx.partnerInvitation.updateMany({
        where: { id: invitation.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (claimed.count !== 1)
        throw new Error("Invitation is no longer available.");

      const user = await tx.user.create({
        data: {
          fullName: parsed.data.fullName,
          email: invitation.email,
          phone: parsed.data.phone,
          passwordHash,
          role: UserRole.SALES_PARTNER,
          status: AccountStatus.ACTIVE,
        },
        select: { id: true },
      });
      const partner = await tx.salesPartner.create({
        data: {
          userId: user.id,
          partnerCode: `AL-${randomBytes(6).toString("hex").toUpperCase()}`,
        },
        select: { id: true },
      });
      await ensurePartnerReferralLink(tx, partner.id);
      await tx.activityLog.create({
        data: {
          userId: user.id,
          action: "AUTH_PARTNER_INVITATION_ACCEPTED",
          entityType: "PartnerInvitation",
          entityId: invitation.id,
          metadata: { invitedBy: invitation.invitedBy },
        },
      });
    });
    logEvent("info", "auth.partner_invitation_accepted", {
      invitationId: invitation.id,
    });
  } catch (error) {
    logEvent("error", "auth.partner_invitation_accept_failed", { error });
    return {
      error:
        "Unable to create the account. The invitation may already have been used.",
    };
  }

  revalidatePath("/login");
  redirect("/login?invitationAccepted=1");
}
