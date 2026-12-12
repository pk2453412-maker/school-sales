import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_ROWS,
} from "@/features/leads/lead.constants";
import type {
  LeadFormValues,
  ParsedLeadForm,
} from "@/features/leads/lead.validation";
import { leadFormSchema } from "@/features/leads/lead.validation";
import {
  getLeadIdentity,
  findLeadDuplicates,
} from "@/features/leads/services/duplicate.service";
import { createPartnerLead } from "@/features/leads/services/lead.mutation.service";
import { requestDuplicateReview } from "@/features/leads/services/duplicate-review.service";
import { parseLeadCsvText } from "@/features/leads/csv.utils";
import type {
  LeadImportPreview,
  LeadImportPreviewRow,
  LeadImportReport,
} from "@/features/leads/lead.types";

export const LEAD_IMPORT_CSV_COLUMNS = [
  "school_name",
  "phone",
  "city",
  "state",
  "district",
  "contact_person",
  "designation",
  "email",
  "website",
  "student_count",
  "school_type",
  "udise_code",
  "notes",
] as const;

const HEADER_TO_FIELD: Record<string, keyof LeadFormValues> = {
  school_name: "schoolName",
  phone: "primaryPhone",
  city: "city",
  state: "state",
  district: "district",
  contact_person: "contactPersonName",
  designation: "contactPersonRole",
  email: "email",
  website: "website",
  student_count: "studentCount",
  school_type: "schoolType",
  udise_code: "udiseCode",
  notes: "notes",
};

export type LeadImportPreviewResult =
  | { kind: "success"; preview: LeadImportPreview }
  | { kind: "error"; message: string };

async function getImportLimits() {
  const [fileSetting, rowSetting] = await Promise.all([
    db.systemSetting.findUnique({
      where: { key: "leads.maxImportFileBytes" },
      select: { value: true },
    }),
    db.systemSetting.findUnique({
      where: { key: "leads.maxImportRows" },
      select: { value: true },
    }),
  ]);
  const configuredBytes = fileSetting?.value;
  const configuredRows = rowSetting?.value;
  return {
    fileBytes:
      typeof configuredBytes === "number" &&
      Number.isInteger(configuredBytes) &&
      configuredBytes >= 10_000 &&
      configuredBytes <= MAX_IMPORT_FILE_BYTES
        ? configuredBytes
        : MAX_IMPORT_FILE_BYTES,
    rows:
      typeof configuredRows === "number" &&
      Number.isInteger(configuredRows) &&
      configuredRows >= 1 &&
      configuredRows <= MAX_IMPORT_ROWS
        ? configuredRows
        : MAX_IMPORT_ROWS,
  };
}

function sanitizeFileName(name: string) {
  return (
    name
      .split(/[\\/]/)
      .pop()
      ?.replace(/[^\p{L}\p{N}._ -]/gu, "")
      .slice(0, 255) || "school-leads.csv"
  );
}

function safeRowFields(row: string[], headers: string[]): LeadFormValues {
  const fields: Record<string, string> = { ...EMPTY_FORM_FIELDS };
  headers.forEach((header, index) => {
    const field = HEADER_TO_FIELD[header];
    if (field) fields[field] = row[index] ?? "";
  });
  return fields as LeadFormValues;
}

const EMPTY_FORM_FIELDS: Record<string, string> = {
  schoolName: "",
  primaryPhone: "",
  city: "",
  contactPersonName: "",
  contactPersonRole: "",
  alternatePhone: "",
  email: "",
  website: "",
  schoolType: "",
  state: "",
  district: "",
  address: "",
  pinCode: "",
  udiseCode: "",
  studentCount: "",
  existingSoftware: "",
  requirements: "",
  notes: "",
  priority: "MEDIUM",
};

function identityFingerprint(input: ParsedLeadForm) {
  const identity = getLeadIdentity(input);
  if (identity.udiseCode) return `udise|${identity.udiseCode}`;
  if (identity.normalizedAddress) {
    return [
      identity.normalizedSchoolName,
      identity.normalizedCity,
      identity.normalizedState ?? "",
      identity.normalizedAddress,
    ].join("|");
  }
  return [
    identity.normalizedSchoolName,
    identity.normalizedCity,
    identity.normalizedPhone,
  ].join("|");
}

export async function previewLeadCsv(
  file: File,
  partnerId: string,
): Promise<LeadImportPreviewResult> {
  const limits = await getImportLimits();
  const fileName = sanitizeFileName(file.name);
  if (!fileName.toLowerCase().endsWith(".csv")) {
    return { kind: "error", message: "Choose a .csv file." };
  }
  if (file.size === 0 || file.size > limits.fileBytes) {
    return {
      kind: "error",
      message: `Choose a CSV file smaller than ${Math.floor(limits.fileBytes / 1000)} KB.`,
    };
  }
  if (
    file.type &&
    !["text/csv", "text/plain", "application/vnd.ms-excel"].includes(
      file.type.split(";")[0].trim().toLowerCase(),
    )
  ) {
    return {
      kind: "error",
      message: "The selected file is not a supported CSV.",
    };
  }

  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(
      await file.arrayBuffer(),
    );
  } catch {
    return { kind: "error", message: "The CSV must use UTF-8 text encoding." };
  }
  const parsedCsv = parseLeadCsvText(text, limits.rows);
  if (parsedCsv.kind === "error") return parsedCsv;

  const rows: LeadImportPreviewRow[] = [];
  const seen = new Set<string>();
  for (const [index, row] of parsedCsv.rows.entries()) {
    const fields = safeRowFields(row, parsedCsv.headers);
    const validation = leadFormSchema.safeParse(fields);
    if (!validation.success) {
      rows.push({
        rowNumber: index + 2,
        fields,
        valid: false,
        duplicate: "none",
        errors: validation.error.issues
          .slice(0, 3)
          .map((issue) => issue.message),
      });
      continue;
    }

    const fingerprint = identityFingerprint(validation.data);
    if (seen.has(fingerprint)) {
      rows.push({
        rowNumber: index + 2,
        fields,
        valid: true,
        duplicate: "confirmed",
        errors: ["Duplicate row in this CSV."],
      });
      continue;
    }
    seen.add(fingerprint);
    rows.push({
      rowNumber: index + 2,
      fields,
      valid: true,
      duplicate: "none",
      errors: [],
    });
  }

  const candidates = rows.filter(
    (row) => row.valid && row.duplicate === "none",
  );
  for (let offset = 0; offset < candidates.length; offset += 10) {
    const batch = candidates.slice(offset, offset + 10);
    const results = await Promise.all(
      batch.map(async (row) => {
        const parsed = leadFormSchema.parse(row.fields);
        const duplicate = await findLeadDuplicates(
          db,
          getLeadIdentity(parsed),
          partnerId,
        );
        return { row, duplicate };
      }),
    );
    for (const { row, duplicate } of results) {
      if (duplicate.kind === "own" || duplicate.kind === "confirmed") {
        row.duplicate = "confirmed";
        row.errors = ["This school is already registered."];
      } else if (duplicate.kind === "possible") {
        row.duplicate = "possible";
        row.errors = [
          "This may match an existing school; administrator review is recommended.",
        ];
      }
    }
  }

  return {
    kind: "success",
    preview: {
      fileName,
      totalRows: rows.length,
      validRows: rows.filter((row) => row.valid && row.duplicate === "none")
        .length,
      duplicateRows: rows.filter((row) => row.duplicate === "confirmed").length,
      possibleDuplicates: rows.filter((row) => row.duplicate === "possible")
        .length,
      invalidRows: rows.filter((row) => !row.valid).length,
      rows,
    },
  };
}

export type LeadImportResult =
  | { kind: "success"; report: LeadImportReport }
  | { kind: "processing"; jobId: string }
  | { kind: "error"; message: string };

export async function processLeadImport(input: {
  importedById: string;
  partnerId: string;
  fileName: string;
  requestKey: string;
  rows: { rowNumber: number; fields: Record<string, string> }[];
}): Promise<LeadImportResult> {
  const limits = await getImportLimits();
  if (input.rows.length > limits.rows) {
    return {
      kind: "error",
      message: `Imports are limited to ${limits.rows} schools at a time.`,
    };
  }
  let job;
  try {
    job = await db.leadImportJob.create({
      data: {
        importedById: input.importedById,
        partnerId: input.partnerId,
        originalFileName: sanitizeFileName(input.fileName),
        requestKey: input.requestKey,
        totalRows: input.rows.length,
        status: "PROCESSING",
      },
      select: { id: true },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const existing = await db.leadImportJob.findUnique({
        where: { requestKey: input.requestKey },
        select: {
          id: true,
          importedById: true,
          partnerId: true,
          status: true,
          totalRows: true,
          successfulRows: true,
          duplicateRows: true,
          failedRows: true,
          errors: {
            select: { rowNumber: true, errorCode: true, errorMessage: true },
            orderBy: { rowNumber: "asc" },
          },
        },
      });
      if (
        !existing ||
        existing.importedById !== input.importedById ||
        existing.partnerId !== input.partnerId
      ) {
        return {
          kind: "error",
          message: "This import request is unavailable.",
        };
      }
      if (existing.status === "PROCESSING" || existing.status === "PENDING") {
        return { kind: "processing", jobId: existing.id };
      }
      return {
        kind: "success",
        report: {
          jobId: existing.id,
          totalRows: existing.totalRows,
          successfulRows: existing.successfulRows,
          duplicateRows: existing.duplicateRows,
          failedRows: existing.failedRows,
          reviewRows: existing.errors.filter(
            (item) => item.errorCode === "REVIEW_REQUIRED",
          ).length,
          errors: existing.errors,
        },
      };
    }
    throw error;
  }

  let successfulRows = 0;
  let duplicateRows = 0;
  let failedRows = 0;
  let reviewRows = 0;
  let systemFailure = false;
  const errors: LeadImportReport["errors"] = [];

  for (const [index, row] of input.rows.entries()) {
    const parsed = leadFormSchema.safeParse(row.fields);
    if (!parsed.success) {
      failedRows += 1;
      errors.push({
        rowNumber: row.rowNumber,
        errorCode: "INVALID_ROW",
        errorMessage:
          parsed.error.issues[0]?.message ?? "Row validation failed.",
      });
      continue;
    }

    let result: Awaited<ReturnType<typeof createPartnerLead>>;
    try {
      result = await createPartnerLead(
        parsed.data,
        input.importedById,
        input.partnerId,
        false,
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        duplicateRows += 1;
        continue;
      }

      const errorType = error instanceof Error ? error.name : "UnknownError";
      console.error(`Lead import row failed (${errorType}).`);
      systemFailure = true;
      for (const failedRow of input.rows.slice(index)) {
        failedRows += 1;
        errors.push({
          rowNumber: failedRow.rowNumber,
          errorCode: "IMPORT_FAILED",
          errorMessage:
            "This row could not be imported because the import was interrupted.",
        });
      }
      break;
    }
    if (result.kind === "success") {
      successfulRows += 1;
    } else if (
      result.kind === "own_duplicate" ||
      result.kind === "confirmed_duplicate"
    ) {
      duplicateRows += 1;
    } else if (result.kind === "possible_duplicate") {
      let reviewResult: Awaited<ReturnType<typeof requestDuplicateReview>>;
      try {
        reviewResult = await requestDuplicateReview(
          parsed.data,
          "Possible duplicate detected during CSV import; review requested.",
          input.importedById,
          input.partnerId,
        );
      } catch (error) {
        const errorType = error instanceof Error ? error.name : "UnknownError";
        console.error(`Lead duplicate review request failed (${errorType}).`);
        systemFailure = true;
        for (const failedRow of input.rows.slice(index)) {
          failedRows += 1;
          errors.push({
            rowNumber: failedRow.rowNumber,
            errorCode: "IMPORT_FAILED",
            errorMessage:
              "This row could not be imported because the import was interrupted.",
          });
        }
        break;
      }
      if (
        reviewResult.kind === "requested" ||
        reviewResult.kind === "already_requested"
      ) {
        failedRows += 1;
        reviewRows += 1;
        errors.push({
          rowNumber: row.rowNumber,
          errorCode: "REVIEW_REQUIRED",
          errorMessage: "Possible duplicate; administrator review requested.",
        });
      } else {
        duplicateRows += 1;
      }
    } else {
      failedRows += 1;
      errors.push({
        rowNumber: row.rowNumber,
        errorCode: "IMPORT_FAILED",
        errorMessage: "This row could not be imported.",
      });
    }
  }

  const status = systemFailure
    ? "FAILED"
    : duplicateRows || failedRows
      ? "COMPLETED_WITH_ERRORS"
      : "COMPLETED";
  await db.$transaction(async (tx) => {
    if (errors.length) {
      await tx.leadImportError.createMany({
        data: errors.map((error) => ({
          importJobId: job.id,
          rowNumber: error.rowNumber,
          errorCode: error.errorCode,
          errorMessage: error.errorMessage,
        })),
      });
    }
    await tx.leadImportJob.update({
      where: { id: job.id },
      data: {
        successfulRows,
        duplicateRows,
        failedRows,
        status,
        completedAt: new Date(),
      },
    });
  });

  return {
    kind: "success",
    report: {
      jobId: job.id,
      totalRows: input.rows.length,
      successfulRows,
      duplicateRows,
      failedRows,
      reviewRows,
      errors,
    },
  };
}
