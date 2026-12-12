import "server-only";
import type { LeadStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { ParsedLeadForm } from "@/features/leads/lead.validation";
import {
  getLeadIdentity,
  findLeadDuplicates,
  lockLeadIdentity,
} from "@/features/leads/services/duplicate.service";
import { recordLeadActivity } from "@/features/leads/services/activity.service";
import {
  getConfiguredOwnershipDays,
  ownershipExpiry,
  recordOwnershipChange,
} from "@/features/leads/services/ownership.service";
import { isValidPartnerLeadTransition } from "@/features/pipeline/pipeline.rules";
import { cancelPendingFollowUps } from "@/features/follow-ups/services/follow-up.service";
import { dispatchNotification } from "@/features/notifications/notification.service";

type MutationResult =
  | { kind: "success"; leadId: string; leadCode?: string }
  | { kind: "own_duplicate"; leadId: string; leadCode: string }
  | { kind: "confirmed_duplicate" }
  | {
      kind: "possible_duplicate";
      ownLead?: { leadId: string; leadCode: string };
    }
  | { kind: "not_found" }
  | { kind: "conflict" }
  | { kind: "invalid_transition" }
  | { kind: "invalid_assignment" };

function getLeadData(input: ParsedLeadForm) {
  const identity = getLeadIdentity(input);
  return {
    schoolName: input.schoolName,
    normalizedSchoolName: identity.normalizedSchoolName,
    schoolType: input.schoolType,
    primaryPhone: identity.primaryPhone,
    normalizedPhone: identity.normalizedPhone,
    alternatePhone: input.alternatePhone,
    contactPersonName: input.contactPersonName,
    contactPersonRole: input.contactPersonRole,
    email: input.email,
    website: input.website,
    websiteDomain: identity.websiteDomain,
    address: input.address,
    normalizedAddress: identity.normalizedAddress,
    city: input.city,
    normalizedCity: identity.normalizedCity,
    district: input.district,
    state: input.state,
    normalizedState: identity.normalizedState,
    pinCode: input.pinCode,
    udiseCode: input.udiseCode,
    studentCount: input.studentCount,
    existingSoftware: input.existingSoftware,
    requirements: input.requirements,
    priority: input.priority,
  };
}

async function nextLeadCode(tx: Prisma.TransactionClient): Promise<string> {
  const rows = await tx.$queryRaw<{ value: bigint }[]>`
    SELECT nextval('school_lead_code_seq') AS value
  `;
  const sequence = rows[0]?.value;
  if (sequence === undefined)
    throw new Error("Lead code sequence returned no value.");
  return `LEAD-${String(sequence).padStart(6, "0")}`;
}

function toDuplicateResult(
  result: Awaited<ReturnType<typeof findLeadDuplicates>>,
): MutationResult | null {
  switch (result.kind) {
    case "own":
      return {
        kind: "own_duplicate",
        leadId: result.leadId,
        leadCode: result.leadCode,
      };
    case "confirmed":
      return { kind: "confirmed_duplicate" };
    case "possible":
      return { kind: "possible_duplicate", ownLead: result.ownLead };
    case "none":
      return null;
  }
}

export async function createPartnerLead(
  input: ParsedLeadForm,
  userId: string,
  partnerId: string,
  allowPossibleDuplicate: boolean,
): Promise<MutationResult> {
  const identity = getLeadIdentity(input);
  const now = new Date();

  return db.$transaction(async (tx) => {
    await lockLeadIdentity(tx, identity);
    const duplicates = await findLeadDuplicates(tx, identity, partnerId);
    const duplicateResult = toDuplicateResult(duplicates);
    if (duplicateResult && duplicateResult.kind !== "possible_duplicate") {
      return duplicateResult;
    }
    if (
      duplicateResult?.kind === "possible_duplicate" &&
      !allowPossibleDuplicate
    ) {
      return duplicateResult;
    }

    const ownershipDays = await getConfiguredOwnershipDays(tx);
    const lead = await tx.schoolLead.create({
      data: {
        ...getLeadData(input),
        leadCode: await nextLeadCode(tx),
        source: "SELF_GENERATED",
        status: "NEW",
        assignedPartnerId: partnerId,
        createdById: userId,
        ownershipStartedAt: now,
        ownershipExpiresAt: ownershipExpiry(now, ownershipDays),
        lastActivityAt: now,
      },
      select: { id: true, leadCode: true },
    });

    await recordOwnershipChange(tx, {
      leadId: lead.id,
      previousPartnerId: null,
      newPartnerId: partnerId,
      changedById: userId,
      reason: "Self-generated lead ownership",
    });
    await recordLeadActivity(tx, {
      leadId: lead.id,
      performedById: userId,
      activityType: "LEAD_CREATED",
      description: "Added a school lead",
      metadata: {
        source: "SELF_GENERATED",
        duplicateWarningReviewed:
          duplicateResult?.kind === "possible_duplicate",
      },
      at: now,
    });
    if (duplicateResult?.kind === "possible_duplicate") {
      await tx.leadActivity.create({
        data: {
          leadId: lead.id,
          performedById: userId,
          activityType: "DUPLICATE_WARNING_OVERRIDDEN",
          description: "Confirmed this is a separate school campus.",
          createdAt: now,
        },
      });
    }

    return { kind: "success", leadId: lead.id, leadCode: lead.leadCode };
  });
}

export async function createCompanyLead(
  input: ParsedLeadForm,
  adminUserId: string,
  assignedPartnerId: string | null,
  allowPossibleDuplicate: boolean,
): Promise<MutationResult> {
  const identity = getLeadIdentity(input);
  const now = new Date();

  return db.$transaction(async (tx) => {
    if (assignedPartnerId) {
      const activePartner = await tx.salesPartner.findFirst({
        where: {
          id: assignedPartnerId,
          user: { role: "SALES_PARTNER", status: "ACTIVE" },
        },
        select: { id: true },
      });
      if (!activePartner) return { kind: "invalid_assignment" };
    }

    await lockLeadIdentity(tx, identity);
    const duplicates = await findLeadDuplicates(
      tx,
      identity,
      assignedPartnerId ?? "",
    );
    const duplicateResult = toDuplicateResult(duplicates);
    if (duplicateResult && duplicateResult.kind !== "possible_duplicate") {
      return duplicateResult;
    }
    if (
      duplicateResult?.kind === "possible_duplicate" &&
      !allowPossibleDuplicate
    ) {
      return duplicateResult;
    }

    const lead = await tx.schoolLead.create({
      data: {
        ...getLeadData(input),
        leadCode: await nextLeadCode(tx),
        source: "COMPANY_ASSIGNED",
        status: "NEW",
        assignedPartnerId,
        createdById: adminUserId,
        ownershipStartedAt: assignedPartnerId ? now : null,
        ownershipExpiresAt: null,
        lastActivityAt: now,
      },
      select: { id: true, leadCode: true },
    });

    if (assignedPartnerId) {
      await recordOwnershipChange(tx, {
        leadId: lead.id,
        previousPartnerId: null,
        newPartnerId: assignedPartnerId,
        changedById: adminUserId,
        reason: "Company lead assigned at creation",
      });
      const partner = await tx.salesPartner.findUnique({
        where: { id: assignedPartnerId },
        select: { userId: true },
      });
      if (partner?.userId) {
        await dispatchNotification(
          {
            recipientUserId: partner.userId,
            notificationType: "COMPANY_LEAD_ASSIGNED",
            title: "Company lead assigned",
            message: `${input.schoolName} (${input.city}) was assigned to your workspace.`,
            entityType: "SchoolLead",
            entityId: lead.id,
            actionUrl: `/partner/leads/${lead.id}`,
            priority: "HIGH",
            dedupeKey: `company-lead-assigned:${lead.id}:${assignedPartnerId}`,
            lockScreenSafeSummary: "A new school lead was assigned to you.",
          },
          tx,
        );
      }
    }
    await recordLeadActivity(tx, {
      leadId: lead.id,
      performedById: adminUserId,
      activityType: "LEAD_CREATED",
      description: "Added a company-provided school lead",
      metadata: {
        source: "COMPANY_ASSIGNED",
        duplicateWarningReviewed:
          duplicateResult?.kind === "possible_duplicate",
      },
      at: now,
    });

    return { kind: "success", leadId: lead.id, leadCode: lead.leadCode };
  });
}

export async function updatePartnerLead(
  input: ParsedLeadForm,
  leadId: string,
  expectedUpdatedAt: Date,
  userId: string,
  partnerId: string,
  allowPossibleDuplicate: boolean,
): Promise<MutationResult> {
  const identity = getLeadIdentity(input);
  const now = new Date();

  return db.$transaction(async (tx) => {
    await lockLeadIdentity(tx, identity);
    const lead = await tx.schoolLead.findFirst({
      where: { id: leadId, assignedPartnerId: partnerId, archivedAt: null },
      select: {
        id: true,
        updatedAt: true,
        status: true,
        normalizedPhone: true,
      },
    });
    if (!lead) return { kind: "not_found" };
    if (lead.status === "CLOSED_WON") return { kind: "conflict" };

    const duplicates = await findLeadDuplicates(
      tx,
      identity,
      partnerId,
      leadId,
    );
    const duplicateResult = toDuplicateResult(duplicates);
    if (duplicateResult && duplicateResult.kind !== "possible_duplicate") {
      return duplicateResult;
    }
    if (
      duplicateResult?.kind === "possible_duplicate" &&
      !allowPossibleDuplicate
    ) {
      return duplicateResult;
    }

    const result = await tx.schoolLead.updateMany({
      where: {
        id: leadId,
        assignedPartnerId: partnerId,
        archivedAt: null,
        updatedAt: expectedUpdatedAt,
      },
      data: {
        ...getLeadData(input),
        ...(identity.normalizedPhone !== lead.normalizedPhone
          ? { phoneNeedsVerification: false }
          : {}),
      },
    });
    if (result.count !== 1) return { kind: "conflict" };

    await recordLeadActivity(tx, {
      leadId,
      performedById: userId,
      activityType: "DETAILS_UPDATED",
      description: "Updated school details",
      metadata: {
        duplicateWarningReviewed:
          duplicateResult?.kind === "possible_duplicate",
      },
      at: now,
    });
    return { kind: "success", leadId };
  });
}

export async function updatePartnerLeadStatus(
  leadId: string,
  status: LeadStatus,
  expectedUpdatedAt: Date,
  userId: string,
  partnerId: string,
): Promise<MutationResult> {
  const now = new Date();

  return db.$transaction(async (tx) => {
    const lead = await tx.schoolLead.findFirst({
      where: { id: leadId, assignedPartnerId: partnerId, archivedAt: null },
      select: { status: true },
    });
    if (!lead) return { kind: "not_found" };
    if (!isValidPartnerLeadTransition(lead.status, status))
      return { kind: "invalid_transition" };

    const updated = await tx.schoolLead.updateMany({
      where: {
        id: leadId,
        assignedPartnerId: partnerId,
        archivedAt: null,
        updatedAt: expectedUpdatedAt,
      },
      data: { status },
    });
    if (updated.count !== 1) return { kind: "conflict" };

    await recordLeadActivity(tx, {
      leadId,
      performedById: userId,
      activityType: "STATUS_CHANGED",
      description: `Changed status to ${status.toLowerCase().replaceAll("_", " ")}.`,
      previousStatus: lead.status,
      newStatus: status,
      at: now,
    });
    if (status === "CLOSED_LOST") {
      await cancelPendingFollowUps(tx, {
        leadId,
        partnerId,
        performedById: userId,
        reason: "Lead marked not interested.",
        at: now,
      });
    }
    return { kind: "success", leadId };
  });
}

export async function addPartnerLeadNote(
  leadId: string,
  note: string,
  expectedUpdatedAt: Date,
  userId: string,
  partnerId: string,
): Promise<MutationResult> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const updated = await tx.schoolLead.updateMany({
      where: {
        id: leadId,
        assignedPartnerId: partnerId,
        archivedAt: null,
        updatedAt: expectedUpdatedAt,
      },
      data: { lastActivityAt: now },
    });
    if (updated.count !== 1) return { kind: "conflict" };

    await recordLeadActivity(tx, {
      leadId,
      performedById: userId,
      activityType: "NOTE_ADDED",
      description: note,
      at: now,
    });
    return { kind: "success", leadId };
  });
}

export async function archivePartnerLead(
  leadId: string,
  expectedUpdatedAt: Date,
  userId: string,
  partnerId: string,
): Promise<MutationResult> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const updated = await tx.schoolLead.updateMany({
      where: {
        id: leadId,
        assignedPartnerId: partnerId,
        archivedAt: null,
        status: { not: "CLOSED_WON" },
        updatedAt: expectedUpdatedAt,
      },
      data: { archivedAt: now },
    });
    if (updated.count !== 1) return { kind: "conflict" };
    await cancelPendingFollowUps(tx, {
      leadId,
      partnerId,
      performedById: userId,
      reason: "Lead archived.",
      at: now,
    });
    await recordLeadActivity(tx, {
      leadId,
      performedById: userId,
      activityType: "ARCHIVED",
      description: "Archived this school lead",
      at: now,
    });
    return { kind: "success", leadId };
  });
}

export async function createAdminCompanyLead(
  input: ParsedLeadForm,
  adminUserId: string,
  assignedPartnerId: string | null,
  allowPossibleDuplicate: boolean,
): Promise<MutationResult> {
  return createCompanyLead(
    input,
    adminUserId,
    assignedPartnerId,
    allowPossibleDuplicate,
  );
}

export async function changeAdminLeadOwnership(
  leadId: string,
  newPartnerId: string | null,
  reason: string,
  expectedUpdatedAt: Date,
  adminUserId: string,
): Promise<MutationResult> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const lead = await tx.schoolLead.findUnique({
      where: { id: leadId },
      select: {
        assignedPartnerId: true,
        source: true,
        status: true,
        updatedAt: true,
        archivedAt: true,
      },
    });
    if (!lead || lead.archivedAt) return { kind: "not_found" };
    if (lead.status === "CLOSED_WON") return { kind: "conflict" };
    if (newPartnerId) {
      const activePartner = await tx.salesPartner.findFirst({
        where: {
          id: newPartnerId,
          user: { role: "SALES_PARTNER", status: "ACTIVE" },
        },
        select: { id: true },
      });
      if (!activePartner) return { kind: "invalid_assignment" };
    }

    const updated = await tx.schoolLead.updateMany({
      where: {
        id: leadId,
        updatedAt: expectedUpdatedAt,
        archivedAt: null,
        assignedPartnerId: lead.assignedPartnerId,
      },
      data: {
        assignedPartnerId: newPartnerId,
        ownershipStartedAt: newPartnerId ? now : null,
        ownershipExpiresAt:
          newPartnerId && lead.source === "SELF_GENERATED"
            ? ownershipExpiry(now, await getConfiguredOwnershipDays(tx))
            : null,
      },
    });
    if (updated.count !== 1) return { kind: "conflict" };
    if (lead.assignedPartnerId && lead.assignedPartnerId !== newPartnerId) {
      await cancelPendingFollowUps(tx, {
        leadId,
        partnerId: lead.assignedPartnerId,
        performedById: adminUserId,
        reason: "Lead ownership changed; pending tasks were cancelled.",
        at: now,
      });
    }

    const activityType =
      newPartnerId === null
        ? "OWNERSHIP_RELEASED"
        : lead.assignedPartnerId
          ? "OWNERSHIP_REASSIGNED"
          : "OWNERSHIP_ASSIGNED";
    await recordOwnershipChange(tx, {
      leadId,
      previousPartnerId: lead.assignedPartnerId,
      newPartnerId,
      changedById: adminUserId,
      reason,
    });
    await recordLeadActivity(tx, {
      leadId,
      performedById: adminUserId,
      activityType,
      description:
        activityType === "OWNERSHIP_RELEASED"
          ? "Released lead ownership"
          : activityType === "OWNERSHIP_ASSIGNED"
            ? "Assigned lead ownership"
            : "Reassigned lead ownership",
      at: now,
    });
    if (newPartnerId && newPartnerId !== lead.assignedPartnerId) {
      const targetPartner = await tx.salesPartner.findUnique({
        where: { id: newPartnerId },
        select: { userId: true },
      });
      const leadInfo = await tx.schoolLead.findUnique({
        where: { id: leadId },
        select: { schoolName: true, city: true },
      });
      if (targetPartner?.userId && leadInfo) {
        await dispatchNotification(
          {
            recipientUserId: targetPartner.userId,
            notificationType: "COMPANY_LEAD_ASSIGNED",
            title: "School lead assigned to you",
            message: `${leadInfo.schoolName} (${leadInfo.city}) is now assigned to you.`,
            entityType: "SchoolLead",
            entityId: leadId,
            actionUrl: `/partner/leads/${leadId}`,
            priority: "HIGH",
            dedupeKey: `lead-reassigned:${leadId}:${newPartnerId}:${now.toISOString().slice(0, 16)}`,
          },
          tx,
        );
      }
    }
    return { kind: "success", leadId };
  });
}

export async function extendAdminLeadOwnership(
  leadId: string,
  days: number,
  reason: string,
  expectedUpdatedAt: Date,
  adminUserId: string,
): Promise<MutationResult> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const lead = await tx.schoolLead.findUnique({
      where: { id: leadId },
      select: {
        assignedPartnerId: true,
        ownershipExpiresAt: true,
        status: true,
        updatedAt: true,
        archivedAt: true,
      },
    });
    if (!lead || lead.archivedAt) return { kind: "not_found" };
    if (lead.status === "CLOSED_WON") return { kind: "conflict" };
    if (!lead.assignedPartnerId) return { kind: "invalid_assignment" };

    const base =
      lead.ownershipExpiresAt && lead.ownershipExpiresAt > now
        ? lead.ownershipExpiresAt
        : now;
    const expiresAt = ownershipExpiry(base, days);
    const updated = await tx.schoolLead.updateMany({
      where: {
        id: leadId,
        updatedAt: expectedUpdatedAt,
        assignedPartnerId: lead.assignedPartnerId,
        archivedAt: null,
      },
      data: { ownershipExpiresAt: expiresAt },
    });
    if (updated.count !== 1) return { kind: "conflict" };

    await recordOwnershipChange(tx, {
      leadId,
      previousPartnerId: lead.assignedPartnerId,
      newPartnerId: lead.assignedPartnerId,
      changedById: adminUserId,
      reason,
    });
    await recordLeadActivity(tx, {
      leadId,
      performedById: adminUserId,
      activityType: "OWNERSHIP_EXTENDED",
      description: `Extended lead reservation by ${days} days`,
      metadata: { days },
      at: now,
    });
    return { kind: "success", leadId };
  });
}

export async function archiveAdminLead(
  leadId: string,
  expectedUpdatedAt: Date,
  adminUserId: string,
): Promise<MutationResult> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const lead = await tx.schoolLead.findUnique({
      where: { id: leadId },
      select: { assignedPartnerId: true, archivedAt: true, status: true },
    });
    if (!lead || lead.archivedAt) return { kind: "not_found" };
    if (lead.status === "CLOSED_WON") return { kind: "conflict" };
    const updated = await tx.schoolLead.updateMany({
      where: {
        id: leadId,
        archivedAt: null,
        status: { not: "CLOSED_WON" },
        updatedAt: expectedUpdatedAt,
      },
      data: { archivedAt: now },
    });
    if (updated.count !== 1) return { kind: "conflict" };
    if (lead.assignedPartnerId) {
      await cancelPendingFollowUps(tx, {
        leadId,
        partnerId: lead.assignedPartnerId,
        performedById: adminUserId,
        reason: "Lead archived by an administrator.",
        at: now,
      });
    }
    await recordLeadActivity(tx, {
      leadId,
      performedById: adminUserId,
      activityType: "ARCHIVED",
      description: "Archived this school lead",
      at: now,
    });
    return { kind: "success", leadId };
  });
}

export async function restoreAdminLead(
  leadId: string,
  expectedUpdatedAt: Date,
  adminUserId: string,
): Promise<MutationResult> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const updated = await tx.schoolLead.updateMany({
      where: {
        id: leadId,
        archivedAt: { not: null },
        updatedAt: expectedUpdatedAt,
      },
      data: { archivedAt: null },
    });
    if (updated.count !== 1) return { kind: "conflict" };
    await recordLeadActivity(tx, {
      leadId,
      performedById: adminUserId,
      activityType: "RESTORED",
      description: "Restored this school lead",
      at: now,
    });
    return { kind: "success", leadId };
  });
}

export async function restoreAdminContactPermission(
  leadId: string,
  expectedUpdatedAt: Date,
  reason: string,
  adminUserId: string,
): Promise<MutationResult> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const updated = await tx.schoolLead.updateMany({
      where: {
        id: leadId,
        contactOptOutAt: { not: null },
        updatedAt: expectedUpdatedAt,
      },
      data: { contactOptOutAt: null },
    });
    if (updated.count !== 1) return { kind: "conflict" };
    await recordLeadActivity(tx, {
      leadId,
      performedById: adminUserId,
      activityType: "CONTACT_PERMISSION_RESTORED",
      description: `Restored contact permission after renewed permission or lawful basis was recorded. Reason: ${reason}`,
      metadata: { reason },
      at: now,
    });
    return { kind: "success", leadId };
  });
}
