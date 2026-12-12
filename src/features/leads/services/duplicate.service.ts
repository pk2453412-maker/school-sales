import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";
import type { ParsedLeadForm } from "@/features/leads/lead.validation";
import { normalizeIdentityText } from "@/features/leads/lead.utils";
import {
  classifyLeadDuplicates,
  type LeadDuplicateResult,
} from "@/features/leads/duplicate.utils";

type Transaction = Prisma.TransactionClient;

export interface LeadIdentity {
  schoolName: string;
  normalizedSchoolName: string;
  primaryPhone: string;
  normalizedPhone: string;
  websiteDomain?: string;
  city: string;
  normalizedCity: string;
  state?: string;
  normalizedState?: string;
  address?: string;
  normalizedAddress?: string;
  udiseCode?: string;
}

export function getLeadIdentity(input: ParsedLeadForm): LeadIdentity {
  return {
    schoolName: input.schoolName,
    normalizedSchoolName: normalizeIdentityText(input.schoolName),
    primaryPhone: input.primaryPhone,
    normalizedPhone: input.primaryPhone,
    websiteDomain: input.website
      ? new URL(input.website).hostname.toLowerCase().replace(/^www\./, "")
      : undefined,
    city: input.city,
    normalizedCity: normalizeIdentityText(input.city),
    state: input.state,
    normalizedState: input.state
      ? normalizeIdentityText(input.state)
      : undefined,
    address: input.address,
    normalizedAddress: input.address
      ? normalizeIdentityText(input.address)
      : undefined,
    udiseCode: input.udiseCode,
  };
}

export async function lockLeadIdentity(
  tx: Transaction,
  identity: LeadIdentity,
): Promise<void> {
  const keys = [
    `school:${identity.normalizedSchoolName}|${identity.normalizedCity}`,
    ...(identity.udiseCode ? [`udise:${identity.udiseCode}`] : []),
  ].sort();

  for (const key of keys) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
  }
}

export async function findLeadDuplicates(
  tx: Transaction | PrismaClient,
  identity: LeadIdentity,
  partnerId: string,
  excludeLeadId?: string,
): Promise<LeadDuplicateResult> {
  const excluded = excludeLeadId ? { id: { not: excludeLeadId } } : {};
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

  const exactMatches = exactConditions.length
    ? await tx.schoolLead.findMany({
        where: { OR: exactConditions, ...excluded },
        select: {
          id: true,
          leadCode: true,
          assignedPartnerId: true,
        },
      })
    : [];
  const possibleConditions: Prisma.SchoolLeadWhereInput[] = [
    {
      normalizedSchoolName: identity.normalizedSchoolName,
      normalizedCity: identity.normalizedCity,
    },
  ];
  if (identity.normalizedPhone) {
    possibleConditions.push({ normalizedPhone: identity.normalizedPhone });
  }
  if (identity.websiteDomain) {
    possibleConditions.push({ websiteDomain: identity.websiteDomain });
  }

  const possibleMatches = await tx.schoolLead.findMany({
    where: {
      OR: possibleConditions,
      ...excluded,
    },
    select: {
      id: true,
      leadCode: true,
      assignedPartnerId: true,
    },
    orderBy: { createdAt: "desc" },
    take: 25,
  });
  return classifyLeadDuplicates(exactMatches, possibleMatches, partnerId);
}
