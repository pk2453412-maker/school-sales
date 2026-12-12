import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import { leadFormSchema } from "@/features/leads/lead.validation";
import {
  getLeadIdentity,
  findLeadDuplicates,
} from "@/features/leads/services/duplicate.service";
import { recordLeadActivity } from "@/features/leads/services/activity.service";
import {
  getConfiguredOwnershipDays,
  ownershipExpiry,
  recordOwnershipChange,
} from "@/features/leads/services/ownership.service";
import {
  dispatchNotification,
  notifyActiveAdmins,
} from "@/features/notifications/notification.service";
import type { SchoolRegistrationDetails } from "./registration.validation";
import { schoolRegistrationDetailsSchema } from "./registration.validation";

const PRIVACY_NOTICE_VERSION = "school-registration-v1";
const REGISTRATION_LINK_DAYS = 7;
const STATUS_LINK_DAYS = 90;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function registrationCode(value: bigint, now: Date) {
  return `REG-${now.getUTCFullYear()}-${value.toString().padStart(6, "0")}`;
}

function statusFromAttribution(conflict: boolean) {
  return conflict ? "UNDER_REVIEW" : "SUBMITTED";
}

async function createToken(
  tx: Prisma.TransactionClient,
  registrationId: string,
  purpose: "REGISTRATION" | "STATUS",
  createdById: string | null,
  days: number,
) {
  const token = randomBytes(32).toString("base64url");
  await tx.registrationToken.create({
    data: {
      registrationId,
      tokenHash: hashToken(token),
      purpose,
      expiresAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000),
      createdById,
    },
  });
  return token;
}

function publicUrl(path: string) {
  return new URL(path, getServerEnv().APP_BASE_URL).href;
}

export async function getPublicRegistrationContext(token: string) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  const record = await db.registrationToken.findFirst({
    where: {
      tokenHash: hashToken(token),
      purpose: "REGISTRATION",
      usedAt: null,
      revokedAt: null,
      expiresAt: { gt: new Date() },
      registration: { status: "DRAFT" },
    },
    select: {
      registration: {
        select: {
          schoolName: true,
          contactPersonName: true,
          primaryPhone: true,
          email: true,
          website: true,
          city: true,
          state: true,
          district: true,
          address: true,
          pinCode: true,
          studentCount: true,
          udiseCode: true,
          existingSoftware: true,
          requirements: true,
        },
      },
    },
  });
  if (!record) return null;
  return {
    kind: "registration" as const,
    ...record.registration,
  };
}

async function getReferralAttributionWindowDays(tx: Prisma.TransactionClient) {
  const setting = await tx.systemSetting.findUnique({
    where: { key: "referral.attributionWindowDays" },
    select: { value: true },
  });
  const value = setting?.value;
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 365
    ? value
    : 30;
}

export async function createPublicReferralRegistrationLink(
  referralCode: string,
) {
  if (!/^ARC-\d{6}$/.test(referralCode)) {
    return { kind: "invalid_referral" as const };
  }
  const now = new Date();
  return db.$transaction(async (tx) => {
    const referral = await tx.referralLink.findFirst({
      where: {
        referralCode,
        isActive: true,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        partner: { user: { status: "ACTIVE" } },
      },
      select: { id: true, partnerId: true },
    });
    if (!referral) return { kind: "inactive_referral" as const };
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${referral.id}))`;
    const stillActive = await tx.referralLink.findFirst({
      where: {
        id: referral.id,
        isActive: true,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        partner: { user: { status: "ACTIVE" } },
      },
      select: { id: true },
    });
    if (!stillActive) return { kind: "inactive_referral" as const };
    const sequence = await tx.$queryRaw<{ value: bigint }[]>`
      SELECT nextval('school_registration_code_seq') AS value
    `;
    const value = sequence[0]?.value;
    if (value === undefined) {
      throw new Error("School registration code sequence returned no value.");
    }
    const registration = await tx.schoolRegistration.create({
      data: {
        registrationCode: registrationCode(value, now),
        attributedPartnerId: referral.partnerId,
        referralLinkId: referral.id,
        schoolName: "",
        contactPersonName: "",
        primaryPhone: "",
        city: "",
        privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
        status: "DRAFT",
        attributions: {
          create: {
            referralLinkId: referral.id,
            attributedPartnerId: referral.partnerId,
            attributionType: "REFERRAL_LINK",
            attributionStatus: "PENDING",
            attributedAt: now,
          },
        },
      },
      select: { id: true },
    });
    const windowDays = await getReferralAttributionWindowDays(tx);
    const rawToken = await createToken(
      tx,
      registration.id,
      "REGISTRATION",
      null,
      windowDays,
    );
    return {
      kind: "success" as const,
      url: publicUrl(`/school/register/${rawToken}`),
      expiresAt: new Date(now.getTime() + windowDays * 86400000),
    };
  });
}

async function createReferralLeadIfNew(
  tx: Prisma.TransactionClient,
  details: SchoolRegistrationDetails,
  partner: { id: string; userId: string },
  now: Date,
) {
  const parsed = leadFormSchema.parse({
    schoolName: details.schoolName,
    primaryPhone: details.primaryPhone,
    city: details.city,
    contactPersonName: details.contactPersonName,
    contactPersonRole: details.contactPersonRole,
    email: details.email,
    website: details.website,
    state: details.state,
    district: details.district,
    address: details.address,
    pinCode: details.pinCode,
    udiseCode: details.udiseCode,
    studentCount:
      details.studentCount === undefined
        ? undefined
        : String(details.studentCount),
    existingSoftware: details.existingSoftware,
    requirements: details.requirements,
    priority: "MEDIUM",
  });
  const identity = getLeadIdentity(parsed);
  const lockKeys = [
    `school:${identity.normalizedSchoolName}|${identity.normalizedCity}`,
    `phone:${identity.normalizedPhone}`,
    ...(identity.udiseCode ? [`udise:${identity.udiseCode}`] : []),
    ...(details.email ? [`email:${details.email.trim().toLowerCase()}`] : []),
  ].sort();
  for (const key of lockKeys) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
  }

  const existingRegistration = await tx.schoolRegistration.findFirst({
    where: {
      status: { notIn: ["REJECTED", "CANCELLED"] },
      OR: [
        { primaryPhone: details.primaryPhone },
        ...(details.email
          ? [{ email: { equals: details.email, mode: "insensitive" as const } }]
          : []),
        {
          schoolName: { equals: details.schoolName, mode: "insensitive" },
          city: { equals: details.city, mode: "insensitive" },
        },
      ],
    },
    select: { id: true },
  });
  if (existingRegistration) return { kind: "duplicate" as const };

  const duplicateResult = await findLeadDuplicates(tx, identity, partner.id);
  const matchingConditions: Prisma.SchoolLeadWhereInput[] = [
    {
      normalizedSchoolName: identity.normalizedSchoolName,
      normalizedCity: identity.normalizedCity,
    },
    { normalizedPhone: identity.normalizedPhone },
    ...(identity.udiseCode ? [{ udiseCode: identity.udiseCode }] : []),
    ...(identity.normalizedAddress
      ? [
          {
            normalizedSchoolName: identity.normalizedSchoolName,
            normalizedCity: identity.normalizedCity,
            normalizedAddress: identity.normalizedAddress,
          },
        ]
      : []),
  ];
  const existingLead = await tx.schoolLead.findFirst({
    where: { OR: matchingConditions, archivedAt: null },
    select: {
      id: true,
      source: true,
      assignedPartnerId: true,
    },
    orderBy: { createdAt: "desc" },
  });

  if (duplicateResult.kind !== "none" || existingLead) {
    if (!existingLead) return { kind: "attribution_conflict" as const };
    const ownedByReferrer = existingLead.assignedPartnerId === partner.id;
    return {
      kind: "existing" as const,
      leadId: existingLead.id,
      attributionType:
        existingLead.source === "COMPANY_ASSIGNED"
          ? ("COMPANY_ASSIGNED" as const)
          : ("EXISTING_LEAD" as const),
      attributionStatus: ownedByReferrer
        ? ("CONFIRMED" as const)
        : ("CONFLICT" as const),
    };
  }

  const leadCodeRows = await tx.$queryRaw<{ value: bigint }[]>`
    SELECT nextval('school_lead_code_seq') AS value
  `;
  const leadNumber = leadCodeRows[0]?.value;
  if (leadNumber === undefined) {
    throw new Error("School lead code sequence returned no value.");
  }
  const ownershipDays = await getConfiguredOwnershipDays(tx);
  const lead = await tx.schoolLead.create({
    data: {
      leadCode: `LEAD-${leadNumber.toString().padStart(6, "0")}`,
      schoolName: parsed.schoolName,
      normalizedSchoolName: identity.normalizedSchoolName,
      schoolType: undefined,
      primaryPhone: identity.primaryPhone,
      normalizedPhone: identity.normalizedPhone,
      contactPersonName: parsed.contactPersonName,
      contactPersonRole: parsed.contactPersonRole,
      email: parsed.email,
      website: parsed.website,
      websiteDomain: identity.websiteDomain,
      address: parsed.address,
      normalizedAddress: identity.normalizedAddress,
      city: parsed.city,
      normalizedCity: identity.normalizedCity,
      district: parsed.district,
      state: parsed.state,
      normalizedState: identity.normalizedState,
      pinCode: parsed.pinCode,
      udiseCode: parsed.udiseCode,
      studentCount: parsed.studentCount,
      existingSoftware: parsed.existingSoftware,
      requirements: parsed.requirements,
      source: "REFERRAL",
      status: "NEW",
      priority: "MEDIUM",
      assignedPartnerId: partner.id,
      createdById: partner.userId,
      ownershipStartedAt: now,
      ownershipExpiresAt: ownershipExpiry(now, ownershipDays),
      lastActivityAt: now,
    },
    select: { id: true },
  });
  await recordOwnershipChange(tx, {
    leadId: lead.id,
    previousPartnerId: null,
    newPartnerId: partner.id,
    changedById: partner.userId,
    reason:
      "School submitted a registration through the partner referral link.",
  });
  return {
    kind: "created" as const,
    leadId: lead.id,
    attributionType: "REFERRAL_LINK" as const,
    attributionStatus: "CONFIRMED" as const,
  };
}

export async function submitReferralEnquiry(input: {
  referralCode: string;
  schoolName: string;
  contactPersonName: string;
  primaryPhone: string;
  city: string;
  email?: string;
  preferredDemoType?: "ONLINE_MEETING" | "SCHOOL_VISIT" | "PHONE_DEMO";
}) {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const referral = await tx.referralLink.findFirst({
      where: {
        referralCode: input.referralCode,
        isActive: true,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        partner: { user: { status: "ACTIVE" } },
      },
      select: {
        id: true,
        partnerId: true,
        partner: { select: { userId: true } },
      },
    });
    if (!referral) return { kind: "inactive_referral" as const };

    const details = schoolRegistrationDetailsSchema.parse({
      schoolName: input.schoolName,
      contactPersonName: input.contactPersonName,
      primaryPhone: input.primaryPhone,
      email: input.email,
      city: input.city,
      privacyAcknowledged: true,
      marketingConsent: false,
    });
    const outcome = await createReferralLeadIfNew(
      tx,
      details,
      { id: referral.partnerId, userId: referral.partner.userId },
      now,
    );
    if (outcome.kind === "duplicate") return { kind: "success" as const };

    if (outcome.kind === "created" || outcome.kind === "existing") {
      if (outcome.attributionStatus === "CONFIRMED") {
        await recordLeadActivity(tx, {
          leadId: outcome.leadId,
          performedById: referral.partner.userId,
          activityType: "REFERRAL_ENQUIRY",
          description: "Received a school enquiry through a partner referral.",
          metadata: {
            referralCode: input.referralCode,
            preferredDemoType: input.preferredDemoType ?? null,
          },
          at: now,
        });
        await dispatchNotification(
          {
            recipientUserId: referral.partner.userId,
            notificationType: "REFERRAL_ENQUIRY_RECEIVED",
            title: "Referral enquiry received",
            message: `${details.schoolName} (${details.city}) submitted an enquiry through your referral link.`,
            entityType: "SchoolLead",
            entityId: outcome.leadId,
            actionUrl: `/partner/leads/${outcome.leadId}`,
            priority: "HIGH",
            dedupeKey: `referral-enquiry:${outcome.leadId}:${now.toISOString().slice(0, 13)}`,
            lockScreenSafeSummary: "New school referral enquiry received.",
          },
          tx,
        );
      } else {
        await tx.activityLog.create({
          data: {
            action: "REFERRAL_ATTRIBUTION_CONFLICT",
            entityType: "SchoolLead",
            entityId: outcome.leadId,
            metadata: {
              referralLinkId: referral.id,
              partnerId: referral.partnerId,
            },
          },
        });
      }
    } else {
      await tx.activityLog.create({
        data: {
          action: "REFERRAL_ATTRIBUTION_CONFLICT",
          entityType: "ReferralLink",
          entityId: referral.id,
          metadata: { partnerId: referral.partnerId },
        },
      });
    }
    return { kind: "success" as const };
  });
}

export async function submitPublicWebsiteEnquiry(input: {
  enquiryKind: "ENQUIRY" | "DEMO_REQUEST";
  schoolName: string;
  contactPersonName: string;
  primaryPhone: string;
  city: string;
  email?: string;
  preferredDemoType?: "ONLINE_MEETING" | "SCHOOL_VISIT" | "PHONE_DEMO";
  notes?: string;
}) {
  const now = new Date();
  const parsed = leadFormSchema.parse({
    schoolName: input.schoolName,
    contactPersonName: input.contactPersonName,
    contactPersonRole: "",
    primaryPhone: input.primaryPhone,
    alternatePhone: "",
    email: input.email ?? "",
    website: "",
    schoolType: "",
    city: input.city,
    state: "",
    district: "",
    address: "",
    pinCode: "",
    udiseCode: "",
    studentCount: "",
    existingSoftware: "",
    requirements: input.notes ?? "",
    notes: "",
    priority: input.enquiryKind === "DEMO_REQUEST" ? "HIGH" : "MEDIUM",
  });
  const identity = getLeadIdentity(parsed);

  return db.$transaction(async (tx) => {
    const admin = await tx.user.findFirst({
      where: { role: "ADMIN", status: "ACTIVE" },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    });
    if (!admin) {
      return { kind: "success" as const };
    }

    const existingRegistration = await tx.schoolRegistration.findFirst({
      where: {
        status: { notIn: ["REJECTED", "CANCELLED"] },
        OR: [
          { primaryPhone: identity.normalizedPhone },
          ...(parsed.email
            ? [
                {
                  email: { equals: parsed.email, mode: "insensitive" as const },
                },
              ]
            : []),
          {
            schoolName: { equals: parsed.schoolName, mode: "insensitive" },
            city: { equals: parsed.city, mode: "insensitive" },
          },
        ],
      },
      select: { id: true },
    });

    const existingLead = await tx.schoolLead.findFirst({
      where: {
        archivedAt: null,
        OR: [
          {
            normalizedSchoolName: identity.normalizedSchoolName,
            normalizedCity: identity.normalizedCity,
          },
          { normalizedPhone: identity.normalizedPhone },
        ],
      },
      select: { id: true },
    });

    if (existingRegistration || existingLead) {
      return { kind: "success" as const };
    }

    const leadCodeRows = await tx.$queryRaw<{ value: bigint }[]>`
      SELECT nextval('school_lead_code_seq') AS value
    `;
    const leadNumber = leadCodeRows[0]?.value;
    if (leadNumber === undefined) {
      throw new Error("School lead code sequence returned no value.");
    }

    const requirementsParts = [
      input.enquiryKind === "DEMO_REQUEST"
        ? `Public Demo Request${input.preferredDemoType ? ` (${input.preferredDemoType.replaceAll("_", " ")})` : ""}`
        : "Public Website Enquiry",
      input.notes?.trim() ? input.notes.trim() : null,
    ].filter(Boolean);

    const lead = await tx.schoolLead.create({
      data: {
        leadCode: `LEAD-${leadNumber.toString().padStart(6, "0")}`,
        schoolName: parsed.schoolName,
        normalizedSchoolName: identity.normalizedSchoolName,
        primaryPhone: identity.primaryPhone,
        normalizedPhone: identity.normalizedPhone,
        contactPersonName: parsed.contactPersonName,
        email: parsed.email,
        city: parsed.city,
        normalizedCity: identity.normalizedCity,
        requirements: requirementsParts.join(" — "),
        source: "WEBSITE_ENQUIRY",
        status: input.enquiryKind === "DEMO_REQUEST" ? "INTERESTED" : "NEW",
        priority: input.enquiryKind === "DEMO_REQUEST" ? "HIGH" : "MEDIUM",
        assignedPartnerId: null,
        createdById: admin.id,
        lastActivityAt: now,
      },
      select: { id: true, leadCode: true },
    });

    await recordLeadActivity(tx, {
      leadId: lead.id,
      performedById: admin.id,
      activityType: "LEAD_CREATED",
      description:
        input.enquiryKind === "DEMO_REQUEST"
          ? "School submitted a public demo request via website."
          : "School submitted a public enquiry via website.",
      metadata: {
        enquiryKind: input.enquiryKind,
        preferredDemoType: input.preferredDemoType ?? null,
      },
      at: now,
    });

    await notifyActiveAdmins(
      {
        notificationType: "NEW_SCHOOL_REGISTRATION",
        title:
          input.enquiryKind === "DEMO_REQUEST"
            ? "New public demo request"
            : "New website school enquiry",
        message: `${parsed.schoolName} (${parsed.city}) requested follow-up (${lead.leadCode}).`,
        entityType: "SchoolLead",
        entityId: lead.id,
        actionUrl: `/admin/leads/${lead.id}`,
        priority: input.enquiryKind === "DEMO_REQUEST" ? "HIGH" : "NORMAL",
        dedupeKey: `website-enquiry:${lead.id}`,
        lockScreenSafeSummary: "New school website enquiry received.",
      },
      tx,
    );

    return { kind: "success" as const };
  });
}

export async function submitSchoolRegistration(
  tokenOrReferralCode: string,
  details: SchoolRegistrationDetails,
) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(tokenOrReferralCode)) {
    return { kind: "invalid_link" as const };
  }
  const now = new Date();
  const parsedToken = hashToken(tokenOrReferralCode);
  return db.$transaction(async (tx) => {
    const registrationToken = await tx.registrationToken.findFirst({
      where: {
        tokenHash: parsedToken,
        purpose: "REGISTRATION",
        usedAt: null,
        revokedAt: null,
        expiresAt: { gt: now },
        registration: { status: "DRAFT" },
      },
      select: {
        id: true,
        registrationId: true,
        registration: {
          select: {
            id: true,
            leadId: true,
            referralLinkId: true,
            attributedPartnerId: true,
            attributions: {
              where: { attributionStatus: "CONFLICT" },
              select: { id: true },
            },
          },
        },
      },
    });
    if (!registrationToken) return { kind: "invalid_link" as const };
    const claimed = await tx.registrationToken.updateMany({
      where: {
        id: registrationToken.id,
        usedAt: null,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) return { kind: "invalid_link" as const };
    const registrationId = registrationToken.registrationId;
    let leadId = registrationToken.registration.leadId;
    const referralLinkId = registrationToken.registration.referralLinkId;
    let partnerId = registrationToken.registration.attributedPartnerId;
    const attribution = await tx.referralAttribution.findFirst({
      where: { registrationId, attributionStatus: "CONFLICT" },
      select: { attributionType: true },
    });
    let attributionStatus: "PENDING" | "CONFIRMED" | "CONFLICT" | "REJECTED" =
      attribution ? "CONFLICT" : "CONFIRMED";
    let attributionType:
      "REFERRAL_LINK" | "EXISTING_LEAD" | "COMPANY_ASSIGNED" | "DIRECT" =
      attribution ? attribution.attributionType : "DIRECT";
    if (referralLinkId) {
      const referral = await tx.referralLink.findFirst({
        where: {
          id: referralLinkId,
          isActive: true,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          partner: { user: { status: "ACTIVE" } },
        },
        select: {
          id: true,
          partnerId: true,
          partner: { select: { userId: true } },
        },
      });
      if (!referral) return { kind: "inactive_referral" as const };
      partnerId = referral.partnerId;
      const outcome = await createReferralLeadIfNew(
        tx,
        details,
        { id: referral.partnerId, userId: referral.partner.userId },
        now,
      );
      if (outcome.kind === "duplicate") return { kind: "duplicate" as const };
      if (outcome.kind === "attribution_conflict") {
        leadId = null;
        attributionType = "REFERRAL_LINK";
        attributionStatus = "CONFLICT";
      } else {
        leadId = outcome.leadId;
        attributionType = outcome.attributionType;
        attributionStatus = outcome.attributionStatus;
      }
      const existingAttribution = await tx.referralAttribution.findFirst({
        where: {
          registrationId,
          attributionStatus: { in: ["PENDING", "CONFLICT"] },
        },
        select: { id: true },
      });
      if (existingAttribution) {
        await tx.referralAttribution.update({
          where: { id: existingAttribution.id },
          data: {
            leadId,
            attributedPartnerId: partnerId,
            attributionType,
            attributionStatus,
            attributedAt: now,
            updatedAt: now,
          },
        });
      } else {
        await tx.referralAttribution.create({
          data: {
            registrationId,
            referralLinkId,
            leadId,
            attributedPartnerId: partnerId,
            attributionType,
            attributionStatus,
            attributedAt: now,
          },
        });
      }
    } else {
      const duplicateOther = await tx.schoolRegistration.findFirst({
        where: {
          id: { not: registrationId },
          status: { notIn: ["REJECTED", "CANCELLED"] },
          OR: [
            { primaryPhone: details.primaryPhone },
            ...(details.email
              ? [
                  {
                    email: {
                      equals: details.email,
                      mode: "insensitive" as const,
                    },
                  },
                ]
              : []),
            {
              schoolName: { equals: details.schoolName, mode: "insensitive" },
              city: { equals: details.city, mode: "insensitive" },
            },
          ],
        },
        select: { id: true },
      });
      if (duplicateOther) return { kind: "duplicate" as const };
    }

    await tx.schoolRegistration.update({
      where: { id: registrationId },
      data: {
        ...registrationData(details),
        leadId,
        attributedPartnerId: partnerId,
        referralLinkId,
        termsAcceptedAt: now,
        privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
        marketingConsent: details.marketingConsent,
        marketingConsentAt: details.marketingConsent ? now : null,
        status: statusFromAttribution(attributionStatus === "CONFLICT"),
        submittedAt: now,
        updatedAt: now,
      },
    });
    await tx.activityLog.create({
      data: {
        action: "SCHOOL_REGISTRATION_SUBMITTED",
        entityType: "SchoolRegistration",
        entityId: registrationId,
        metadata: {
          status: statusFromAttribution(attributionStatus === "CONFLICT"),
        },
      },
    });
    await tx.schoolRegistrationActivity.create({
      data: {
        registrationId,
        performedByName: details.contactPersonName,
        action: "SUBMITTED",
        description: "School registration submitted.",
        metadata: { privacyNoticeVersion: PRIVACY_NOTICE_VERSION },
        createdAt: now,
      },
    });

    const statusToken = await createToken(
      tx,
      registrationId,
      "STATUS",
      null,
      STATUS_LINK_DAYS,
    );
    const registration = await tx.schoolRegistration.findUniqueOrThrow({
      where: { id: registrationId },
      select: {
        registrationCode: true,
        attributedPartner: { select: { userId: true } },
      },
    });
    if (registration.attributedPartner?.userId) {
      await dispatchNotification(
        {
          recipientUserId: registration.attributedPartner.userId,
          notificationType: "SCHOOL_REGISTRATION_SUBMITTED",
          title: "School registration submitted",
          message: `${details.schoolName} submitted registration ${registration.registrationCode}.`,
          entityType: "SchoolRegistration",
          entityId: registrationId,
          actionUrl: "/partner/leads/clients",
          priority: "NORMAL",
          dedupeKey: `reg-submitted-partner:${registrationId}`,
        },
        tx,
      );
    }
    await notifyActiveAdmins(
      {
        notificationType:
          attributionStatus === "CONFLICT"
            ? "ADMIN_DUPLICATE_OWNERSHIP_DISPUTE"
            : "ADMIN_NEW_SCHOOL_REGISTRATION",
        title:
          attributionStatus === "CONFLICT"
            ? "Registration attribution conflict"
            : "New school registration",
        message: `${details.schoolName} (${details.city}) submitted registration ${registration.registrationCode}.`,
        entityType: "SchoolRegistration",
        entityId: registrationId,
        actionUrl:
          attributionStatus === "CONFLICT"
            ? "/admin/clients/referrals"
            : "/admin/clients/registrations",
        priority: "HIGH",
        dedupeKey: `reg-submitted-admin:${registrationId}`,
      },
      tx,
    );
    return {
      kind: "success" as const,
      registrationCode: registration.registrationCode,
      statusToken,
    };
  });
}

function registrationData(details: SchoolRegistrationDetails) {
  return {
    schoolName: details.schoolName,
    contactPersonName: details.contactPersonName,
    primaryPhone: details.primaryPhone,
    email: details.email ?? null,
    website: details.website ?? null,
    udiseCode: details.udiseCode ?? null,
    existingSoftware: details.existingSoftware ?? null,
    studentCount: details.studentCount ?? null,
    address: details.address ?? null,
    city: details.city,
    district: details.district ?? null,
    state: details.state ?? null,
    pinCode: details.pinCode ?? null,
    requirements: details.requirements ?? null,
  };
}

export async function getPublicRegistrationStatus(token: string) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  return db.registrationToken.findFirst({
    where: {
      tokenHash: hashToken(token),
      purpose: "STATUS",
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    select: {
      expiresAt: true,
      registration: {
        select: {
          id: true,
          registrationCode: true,
          schoolName: true,
          contactPersonName: true,
          primaryPhone: true,
          email: true,
          website: true,
          city: true,
          state: true,
          district: true,
          address: true,
          pinCode: true,
          studentCount: true,
          udiseCode: true,
          existingSoftware: true,
          requirements: true,
          status: true,
          submittedAt: true,
          rejectionReason: true,
          reviewNote: true,
          paymentClarification: true,
          attributedPartnerId: true,
          quotation: {
            select: {
              quotationNumber: true,
              status: true,
              totalAmount: true,
              currency: true,
            },
          },
          payments: {
            select: {
              paymentCode: true,
              amount: true,
              currency: true,
              paymentDate: true,
              verificationStatus: true,
            },
            orderBy: { createdAt: "desc" },
          },
          activities: {
            select: { action: true, description: true, createdAt: true },
            orderBy: { createdAt: "desc" },
            take: 20,
          },
        },
      },
    },
  });
}

export async function updateRequestedRegistration(
  statusToken: string,
  details: SchoolRegistrationDetails,
) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(statusToken)) {
    return { kind: "invalid_status_link" as const };
  }
  const tokenHash = hashToken(statusToken);
  return db.$transaction(async (tx) => {
    const token = await tx.registrationToken.findFirst({
      where: {
        tokenHash,
        purpose: "STATUS",
        revokedAt: null,
        expiresAt: { gt: new Date() },
        registration: { status: "CHANGES_REQUESTED" },
      },
      select: { registration: { select: { id: true } } },
    });
    if (!token) return { kind: "invalid_status_link" as const };
    const registrationId = token.registration.id;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${registrationId}))`;
    const current = await tx.schoolRegistration.findUnique({
      where: { id: registrationId },
      select: { status: true },
    });
    if (current?.status !== "CHANGES_REQUESTED") {
      return { kind: "invalid_status" as const };
    }
    const duplicate = await tx.schoolRegistration.findFirst({
      where: {
        id: { not: registrationId },
        status: { notIn: ["REJECTED", "CANCELLED"] },
        OR: [
          { primaryPhone: details.primaryPhone },
          ...(details.email
            ? [
                {
                  email: {
                    equals: details.email,
                    mode: "insensitive" as const,
                  },
                },
              ]
            : []),
          {
            schoolName: { equals: details.schoolName, mode: "insensitive" },
            city: { equals: details.city, mode: "insensitive" },
          },
        ],
      },
      select: { id: true },
    });
    if (duplicate) return { kind: "duplicate" as const };
    const now = new Date();
    await tx.schoolRegistration.update({
      where: { id: registrationId },
      data: {
        ...registrationData(details),
        status: "SUBMITTED",
        submittedAt: now,
        termsAcceptedAt: now,
        privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
        marketingConsent: details.marketingConsent,
        marketingConsentAt: details.marketingConsent ? now : null,
        reviewedAt: null,
        reviewedById: null,
        rejectionReason: null,
        reviewNote: null,
        updatedAt: now,
      },
    });
    await tx.schoolRegistrationActivity.create({
      data: {
        registrationId,
        performedByName: details.contactPersonName,
        action: "UPDATED",
        description:
          "School updated registration details after a correction request.",
        metadata: { privacyNoticeVersion: PRIVACY_NOTICE_VERSION },
        createdAt: now,
      },
    });
    return { kind: "success" as const, registrationId };
  });
}

export async function createPartnerRegistrationLink(
  leadId: string,
  quotationId: string,
  partnerId: string,
  userId: string,
) {
  const now = new Date();
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${leadId}))`;
    const lead = await tx.schoolLead.findFirst({
      where: {
        id: leadId,
        assignedPartnerId: partnerId,
        archivedAt: null,
        status: { notIn: ["CLOSED_WON", "CLOSED_LOST"] },
      },
      select: {
        id: true,
        schoolName: true,
        primaryPhone: true,
        contactPersonName: true,
        email: true,
        website: true,
        studentCount: true,
        address: true,
        city: true,
        district: true,
        state: true,
        pinCode: true,
        udiseCode: true,
        existingSoftware: true,
        requirements: true,
        source: true,
      },
    });
    if (!lead) return { kind: "not_found" as const };
    const quotation = await tx.quotation.findFirst({
      where: {
        id: quotationId,
        leadId,
        partnerId,
        status: "ACCEPTED",
      },
      select: { id: true },
    });
    if (!quotation) return { kind: "quotation_not_accepted" as const };

    let registration = await tx.schoolRegistration.findFirst({
      where: {
        leadId,
        quotationId,
        status: {
          in: [
            "DRAFT",
            "SUBMITTED",
            "UNDER_REVIEW",
            "CHANGES_REQUESTED",
            "APPROVED",
          ],
        },
      },
      select: { id: true, registrationCode: true, status: true },
    });
    if (registration && registration.status !== "DRAFT") {
      return {
        kind: "already_submitted" as const,
        registrationCode: registration.registrationCode,
      };
    }
    if (!registration) {
      const sequence = await tx.$queryRaw<{ value: bigint }[]>`
        SELECT nextval('school_registration_code_seq') AS value
      `;
      const value = sequence[0]?.value;
      if (value === undefined) {
        throw new Error("School registration code sequence returned no value.");
      }
      registration = await tx.schoolRegistration.create({
        data: {
          registrationCode: registrationCode(value, now),
          leadId,
          attributedPartnerId: partnerId,
          quotationId,
          schoolName: lead.schoolName,
          contactPersonName: lead.contactPersonName ?? "",
          primaryPhone: lead.primaryPhone,
          email: lead.email,
          website: lead.website,
          udiseCode: lead.udiseCode,
          existingSoftware: lead.existingSoftware,
          studentCount: lead.studentCount,
          address: lead.address,
          city: lead.city,
          district: lead.district,
          state: lead.state,
          pinCode: lead.pinCode,
          requirements: lead.requirements,
          privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
          status: "DRAFT",
        },
        select: { id: true, registrationCode: true, status: true },
      });
      await tx.referralAttribution.create({
        data: {
          registrationId: registration.id,
          leadId,
          attributedPartnerId: partnerId,
          attributionType:
            lead.source === "COMPANY_ASSIGNED"
              ? "COMPANY_ASSIGNED"
              : "EXISTING_LEAD",
          attributionStatus: "CONFIRMED",
        },
      });
    }

    await tx.registrationToken.updateMany({
      where: {
        registrationId: registration.id,
        purpose: "REGISTRATION",
        usedAt: null,
        revokedAt: null,
      },
      data: { revokedAt: now },
    });
    const rawToken = await createToken(
      tx,
      registration.id,
      "REGISTRATION",
      userId,
      REGISTRATION_LINK_DAYS,
    );
    return {
      kind: "success" as const,
      registrationId: registration.id,
      registrationCode: registration.registrationCode,
      url: publicUrl(`/school/register/${rawToken}`),
      expiresAt: new Date(now.getTime() + REGISTRATION_LINK_DAYS * 86400000),
    };
  });
}

export async function getPartnerRegistrations(partnerId: string) {
  return db.schoolRegistration.findMany({
    where: { attributedPartnerId: partnerId },
    select: {
      id: true,
      registrationCode: true,
      schoolName: true,
      city: true,
      status: true,
      submittedAt: true,
      leadId: true,
      quotation: {
        select: {
          quotationNumber: true,
          totalAmount: true,
          currency: true,
        },
      },
      payments: {
        select: {
          paymentCode: true,
          amount: true,
          currency: true,
          verificationStatus: true,
          paymentDate: true,
        },
        orderBy: { createdAt: "desc" },
      },
    },
    orderBy: { submittedAt: "desc" },
    take: 100,
  });
}

export async function getAdminRegistrationQueue() {
  return db.schoolRegistration.findMany({
    where: {
      status: { in: ["SUBMITTED", "UNDER_REVIEW", "CHANGES_REQUESTED"] },
    },
    select: {
      id: true,
      registrationCode: true,
      schoolName: true,
      contactPersonName: true,
      primaryPhone: true,
      email: true,
      city: true,
      state: true,
      status: true,
      submittedAt: true,
      allowPartialPayment: true,
      minimumPaymentAmount: true,
      lead: {
        select: {
          id: true,
          source: true,
          assignedPartner: {
            select: {
              id: true,
              partnerCode: true,
              user: { select: { fullName: true } },
            },
          },
        },
      },
      quotation: {
        select: {
          id: true,
          quotationNumber: true,
          status: true,
          totalAmount: true,
          currency: true,
        },
      },
      attributions: {
        select: {
          id: true,
          attributionType: true,
          attributionStatus: true,
          reviewReason: true,
          attributedPartner: {
            select: { partnerCode: true, user: { select: { fullName: true } } },
          },
        },
      },
      payments: {
        where: { verificationStatus: { in: ["REPORTED", "UNDER_REVIEW"] } },
        select: {
          id: true,
          paymentCode: true,
          amount: true,
          currency: true,
          verificationStatus: true,
          paymentDate: true,
        },
      },
    },
    orderBy: { submittedAt: "asc" },
    take: 100,
  });
}

export async function reviewSchoolRegistration(
  registrationId: string,
  decision: "APPROVE" | "REQUEST_CHANGES" | "REJECT",
  reason: string,
  allowPartialPayment: boolean,
  minimumPaymentAmount: string | undefined,
  adminId: string,
) {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const registration = await tx.schoolRegistration.findUnique({
      where: { id: registrationId },
      select: {
        id: true,
        leadId: true,
        attributedPartnerId: true,
        quotationId: true,
        status: true,
        attributions: {
          where: { attributionStatus: "CONFLICT" },
          select: { id: true },
        },
      },
    });
    if (!registration) return { kind: "not_found" as const };
    if (
      !["SUBMITTED", "UNDER_REVIEW", "CHANGES_REQUESTED"].includes(
        registration.status,
      )
    ) {
      return { kind: "invalid_status" as const };
    }
    if (decision === "APPROVE") {
      if (registration.attributions.length > 0) {
        return { kind: "attribution_conflict" as const };
      }
      if (!registration.leadId || !registration.quotationId) {
        return { kind: "commercial_terms_missing" as const };
      }
      const lead = await tx.schoolLead.findUnique({
        where: { id: registration.leadId },
        select: { assignedPartnerId: true },
      });
      if (
        !lead?.assignedPartnerId ||
        lead.assignedPartnerId !== registration.attributedPartnerId
      ) {
        return { kind: "ownership_conflict" as const };
      }
      const quotation = await tx.quotation.findFirst({
        where: {
          id: registration.quotationId,
          leadId: registration.leadId,
          status: "ACCEPTED",
        },
        select: { id: true, totalAmount: true },
      });
      if (!quotation) return { kind: "quotation_not_accepted" as const };
      if (allowPartialPayment && !minimumPaymentAmount) {
        return { kind: "minimum_payment_required" as const };
      }
      if (allowPartialPayment && minimumPaymentAmount) {
        const minimum = new Prisma.Decimal(minimumPaymentAmount);
        if (
          !minimum.greaterThan(0) ||
          minimum.greaterThan(quotation.totalAmount)
        ) {
          return { kind: "invalid_minimum_payment" as const };
        }
      }
    }
    const status =
      decision === "APPROVE"
        ? "APPROVED"
        : decision === "REQUEST_CHANGES"
          ? "CHANGES_REQUESTED"
          : "REJECTED";
    await tx.schoolRegistration.update({
      where: { id: registrationId },
      data: {
        status,
        reviewedAt: now,
        reviewedById: adminId,
        rejectionReason: decision === "REJECT" ? reason : null,
        reviewNote: decision === "REQUEST_CHANGES" ? reason : null,
        allowPartialPayment:
          decision === "APPROVE" ? allowPartialPayment : false,
        minimumPaymentAmount:
          decision === "APPROVE" && allowPartialPayment
            ? new Prisma.Decimal(minimumPaymentAmount!)
            : null,
        updatedAt: now,
      },
    });
    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: `SCHOOL_REGISTRATION_${decision}`,
        entityType: "SchoolRegistration",
        entityId: registrationId,
        metadata: {
          reason: reason || null,
          allowPartialPayment,
          minimumPaymentAmount: minimumPaymentAmount ?? null,
        },
      },
    });
    await tx.schoolRegistrationActivity.create({
      data: {
        registrationId,
        performedById: adminId,
        action:
          decision === "APPROVE"
            ? "APPROVED"
            : decision === "REQUEST_CHANGES"
              ? "CHANGES_REQUESTED"
              : "REJECTED",
        description:
          decision === "APPROVE"
            ? "Administrator approved the school registration."
            : decision === "REQUEST_CHANGES"
              ? "Administrator requested registration corrections."
              : "Administrator rejected the school registration.",
        metadata: {
          reason: reason || null,
          allowPartialPayment,
          minimumPaymentAmount: minimumPaymentAmount ?? null,
        },
        createdAt: now,
      },
    });
    return { kind: "success" as const, status };
  });
}

export async function getRegistrationAttributionCandidates() {
  return db.referralAttribution.findMany({
    where: { attributionStatus: "CONFLICT" },
    select: {
      id: true,
      registrationId: true,
      leadId: true,
      attributionType: true,
      attributedAt: true,
      registration: {
        select: {
          registrationCode: true,
          schoolName: true,
          city: true,
          status: true,
        },
      },
      lead: {
        select: {
          leadCode: true,
          source: true,
          assignedPartner: {
            select: {
              id: true,
              partnerCode: true,
              user: { select: { fullName: true } },
            },
          },
        },
      },
      attributedPartner: {
        select: {
          id: true,
          partnerCode: true,
          user: { select: { fullName: true } },
        },
      },
    },
    orderBy: { attributedAt: "asc" },
    take: 100,
  });
}

export async function resolveRegistrationAttribution(
  attributionId: string,
  chosenPartnerId: string | null,
  reason: string,
  adminId: string,
) {
  return db.$transaction(async (tx) => {
    const attribution = await tx.referralAttribution.findUnique({
      where: { id: attributionId },
      select: {
        id: true,
        registrationId: true,
        leadId: true,
        referralLinkId: true,
        attributedPartnerId: true,
        attributionType: true,
        attributionStatus: true,
      },
    });
    if (!attribution) return { kind: "not_found" as const };
    if (attribution.attributionStatus !== "CONFLICT") {
      return { kind: "invalid_status" as const };
    }
    if (attribution.leadId) {
      const lead = await tx.schoolLead.findUnique({
        where: { id: attribution.leadId },
        select: { assignedPartnerId: true },
      });
      if (!lead || lead.assignedPartnerId !== chosenPartnerId) {
        return { kind: "ownership_must_be_preserved" as const };
      }
      if (chosenPartnerId) {
        const partner = await tx.salesPartner.findUnique({
          where: { id: chosenPartnerId },
          select: { id: true },
        });
        if (!partner) return { kind: "partner_unavailable" as const };
      }
    } else if (chosenPartnerId) {
      const partner = await tx.salesPartner.findFirst({
        where: { id: chosenPartnerId, user: { status: "ACTIVE" } },
        select: { id: true },
      });
      if (!partner) return { kind: "partner_unavailable" as const };
    }
    const now = new Date();
    await tx.referralAttribution.update({
      where: { id: attribution.id },
      data: {
        attributionStatus: "REJECTED",
        reviewedById: adminId,
        reviewReason: reason,
        updatedAt: now,
      },
    });
    const source = attribution.leadId
      ? await tx.schoolLead.findUnique({
          where: { id: attribution.leadId },
          select: { source: true },
        })
      : null;
    const attributionType =
      source?.source === "COMPANY_ASSIGNED"
        ? "COMPANY_ASSIGNED"
        : chosenPartnerId
          ? "EXISTING_LEAD"
          : "DIRECT";
    await tx.referralAttribution.create({
      data: {
        registrationId: attribution.registrationId,
        leadId: attribution.leadId,
        referralLinkId: attribution.referralLinkId,
        attributedPartnerId: chosenPartnerId,
        attributionType,
        attributionStatus: chosenPartnerId ? "CONFIRMED" : "REJECTED",
        attributedAt: now,
        reviewedById: adminId,
        reviewReason: reason,
      },
    });
    await tx.schoolRegistration.update({
      where: { id: attribution.registrationId },
      data: {
        attributedPartnerId: chosenPartnerId,
        status: chosenPartnerId ? "SUBMITTED" : "UNDER_REVIEW",
      },
    });
    await tx.activityLog.create({
      data: {
        userId: adminId,
        action: "REFERRAL_ATTRIBUTION_RESOLVED",
        entityType: "ReferralAttribution",
        entityId: attribution.id,
        metadata: { reason, chosenPartnerId },
      },
    });
    await tx.schoolRegistrationActivity.create({
      data: {
        registrationId: attribution.registrationId,
        performedById: adminId,
        action: "ATTRIBUTION_RESOLVED",
        description:
          "Administrator resolved the referral attribution conflict.",
        metadata: { reason, chosenPartnerId },
      },
    });
    return { kind: "success" as const };
  });
}
