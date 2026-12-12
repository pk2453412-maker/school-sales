import { NextResponse } from "next/server";
import { LEAD_IMPORT_CSV_COLUMNS } from "@/features/leads/services/import.service";
import { requireUser } from "@/lib/permissions";

export async function GET() {
  await requireUser("SALES_PARTNER");
  const content = `${LEAD_IMPORT_CSV_COLUMNS.join(",")}\r\n`;
  return new NextResponse(content, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="school-lead-template.csv"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
