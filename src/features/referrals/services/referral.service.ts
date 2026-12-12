import "server-only";

import { createHmac, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import { requireUser } from "@/lib/permissions";
import { getQuotationSettings } from "@/features/pricing/pricing.service";

const PERMANENT_REFERRAL_CAMPAIGN = "Permanent partner referral";

export async function ensurePartnerReferralLink(
  tx: Prisma.TransactionClient,
  partnerId: string,
) {
  const existing = await tx.referralLink.findFirst({
    where: { partnerId, campaignName: PERMANENT_REFERRAL_CAMPAIGN },
    orderBy: { createdAt: "asc" },
    select: { id: true, referralCode: true, isActive: true, expiresAt: true },
  });
  if (existing) return existing;

  const partner = await tx.salesPartner.findFirst({
    where: { id: partnerId, user: { status: "ACTIVE" } },
    select: { id: true },
  });
  if (!partner) return null;

  const sequence = await tx.$queryRaw<{ value: bigint }[]>`
    SELECT nextval('referral_code_seq') AS value
  `;
  const value = sequence[0]?.value;
  if (value === undefined) {
    throw new Error("Referral code sequence returned no value.");
  }
  return tx.referralLink.create({
    data: {
      partnerId,
      referralCode: `ARC-${value.toString().padStart(6, "0")}`,
      campaignName: PERMANENT_REFERRAL_CAMPAIGN,
    },
    select: { id: true, referralCode: true, isActive: true, expiresAt: true },
  });
}

export async function getOrCreatePartnerReferralLink(partnerId: string) {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${partnerId}))`;
    return ensurePartnerReferralLink(tx, partnerId);
  });
}

export async function getActiveReferralLink(referralCode: string) {
  const now = new Date();
  return db.referralLink.findFirst({
    where: {
      referralCode,
      isActive: true,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      partner: { user: { status: "ACTIVE" } },
    },
    select: {
      id: true,
      referralCode: true,
      partnerId: true,
      partner: {
        select: { id: true, user: { select: { fullName: true } } },
      },
    },
  });
}

export async function getPublicReferralLandingData(referralCode: string) {
  const referral = await getActiveReferralLink(referralCode);
  if (!referral) return null;
  const settings = await getQuotationSettings();
  const publicDemoSetting = await db.systemSetting.findUnique({
    where: { key: "demo.isolationAcknowledged" },
    select: { value: true },
  });
  const demoEnvironments =
    publicDemoSetting?.value === true
      ? await db.demoEnvironment.findMany({
          where: { isActive: true },
          select: { name: true, description: true },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        })
      : [];
  const now = new Date();
  const plans = await db.pricingPlan.findMany({
    where: {
      isActive: true,
      versions: {
        some: {
          effectiveFrom: { lte: now },
          OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }],
        },
      },
    },
    select: {
      versions: {
        where: {
          effectiveFrom: { lte: now },
          OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }],
        },
        orderBy: { effectiveFrom: "desc" },
        take: 1,
        select: {
          features: {
            where: { isIncluded: true },
            select: { featureName: true, description: true },
            orderBy: [{ sortOrder: "asc" }, { featureName: "asc" }],
          },
        },
      },
    },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  const approvedFeatures = Array.from(
    new Map(
      plans.flatMap((plan) =>
        (plan.versions[0]?.features ?? []).map((feature) => [
          feature.featureName.toLowerCase(),
          { name: feature.featureName, description: feature.description },
        ]),
      ),
    ).values(),
  ).slice(0, 12);
  return {
    referralCode: referral.referralCode,
    companyName: settings.companyName,
    companyAddress: settings.companyAddress,
    companyPhone: settings.companyPhone,
    companyEmail: settings.companyEmail,
    companyWebsite: settings.companyWebsite,
    demoEnvironments,
    approvedFeatures,
  };
}

export async function recordReferralVisit(referralCode: string) {
  const referral = await getActiveReferralLink(referralCode);
  if (!referral) return;

  const jar = await cookies();
  const cookieName = "arclivo_referral_session";
  let sessionIdentifier = jar.get(cookieName)?.value;
  if (!sessionIdentifier || !/^[a-f0-9-]{36}$/i.test(sessionIdentifier)) {
    sessionIdentifier = randomUUID();
    jar.set(cookieName, sessionIdentifier, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  const { AUTH_SECRET } = getServerEnv();
  const anonymousSessionIdentifier = createHmac("sha256", AUTH_SECRET)
    .update(sessionIdentifier)
    .digest("hex");

  await db.referralVisit.upsert({
    where: {
      referralLinkId_anonymousSessionIdentifier: {
        referralLinkId: referral.id,
        anonymousSessionIdentifier,
      },
    },
    create: {
      referralLinkId: referral.id,
      anonymousSessionIdentifier,
    },
    update: {},
  });
}

export async function getPartnerReferralDashboard() {
  const user = await requireUser("SALES_PARTNER");
  const partnerId = user.salesPartner?.id;
  if (!partnerId) return null;
  const referralLink = await getOrCreatePartnerReferralLink(partnerId);
  if (!referralLink) return null;

  const [visits, registrationCounts, verifiedClients, recentRegistrations] =
    await Promise.all([
      db.referralVisit.count({ where: { referralLinkId: referralLink.id } }),
      db.schoolRegistration.groupBy({
        by: ["status"],
        where: { referralLinkId: referralLink.id },
        _count: { _all: true },
      }),
      db.schoolClient.count({
        where: {
          salesPartnerId: partnerId,
          registration: { referralLinkId: referralLink.id },
        },
      }),
      db.schoolRegistration.findMany({
        where: { referralLinkId: referralLink.id },
        select: {
          registrationCode: true,
          schoolName: true,
          city: true,
          status: true,
          submittedAt: true,
        },
        orderBy: { submittedAt: "desc" },
        take: 10,
      }),
    ]);

  const counts = Object.fromEntries(
    registrationCounts.map((entry) => [entry.status, entry._count._all]),
  );
  const { APP_BASE_URL } = getServerEnv();
  return {
    referralCode: referralLink.referralCode,
    referralUrl: new URL(`/r/${referralLink.referralCode}`, APP_BASE_URL).href,
    isActive: referralLink.isActive,
    expiresAt: referralLink.expiresAt,
    visits,
    enquiries: await db.schoolLead.count({
      where: {
        source: "REFERRAL",
        assignedPartnerId: partnerId,
        archivedAt: null,
        activities: {
          some: {
            activityType: "REFERRAL_ENQUIRY",
            metadata: {
              path: ["referralCode"],
              equals: referralLink.referralCode,
            },
          },
        },
      },
    }),
    registrationsSubmitted:
      (counts.SUBMITTED ?? 0) +
      (counts.UNDER_REVIEW ?? 0) +
      (counts.CHANGES_REQUESTED ?? 0) +
      (counts.APPROVED ?? 0),
    registrationsApproved: counts.APPROVED ?? 0,
    verifiedClients,
    recentRegistrations,
  };
}

export async function getPartnerReferralHistory() {
  const user = await requireUser("SALES_PARTNER");
  const partnerId = user.salesPartner?.id;
  if (!partnerId) return null;
  const link = await db.referralLink.findFirst({
    where: {
      partnerId,
      campaignName: PERMANENT_REFERRAL_CAMPAIGN,
    },
    select: { id: true },
  });
  if (!link) return { registrations: [], visits: 0 };
  const [registrations, visits] = await Promise.all([
    db.schoolRegistration.findMany({
      where: { referralLinkId: link.id },
      select: {
        registrationCode: true,
        schoolName: true,
        city: true,
        status: true,
        submittedAt: true,
      },
      orderBy: { submittedAt: "desc" },
      take: 100,
    }),
    db.referralVisit.count({ where: { referralLinkId: link.id } }),
  ]);
  return { registrations, visits };
}

export async function getAdminReferralLinks() {
  return db.referralLink.findMany({
    select: {
      id: true,
      referralCode: true,
      campaignName: true,
      isActive: true,
      expiresAt: true,
      createdAt: true,
      partner: {
        select: {
          partnerCode: true,
          user: { select: { id: true, fullName: true, status: true } },
        },
      },
      _count: { select: { visits: true, registrations: true } },
    },
    orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
    take: 200,
  });
}

export async function updateAdminReferralLink(
  linkId: string,
  isActive: boolean,
  reason: string,
  adminId: string,
) {
  return db.$transaction(async (tx) => {
    const link = await tx.referralLink.findUnique({
      where: { id: linkId },
      select: {
        id: true,
        referralCode: true,
        isActive: true,
        expiresAt: true,
        partnerId: true,
        partner: { select: { user: { select: { status: true } } } },
      },
    });
    if (!link) return { kind: "not_found" as const };
    if (
      isActive &&
      (link.partner.user.status !== "ACTIVE" ||
        (link.expiresAt !== null && link.expiresAt <= new Date()))
    ) {
      return { kind: "partner_unavailable" as const };
    }
    if (link.isActive === isActive) return { kind: "unchanged" as const };
    await tx.referralLink.update({
      where: { id: link.id },
      data: { isActive, updatedAt: new Date() },
    });
    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: isActive
          ? "REFERRAL_LINK_ACTIVATED"
          : "REFERRAL_LINK_DEACTIVATED",
        entityType: "ReferralLink",
        entityId: link.id,
        metadata: {
          referralCode: link.referralCode,
          partnerId: link.partnerId,
          reason,
        },
      },
    });
    return { kind: "success" as const };
  });
}
