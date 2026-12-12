import "server-only";
import { redirect } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const getCurrentUser = cache(async function getCurrentUser() {
  const session = await auth();
  if (!session) return null;
  const sessionUser = session.user;

  if (
    !sessionUser?.id ||
    !session.authExpiresAt ||
    new Date(session.authExpiresAt) <= new Date()
  ) {
    return null;
  }

  const user = await db.user.findUnique({
    where: { id: sessionUser.id },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      role: true,
      status: true,
      passwordChangedAt: true,
      lastLoginAt: true,
      salesPartner: {
        select: {
          id: true,
          partnerCode: true,
          profileImage: true,
          city: true,
          district: true,
          state: true,
          commissionRate: true,
          joiningDate: true,
          onboardingCompletedAt: true,
          onboardingDismissedAt: true,
          termsAcceptedAt: true,
          marketingOptIn: true,
        },
      },
    },
  });

  if (!user) return null;
  if (
    user.passwordChangedAt &&
    typeof session.tokenIssuedAt === "number" &&
    session.tokenIssuedAt < user.passwordChangedAt.getTime()
  ) {
    return null;
  }

  return user;
});

export async function requireUser(role?: UserRole) {
  const user = await getCurrentUser();
  if (!user || user.status !== "ACTIVE") redirect("/login");
  if (role && user.role !== role) {
    redirect(user.role === "ADMIN" ? "/admin/dashboard" : "/partner/dashboard");
  }
  return user;
}

export async function requireAdmin() {
  return requireUser("ADMIN");
}
