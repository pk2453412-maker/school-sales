"use client";

import { useState, useTransition, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileUp,
  LoaderCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  confirmPartnerLeadImportAction,
  previewPartnerLeadImportAction,
} from "@/features/leads/actions/import-leads";
import type {
  LeadImportPreview,
  LeadImportReport,
} from "@/features/leads/lead.types";
import { normalizeCsvExportCell } from "@/features/leads/lead.utils";

type PreviewResult = Awaited<ReturnType<typeof previewPartnerLeadImportAction>>;
type ImportResult = Awaited<ReturnType<typeof confirmPartnerLeadImportAction>>;

export function LeadImport() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [preview, setPreview] = useState<LeadImportPreview | null>(null);
  const [requestKey, setRequestKey] = useState("");
  const [report, setReport] = useState<LeadImportReport | null>(null);
  const [error, setError] = useState("");

  function previewFile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setError("");
    setReport(null);
    startTransition(async () => {
      try {
        const result: PreviewResult =
          await previewPartnerLeadImportAction(formData);
        if (result.kind === "error") {
          setError(result.message);
          setPreview(null);
          return;
        }
        setPreview(result.preview);
        setRequestKey(crypto.randomUUID());
      } catch {
        setError("Network error. Please try uploading the CSV again.");
      }
    });
  }

  function confirmImport() {
    if (!preview || !requestKey) return;
    setError("");
    startTransition(async () => {
      try {
        const result: ImportResult = await confirmPartnerLeadImportAction({
          requestKey,
          fileName: preview.fileName,
          rows: preview.rows.map(({ rowNumber, fields }) => ({
            rowNumber,
            fields,
          })),
        });
        if (result.kind === "error") {
          setError(result.message);
          return;
        }
        if (result.kind === "processing") {
          setError(
            "This import is already processing. Please wait a moment before checking again.",
          );
          return;
        }
        setReport(result.report);
        setPreview(null);
        toast.success("CSV import finished.");
        router.refresh();
      } catch {
        setError(
          "Network error. If the import may have started, wait briefly before retrying.",
        );
      }
    });
  }

  function downloadErrorReport() {
    if (!report?.errors.length) return;
    const lines = [
      ["row_number", "error_code", "message"]
        .map((cell) => normalizeCsvExportCell(cell))
        .join(","),
      ...report.errors.map((item) =>
        [String(item.rowNumber), item.errorCode, item.errorMessage]
          .map((cell) => normalizeCsvExportCell(cell))
          .join(","),
      ),
    ];
    const blob = new Blob([lines.join("\r\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "school-lead-import-errors.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function startOver() {
    setPreview(null);
    setReport(null);
    setRequestKey("");
    setError("");
  }

  return (
    <div className="space-y-5">
      {!preview && !report && (
        <Card className="space-y-5 p-4 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
              <FileUp className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-semibold">Upload a school list</h2>
              <p className="text-secondary mt-1 text-sm leading-6">
                Choose a CSV with up to 500 schools. We’ll validate each row and
                check for duplicates before importing.
              </p>
            </div>
          </div>

          <Link
            href="/partner/leads/import/template"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <Download className="size-4" aria-hidden="true" />
            Download CSV template
          </Link>

          <form onSubmit={previewFile} className="space-y-4">
            <label
              htmlFor="lead-csv"
              className="grid gap-1.5 text-sm font-medium"
            >
              CSV file
              <Input
                id="lead-csv"
                name="file"
                type="file"
                accept=".csv,text/csv"
                required
                disabled={pending}
                className="h-auto min-h-11 py-2"
              />
            </label>
            <Button type="submit" disabled={pending}>
              {pending ? (
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <FileUp className="size-4" aria-hidden="true" />
              )}
              {pending ? "Checking file..." : "Preview import"}
            </Button>
          </form>
        </Card>
      )}

      {preview && (
        <div className="space-y-4">
          <Card className="p-4 sm:p-6">
            <h2 className="font-semibold">Import preview</h2>
            <p className="text-secondary mt-1 text-sm">{preview.fileName}</p>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                ["Total rows", preview.totalRows],
                ["Ready to import", preview.validRows],
                ["Duplicates", preview.duplicateRows],
                ["Possible matches", preview.possibleDuplicates],
                ["Invalid", preview.invalidRows],
              ].map(([label, count]) => (
                <div key={label} className="bg-muted/60 rounded-lg p-3">
                  <p className="text-secondary text-xs">{label}</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {count}
                  </p>
                </div>
              ))}
            </div>
            <p className="text-secondary mt-4 text-sm">
              Confirmed duplicates will be skipped. Possible matches and invalid
              rows will not be imported and will be included in the report.
            </p>
          </Card>

          <Card className="overflow-hidden">
            <div className="divide-border max-h-[28rem] divide-y overflow-y-auto">
              {preview.rows.map((row) => (
                <div
                  key={row.rowNumber}
                  className="flex items-start justify-between gap-3 p-4"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      Row {row.rowNumber}:{" "}
                      {row.fields.schoolName || "School name missing"}
                    </p>
                    <p className="text-secondary mt-1 text-xs">
                      {[row.fields.city, row.fields.primaryPhone]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {row.errors.length > 0 && (
                      <p className="text-warning mt-1 text-xs">
                        {row.errors.join(" ")}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0">
                    {row.valid && row.duplicate === "none" ? (
                      <CheckCircle2
                        className="text-success size-5"
                        aria-label="Ready to import"
                      />
                    ) : (
                      <AlertCircle
                        className={`size-5 ${row.valid ? "text-warning" : "text-danger"}`}
                        aria-label={
                          row.valid ? "Duplicate review" : "Invalid row"
                        }
                      />
                    )}
                  </span>
                </div>
              ))}
            </div>
          </Card>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={startOver}
            >
              Choose another file
            </Button>
            <Button
              type="button"
              disabled={pending || preview.validRows === 0}
              onClick={confirmImport}
            >
              {pending && (
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
              )}
              {pending ? "Importing..." : `Import ${preview.validRows} schools`}
            </Button>
          </div>
        </div>
      )}

      {report && (
        <Card className="space-y-5 p-4 sm:p-6">
          <div>
            <div className="flex items-center gap-2">
              <CheckCircle2
                className="text-success size-5"
                aria-hidden="true"
              />
              <h2 className="font-semibold">Import report</h2>
            </div>
            <p className="text-secondary mt-1 text-sm">
              Import reference {report.jobId}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Imported", report.successfulRows],
              ["Duplicates skipped", report.duplicateRows],
              ["Needs review", report.reviewRows],
              [
                "Invalid / failed",
                Math.max(0, report.failedRows - report.reviewRows),
              ],
            ].map(([label, count]) => (
              <div key={label} className="bg-muted/60 rounded-lg p-3">
                <p className="text-secondary text-xs">{label}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {count}
                </p>
              </div>
            ))}
          </div>
          {report.errors.length > 0 && (
            <div className="space-y-3">
              <div className="divide-border border-border max-h-64 divide-y overflow-y-auto rounded-lg border">
                {report.errors.map((item) => (
                  <p
                    key={`${item.rowNumber}-${item.errorCode}`}
                    className="p-3 text-sm"
                  >
                    Row {item.rowNumber}: {item.errorMessage}
                  </p>
                ))}
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={downloadErrorReport}
              >
                <Download className="size-4" aria-hidden="true" />
                Download error report
              </Button>
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            <Link
              href="/partner/leads"
              className={buttonVariants({ variant: "primary" })}
            >
              View my leads
            </Link>
            <Button type="button" variant="outline" onClick={startOver}>
              Import another file
            </Button>
          </div>
        </Card>
      )}

      {error && (
        <p
          role="alert"
          className="bg-danger/10 text-danger rounded-lg p-3 text-sm"
        >
          {error}
        </p>
      )}
      <p className="sr-only" aria-live="polite">
        {pending ? "Processing CSV import" : ""}
      </p>
    </div>
  );
}
