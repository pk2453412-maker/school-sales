import { NextResponse } from "next/server";
import { getAuthorizedPaymentEvidence } from "@/features/payment-verification/payment.service";
import { requireUser } from "@/lib/permissions";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const user = await requireUser();
  const evidence = await getAuthorizedPaymentEvidence(id, user.id, user.role);
  if (!evidence) return new NextResponse("Not found", { status: 404 });
  const filename = evidence.fileName.replace(/[^A-Z0-9._-]/gi, "_");
  return new NextResponse(Buffer.from(evidence.bytes), {
    headers: {
      "Content-Type": evidence.mimeType,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
