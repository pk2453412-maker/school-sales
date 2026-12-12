import { NextResponse } from "next/server";
import { getAuthorizedQuotationPdf } from "@/features/pricing/quotation.service";
import { requireUser } from "@/lib/permissions";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const user = await requireUser();
  const pdf = await getAuthorizedQuotationPdf(id, user.id);
  if (!pdf) return new NextResponse("Not found", { status: 404 });

  const filename = `${pdf.quotationNumber.replace(/[^A-Z0-9-]/gi, "_")}.pdf`;
  return new NextResponse(Buffer.from(pdf.bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
