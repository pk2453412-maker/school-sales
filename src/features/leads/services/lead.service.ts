import "server-only";
import { notFound } from "next/navigation";
import type { LeadStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAdmin, requireUser } from "@/lib/permissions";
import { LEAD_PAGE_SIZE } from "@/features/leads/lead.constants";
import { normalizeIndianPhone } from "@/features/leads/lead.utils";
import {
  getLeadPageWindow,
  type LeadFilters,
  type LeadSort,
} from "@/features/leads/lead.filters";

export { parseLeadFilters } from "@/features/leads/lead.filters";

const LEAD_LIST_SELECT = {
  id: true,
  leadCode: true,
  schoolName: true,
  primaryPhone: true,
  alternatePhone: true,
  contactPersonName: true,
  city: true,
  state: true,
  source: true,
  status: true,
  priority: true,
  contactOptOutAt: true,
  phoneNeedsVerification: true,
  lastActivityAt: true,
  createdAt: true,
  updatedAt: true,
  assignedPartner: {
    select: {
      partnerCode: true,
      user: { select: { fullName: true, status: true } },
    },
  },
} satisfies Prisma.SchoolLeadSelect;

const PARTNER_LEAD_DETAIL_SELECT = {
  id: true,
  leadCode: true,
  schoolName: true,
  schoolType: true,
  primaryPhone: true,
  alternatePhone: true,
  contactPersonName: true,
  contactPersonRole: true,
  email: true,
  website: true,
  address: true,
  city: true,
  district: true,
  state: true,
  pinCode: true,
  udiseCode: true,
  studentCount: true,
  existingSoftware: true,
  requirements: true,
  notes: true,
  source: true,
  status: true,
  priority: true,
  assignedPartnerId: true,
  ownershipStartedAt: true,
  ownershipExpiresAt: true,
  lastActivityAt: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
  contactOptOutAt: true,
  phoneNeedsVerification: true,
  activities: {
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      activityType: true,
      description: true,
      previousStatus: true,
      newStatus: true,
      createdAt: true,
      performedBy: { select: { fullName: true } },
    },
  },
  ownershipHistory: {
    orderBy: { createdAt: "desc" },
    take: 25,
    select: {
      id: true,
      previousPartnerId: true,
      newPartnerId: true,
      reason: true,
      createdAt: true,
    },
  },
} satisfies Prisma.SchoolLeadSelect;

const ADMIN_LEAD_DETAIL_SELECT = {
  ...PARTNER_LEAD_DETAIL_SELECT,
  createdBy: { select: { fullName: true, email: true } },
  assignedPartner: {
    select: {
      id: true,
      partnerCode: true,
      user: { select: { fullName: true, email: true, status: true } },
    },
  },
  ownershipHistory: {
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      reason: true,
      createdAt: true,
      previousPartner: {
        select: {
          partnerCode: true,
          user: { select: { fullName: true } },
        },
      },
      newPartner: {
        select: {
          partnerCode: true,
          user: { select: { fullName: true } },
        },
      },
      changedBy: { select: { fullName: true } },
    },
  },
  duplicateReviews: {
    orderBy: { createdAt: "desc" },
    take: 25,
    select: {
      id: true,
      schoolName: true,
      phone: true,
      city: true,
      state: true,
      address: true,
      udiseCode: true,
      reason: true,
      status: true,
      resolutionNote: true,
      reviewedAt: true,
      createdAt: true,
      requestedBy: { select: { fullName: true } },
      reviewedBy: { select: { fullName: true } },
    },
  },
} satisfies Prisma.SchoolLeadSelect;

export type LeadListRecord = Prisma.SchoolLeadGetPayload<{
  select: typeof LEAD_LIST_SELECT;
}>;

export type PartnerLeadDetail = Prisma.SchoolLeadGetPayload<{
  select: typeof PARTNER_LEAD_DETAIL_SELECT;
}>;

export type AdminLeadDetail = Prisma.SchoolLeadGetPayload<{
  select: typeof ADMIN_LEAD_DETAIL_SELECT;
}>;

export interface LeadSummary {
  total: number;
  new: number;
  interested: number;
  demoScheduled: number;
  statusCounts: Record<LeadStatus, number>;
}

export interface LeadListResult {
  leads: LeadListRecord[];
  filters: LeadFilters;
  summary: LeadSummary;
  totalFiltered: number;
  page: number;
  pageCount: number;
}

function getLeadWhere(
  filters: LeadFilters,
  partnerId?: string,
): Prisma.SchoolLeadWhereInput {
  const searchDigits =
    normalizeIndianPhone(filters.query) ?? filters.query.replace(/\D/g, "");
  const conditions: Prisma.SchoolLeadWhereInput[] = [
    { schoolName: { contains: filters.query, mode: "insensitive" } },
    { city: { contains: filters.query, mode: "insensitive" } },
    { contactPersonName: { contains: filters.query, mode: "insensitive" } },
    { leadCode: { contains: filters.query, mode: "insensitive" } },
  ];
  if (searchDigits) {
    conditions.push({
      normalizedPhone: { contains: searchDigits },
    });
  }

  const createdAt: Prisma.DateTimeFilter = {};
  if (filters.createdFrom)
    createdAt.gte = new Date(`${filters.createdFrom}T00:00:00.000Z`);
  if (filters.createdTo) {
    const exclusiveEnd = new Date(`${filters.createdTo}T00:00:00.000Z`);
    exclusiveEnd.setUTCDate(exclusiveEnd.getUTCDate() + 1);
    createdAt.lt = exclusiveEnd;
  }

  return {
    archivedAt: partnerId ? null : filters.archived ? { not: null } : null,
    ...(partnerId ? { assignedPartnerId: partnerId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.source ? { source: filters.source } : {}),
    ...(filters.priority ? { priority: filters.priority } : {}),
    ...(filters.state
      ? { state: { contains: filters.state, mode: "insensitive" } }
      : {}),
    ...(filters.city
      ? { city: { contains: filters.city, mode: "insensitive" } }
      : {}),
    ...(Object.keys(createdAt).length ? { createdAt } : {}),
    ...(filters.query ? { OR: conditions } : {}),
  };
}

function getOrderBy(
  sort: LeadSort,
): Prisma.SchoolLeadOrderByWithRelationInput[] {
  switch (sort) {
    case "updated":
      return [{ updatedAt: "desc" }, { id: "desc" }];
    case "school":
      return [{ schoolName: "asc" }, { id: "asc" }];
    case "oldest":
      return [{ createdAt: "asc" }, { id: "asc" }];
    default:
      return [{ createdAt: "desc" }, { id: "desc" }];
  }
}

const emptySummary = (): LeadSummary => ({
  total: 0,
  new: 0,
  interested: 0,
  demoScheduled: 0,
  statusCounts: {
    NEW: 0,
    CONTACTED: 0,
    INTERESTED: 0,
    DEMO_SCHEDULED: 0,
    NEGOTIATION: 0,
    CLOSED_WON: 0,
    CLOSED_LOST: 0,
  },
});

async function getSummary(partnerId?: string): Promise<LeadSummary> {
  const groups = await db.schoolLead.groupBy({
    by: ["status"],
    where: {
      archivedAt: null,
      ...(partnerId ? { assignedPartnerId: partnerId } : {}),
    },
    _count: { _all: true },
  });
  const summary = emptySummary();
  for (const group of groups) {
    summary.statusCounts[group.status] = group._count._all;
  }
  summary.total = Object.values(summary.statusCounts).reduce(
    (total, count) => total + count,
    0,
  );
  summary.new = summary.statusCounts.NEW;
  summary.interested = summary.statusCounts.INTERESTED;
  summary.demoScheduled = summary.statusCounts.DEMO_SCHEDULED;
  return summary;
}

async function getLeadList(
  filters: LeadFilters,
  partnerId?: string,
): Promise<LeadListResult> {
  const where = getLeadWhere(filters, partnerId);
  const [totalFiltered, summary] = await Promise.all([
    db.schoolLead.count({ where }),
    getSummary(partnerId),
  ]);
  const { page, pageCount, skip, take } = getLeadPageWindow(
    filters.page,
    totalFiltered,
    LEAD_PAGE_SIZE,
  );
  const leads = await db.schoolLead.findMany({
    where,
    select: LEAD_LIST_SELECT,
    orderBy: getOrderBy(filters.sort),
    skip,
    take,
  });

  return { leads, filters, summary, totalFiltered, page, pageCount };
}

export async function getPartnerLeadList(
  filters: LeadFilters,
): Promise<LeadListResult> {
  const user = await requireUser("SALES_PARTNER");
  const partnerId = user.salesPartner?.id;
  if (!partnerId) throw new Error("Sales partner profile is missing.");
  return getLeadList(filters, partnerId);
}

export async function getAdminLeadList(
  filters: LeadFilters,
): Promise<LeadListResult> {
  await requireAdmin();
  return getLeadList(filters);
}

export async function getPartnerLeadDetail(
  leadId: string,
): Promise<PartnerLeadDetail> {
  const user = await requireUser("SALES_PARTNER");
  const partnerId = user.salesPartner?.id;
  if (!partnerId) throw new Error("Sales partner profile is missing.");

  const lead = await db.schoolLead.findFirst({
    where: { id: leadId, assignedPartnerId: partnerId },
    select: PARTNER_LEAD_DETAIL_SELECT,
  });
  if (!lead) notFound();
  return lead;
}

export async function getAdminLeadDetail(
  leadId: string,
): Promise<AdminLeadDetail> {
  await requireAdmin();
  const lead = await db.schoolLead.findUnique({
    where: { id: leadId },
    select: ADMIN_LEAD_DETAIL_SELECT,
  });
  if (!lead) notFound();
  return lead;
}

export async function getActiveSalesPartners() {
  await requireAdmin();
  return db.salesPartner.findMany({
    where: {
      user: { role: "SALES_PARTNER", status: "ACTIVE" },
    },
    select: {
      id: true,
      partnerCode: true,
      user: { select: { fullName: true } },
    },
    orderBy: { user: { fullName: "asc" } },
  });
}

export async function getOpenDuplicateReviews(limit = 20) {
  await requireAdmin();
  return db.leadDuplicateReview.findMany({
    where: { status: "OPEN" },
    select: {
      id: true,
      schoolName: true,
      phone: true,
      city: true,
      state: true,
      address: true,
      udiseCode: true,
      reason: true,
      status: true,
      resolutionNote: true,
      reviewedAt: true,
      createdAt: true,
      requestedBy: { select: { fullName: true } },
      lead: { select: { id: true, leadCode: true, schoolName: true } },
    },
    orderBy: { createdAt: "asc" },
    take: Math.min(Math.max(limit, 1), 50),
  });
}

export async function getPartnerDuplicateReviews() {
  const user = await requireUser("SALES_PARTNER");
  return db.leadDuplicateReview.findMany({
    where: { requestedById: user.id },
    select: {
      id: true,
      schoolName: true,
      city: true,
      status: true,
      createdAt: true,
      reviewedAt: true,
    },
    orderBy: { createdAt: "desc" },
    take: 10,
  });
}
