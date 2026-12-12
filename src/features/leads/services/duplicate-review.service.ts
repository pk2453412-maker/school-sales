import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { ParsedLeadForm } from "@/features/leads/lead.validation";
import {
  findLeadDuplicates,
  getLeadIdentity,
  lockLeadIdentity,
} from "@/features/leads/services/duplicate.service";
import { notifyActiveAdmins } from "@/features/notifications/notification.service";

type ReviewResult =
  | { kind: "requested"; requestId: string }
  | { kind: "already_requested"; requestId: string }
  | { kind: "own_duplicate"; leadId: string; leadCode: string }
  | { kind: "no_duplicate" }
  | { kind: "not_found" };

export async function requestDuplicateReview(
  input: ParsedLeadForm,
  reason: string,
  requestedById: string,
  partnerId: string,
): Promise<ReviewResult> {
  const identity = getLeadIdentity(input);
  return db.$transaction(async (tx) => {
    await lockLeadIdentity(tx, identity);
    const duplicate = await findLeadDuplicates(tx, identity, partnerId);
    if (duplicate.kind === "none") return { kind: "no_duplicate" };
    if (duplicate.kind === "own") {
      return {
        kind: "own_duplicate",
        leadId: duplicate.leadId,
        leadCode: duplicate.leadCode,
      };
    }

    const exactConditions: Prisma.SchoolLeadWhereInput[] = [];
    if (identity.udiseCode)
      exactConditions.push({ udiseCode: identity.udiseCode });
    if (identity.normalizedAddress) {
      exactConditions.push({
        normalizedSchoolName: identity.normalizedSchoolName,
        normalizedCity: identity.normalizedCity,
        normalizedAddress: identity.normalizedAddress,
        normalizedState: identity.normalizedState ?? null,
      });
    }
    const candidate =
      (exactConditions.length
        ? await tx.schoolLead.findFirst({
            where: { OR: exactConditions },
            select: { id: true },
            orderBy: { createdAt: "desc" },
          })
        : null) ??
      (await tx.schoolLead.findFirst({
        where: {
          OR: [
            {
              normalizedSchoolName: identity.normalizedSchoolName,
              normalizedCity: identity.normalizedCity,
            },
            { normalizedPhone: identity.normalizedPhone },
            ...(identity.websiteDomain
              ? [{ websiteDomain: identity.websiteDomain }]
              : []),
          ],
        },
        select: { id: true },
        orderBy: { createdAt: "desc" },
      }));
    if (!candidate) return { kind: "not_found" };

    const currentRequest = await tx.leadDuplicateReview.findFirst({
      where: {
        leadId: candidate.id,
        requestedById,
        status: "OPEN",
      },
      select: { id: true },
    });
    if (currentRequest) {
      return { kind: "already_requested", requestId: currentRequest.id };
    }

    const review = await tx.leadDuplicateReview.create({
      data: {
        leadId: candidate.id,
        requestedById,
        schoolName: input.schoolName,
        normalizedSchoolName: identity.normalizedSchoolName,
        phone: identity.normalizedPhone,
        city: input.city,
        normalizedCity: identity.normalizedCity,
        state: input.state,
        address: input.address,
        udiseCode: identity.udiseCode,
        reason,
      },
      select: { id: true },
    });
    await notifyActiveAdmins(
      {
        notificationType: "ADMIN_DUPLICATE_OWNERSHIP_DISPUTE",
        title: "Duplicate ownership dispute",
        message: `A sales partner requested review for ${input.schoolName} (${input.city}).`,
        entityType: "LeadDuplicateReview",
        entityId: review.id,
        actionUrl: "/admin/leads",
        priority: "HIGH",
        dedupeKey: `dup-review:${review.id}`,
      },
      tx,
    );
    return { kind: "requested", requestId: review.id };
  });
}

export async function resolveDuplicateReview(
  requestId: string,
  status: "CONFIRMED_DUPLICATE" | "SEPARATE_CAMPUS",
  resolutionNote: string | undefined,
  reviewedById: string,
) {
  const now = new Date();
  return db.leadDuplicateReview.updateMany({
    where: { id: requestId, status: "OPEN" },
    data: {
      status,
      resolutionNote,
      reviewedById,
      reviewedAt: now,
    },
  });
}
