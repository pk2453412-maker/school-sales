import type { LeadStatus, Prisma } from "@prisma/client";

export async function recordLeadActivity(
  tx: Prisma.TransactionClient,
  input: {
    leadId: string;
    performedById: string;
    activityType: Prisma.LeadActivityCreateInput["activityType"];
    description: string;
    previousStatus?: LeadStatus | null;
    newStatus?: LeadStatus | null;
    metadata?: Prisma.InputJsonValue;
    at?: Date;
  },
): Promise<void> {
  const at = input.at ?? new Date();
  await tx.leadActivity.create({
    data: {
      leadId: input.leadId,
      performedById: input.performedById,
      activityType: input.activityType,
      description: input.description,
      previousStatus: input.previousStatus ?? null,
      newStatus: input.newStatus ?? null,
      metadata: input.metadata,
      createdAt: at,
    },
  });
  await tx.schoolLead.update({
    where: { id: input.leadId },
    data: { lastActivityAt: at },
  });
}
