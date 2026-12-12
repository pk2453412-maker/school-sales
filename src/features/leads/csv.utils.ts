import { parse } from "csv-parse/sync";

export type LeadCsvParseResult =
  | { kind: "success"; headers: string[]; rows: string[][] }
  | { kind: "error"; message: string };

function normalizeHeader(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

export function parseLeadCsvText(
  text: string,
  maxRows: number,
): LeadCsvParseResult {
  if (text.includes("\0")) {
    return {
      kind: "error",
      message: "The selected file is not valid CSV text.",
    };
  }

  let records: string[][];
  try {
    records = parse(text, {
      bom: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: false,
      max_record_size: 16_384,
    }) as string[][];
  } catch {
    return {
      kind: "error",
      message:
        "The CSV is malformed. Check its rows and quoting, then try again.",
    };
  }

  if (records.length < 2) {
    return {
      kind: "error",
      message: "Add a header row and at least one school.",
    };
  }
  if (records.length - 1 > maxRows) {
    return {
      kind: "error",
      message: `Imports are limited to ${maxRows} schools at a time.`,
    };
  }

  const headers = records[0].map(normalizeHeader);
  if (new Set(headers).size !== headers.length) {
    return {
      kind: "error",
      message: "The CSV contains duplicate column names.",
    };
  }
  if (!["school_name", "phone", "city"].every((key) => headers.includes(key))) {
    return {
      kind: "error",
      message: "The CSV must include school_name, phone and city columns.",
    };
  }

  return { kind: "success", headers, rows: records.slice(1) };
}
