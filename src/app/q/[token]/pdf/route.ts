import { NextResponse } from "next/server";
import { getPublicQuotationDownload } from "@/features/pricing/quotation.service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const pdf = await getPublicQuotationDownload(token);
  if (!pdf) return new NextResponse("Not found", { status: 404 });

  return new NextResponse(Buffer.from(pdf.bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${pdf.quotationNumber}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
