"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/permissions";
import { MAX_IMPORT_ROWS } from "@/features/leads/lead.constants";
import {
  previewLeadCsv,
  processLeadImport,
} from "@/features/leads/services/import.service";
import { consumeLeadRateLimit } from "@/features/leads/services/rate-limit.service";

export async function previewPartnerLeadImportAction(formData: FormData) {
  const user = await requireUser("SALES_PARTNER");
  const partnerId = user.salesPartner?.id;
  if (!partnerId) {
    return {
      kind: "error" as const,
      message: "Your partner profile is unavailable.",
    };
  }
  if (!(await consumeLeadRateLimit(user.id, "import-preview", 10))) {
    return {
      kind: "error" as const,
      message: "Too many import attempts. Wait a little while and try again.",
    };
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return { kind: "error" as const, message: "Choose a CSV file to preview." };
  }
  try {
    return await previewLeadCsv(file, partnerId);
  } catch (error) {
    const errorType = error instanceof Error ? error.name : "UnknownError";
    console.error(`Lead import preview failed (${errorType}).`);
    return {
      kind: "error" as const,
      message: "We couldn't read this CSV. Check the file and try again.",
    };
  }
}

const importRowsSchema = z.object({
  requestKey: z.string().uuid(),
  fileName: z.string().trim().min(1).max(255),
  rows: z
    .array(
      z.object({
        rowNumber: z
          .number()
          .int()
          .min(2)
          .max(MAX_IMPORT_ROWS + 1),
        fields: z.record(z.string(), z.string()),
      }),
    )
    .max(MAX_IMPORT_ROWS),
});

export async function confirmPartnerLeadImportAction(input: unknown) {
  const user = await requireUser("SALES_PARTNER");
  const partnerId = user.salesPartner?.id;
  if (!partnerId) {
    return {
      kind: "error" as const,
      message: "Your partner profile is unavailable.",
    };
  }
  if (!(await consumeLeadRateLimit(user.id, "import-confirm", 10))) {
    return {
      kind: "error" as const,
      message: "Too many import attempts. Wait a little while and try again.",
    };
  }

  const parsed = importRowsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      kind: "error" as const,
      message: "This import preview is invalid. Upload the CSV again.",
    };
  }
  if (
    new Set(parsed.data.rows.map((row) => row.rowNumber)).size !==
    parsed.data.rows.length
  ) {
    return {
      kind: "error" as const,
      message:
        "This import preview contains repeated rows. Upload the CSV again.",
    };
  }

  try {
    const result = await processLeadImport({
      importedById: user.id,
      partnerId,
      fileName: parsed.data.fileName,
      requestKey: parsed.data.requestKey,
      rows: parsed.data.rows,
    });
    if (result.kind === "success") {
      revalidatePath("/partner/leads");
      revalidatePath("/partner/dashboard");
    }
    return result;
  } catch (error) {
    const errorType = error instanceof Error ? error.name : "UnknownError";
    console.error(`Lead import confirmation failed (${errorType}).`);
    return {
      kind: "error" as const,
      message: "The import could not be completed. Please try again.",
    };
  }
}
