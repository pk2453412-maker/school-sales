import type { LeadPriority, LeadSource, LeadStatus } from "@prisma/client";

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  NEW: "New Lead",
  CONTACTED: "Contacted",
  INTERESTED: "Interested",
  DEMO_SCHEDULED: "Demo Scheduled",
  NEGOTIATION: "Negotiation",
  CLOSED_WON: "Converted",
  CLOSED_LOST: "Not Interested",
};

export const LEAD_SOURCE_LABELS: Record<LeadSource, string> = {
  SELF_GENERATED: "Self-generated",
  COMPANY_ASSIGNED: "Company-assigned",
  REFERRAL: "Referral",
  WEBSITE_ENQUIRY: "Website enquiry",
};

export const LEAD_PRIORITY_LABELS: Record<LeadPriority, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
};

export const PARTNER_EDITABLE_STATUSES = [
  "NEW",
  "CONTACTED",
  "INTERESTED",
  "NEGOTIATION",
  "CLOSED_LOST",
] as const satisfies readonly LeadStatus[];

export const LEAD_PAGE_SIZE = 20;
export const MAX_IMPORT_ROWS = 500;
export const MAX_IMPORT_FILE_BYTES = 750_000;
