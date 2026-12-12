import NextAuth, { getServerSession, type NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { AccountStatus, UserRole } from "@prisma/client";
import { argon2id, hash, verify } from "argon2";
import { createHmac, randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import { logEvent } from "@/lib/logger";

const env = getServerEnv();
process.env.NEXTAUTH_URL ??= env.APP_BASE_URL;

const credentialsSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
  rememberMe: z.enum(["true", "false"]).optional(),
});

const ATTEMPT_LIMIT = 5;
const WINDOW_MS = 15 * 60 * 1000;
const BLOCK_MS = 15 * 60 * 1000;
const dummyPasswordHash = hash(randomBytes(32).toString("base64url"), {
  type: argon2id,
});

function rateLimitKey(
  email: string,
  address: string,
  secret: string,
  scope = "login",
) {
  return createHmac("sha256", secret)
    .update(`${scope}:${email.toLowerCase()}:${address}`)
    .digest("hex");
}

async function recordFailedLogin(keyHash: string) {
  const now = new Date();
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${keyHash}))`;
    const current = await tx.loginRateLimit.findUnique({ where: { keyHash } });
    if (
      !current ||
      now.getTime() - current.windowStarted.getTime() > WINDOW_MS
    ) {
      await tx.loginRateLimit.upsert({
        where: { keyHash },
        create: { keyHash, attempts: 1, windowStarted: now },
        update: { attempts: 1, windowStarted: now, blockedUntil: null },
      });
      return;
    }

    const attempts = current.attempts + 1;
    await tx.loginRateLimit.update({
      where: { keyHash },
      data: {
        attempts,
        blockedUntil:
          attempts >= ATTEMPT_LIMIT ? new Date(now.getTime() + BLOCK_MS) : null,
      },
    });
  });
}

const isHttpsAuthOrigin = (() => {
  try {
    return (
      new URL(process.env.NEXTAUTH_URL ?? env.APP_BASE_URL).protocol ===
      "https:"
    );
  } catch {
    return process.env.NODE_ENV === "production";
  }
})();

export const authOptions: NextAuthOptions = {
  secret: env.AUTH_SECRET,
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
  pages: { signIn: "/login" },
  cookies: {
    sessionToken: {
      name: isHttpsAuthOrigin
        ? "__Secure-next-auth.session-token"
        : "next-auth.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: isHttpsAuthOrigin,
        maxAge: 60 * 60 * 24 * 30,
      },
    },
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        rememberMe: { label: "Keep me signed in", type: "text" },
      },
      async authorize(rawCredentials, request) {
        const parsed = credentialsSchema.safeParse(rawCredentials);
        if (!parsed.success) return null;

        const forwardedForValue = request.headers?.["x-forwarded-for"];
        const forwardedFor =
          typeof forwardedForValue === "string"
            ? forwardedForValue.split(",")[0]?.trim()
            : undefined;
        const realIpValue = request.headers?.["x-real-ip"];
        const address =
          forwardedFor ??
          (typeof realIpValue === "string" ? realIpValue : "unknown");
        const keyHash = rateLimitKey(
          parsed.data.email,
          address,
          env.AUTH_SECRET,
        );
        const now = new Date();
        const limit = await db.loginRateLimit.findUnique({
          where: { keyHash },
        });
        if (limit?.blockedUntil && limit.blockedUntil > now) {
          logEvent("warn", "auth.login_rate_limited", {
            emailDomain: parsed.data.email.split("@")[1] ?? "unknown",
          });
          return null;
        }

        const user = await db.user.findUnique({
          where: { email: parsed.data.email.toLowerCase() },
          select: {
            id: true,
            fullName: true,
            email: true,
            passwordHash: true,
            role: true,
            status: true,
          },
        });
        const passwordValid = await verify(
          user?.passwordHash ?? (await dummyPasswordHash),
          parsed.data.password,
        );
        if (!user || !passwordValid || user.status !== AccountStatus.ACTIVE) {
          await recordFailedLogin(keyHash);
          await db.activityLog.create({
            data: {
              userId: user?.id,
              action: "AUTH_LOGIN_FAILED",
              metadata: {
                reason:
                  !user || !passwordValid
                    ? "invalid_credentials"
                    : "inactive_account",
              },
            },
          });
          logEvent("warn", "auth.login_failed", {
            userId: user?.id ?? null,
            reason:
              !user || !passwordValid
                ? "invalid_credentials"
                : "inactive_account",
          });
          return null;
        }

        await db.$transaction([
          db.user.update({
            where: { id: user.id },
            data: { lastLoginAt: now },
          }),
          db.loginRateLimit.deleteMany({ where: { keyHash } }),
          db.activityLog.create({
            data: { userId: user.id, action: "AUTH_LOGIN_SUCCEEDED" },
          }),
        ]);
        logEvent("info", "auth.login_succeeded", {
          userId: user.id,
          role: user.role,
        });

        return {
          id: user.id,
          name: user.fullName,
          email: user.email,
          role: user.role,
          rememberMe: parsed.data.rememberMe === "true",
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const issuedAt = Date.now();
        token.id = user.id;
        token.role = user.role;
        token.tokenIssuedAt = issuedAt;
        token.sessionExpiresAt =
          issuedAt + (user.rememberMe ? 30 * 24 : 8) * 60 * 60 * 1000;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        if (typeof token.id === "string") session.user.id = token.id;
        if (
          token.role === UserRole.ADMIN ||
          token.role === UserRole.SALES_PARTNER
        ) {
          session.user.role = token.role;
        }
      }
      if (token.sessionExpiresAt) {
        session.authExpiresAt = new Date(token.sessionExpiresAt).toISOString();
      }
      if (typeof token.tokenIssuedAt === "number") {
        session.tokenIssuedAt = token.tokenIssuedAt;
      }
      return session;
    },
  },
  events: {
    async signOut(message) {
      if (
        "token" in message &&
        message.token &&
        typeof message.token.id === "string"
      ) {
        await db.activityLog.create({
          data: { userId: message.token.id, action: "AUTH_LOGOUT" },
        });
        logEvent("info", "auth.logout", { userId: message.token.id });
      }
    },
  },
};

const handler = NextAuth(authOptions);
export const auth = () => getServerSession(authOptions);
export const handlers = { GET: handler, POST: handler };
