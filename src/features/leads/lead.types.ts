import type { LeadFormValues } from "@/features/leads/lead.validation";

export type LeadImportDuplicateState = "none" | "possible" | "confirmed";

export interface LeadImportPreviewRow {
  rowNumber: number;
  fields: LeadFormValues;
  valid: boolean;
  duplicate: LeadImportDuplicateState;
  errors: string[];
}

export interface LeadImportPreview {
  fileName: string;
  totalRows: number;
  validRows: number;
  duplicateRows: number;
  possibleDuplicates: number;
  invalidRows: number;
  rows: LeadImportPreviewRow[];
}

export interface LeadImportReport {
  jobId: string;
  totalRows: number;
  successfulRows: number;
  duplicateRows: number;
  failedRows: number;
  reviewRows: number;
  errors: { rowNumber: number; errorCode: string; errorMessage: string }[];
}
