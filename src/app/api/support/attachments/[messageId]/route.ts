import { NextResponse } from "next/server";
import { requireUser } from "@/lib/permissions";
import { getAuthorizedSupportAttachment } from "@/features/support/support.service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ messageId: string }> },
) {
  const { messageId } = await params;
  const user = await requireUser();
  const file = await getAuthorizedSupportAttachment(messageId, {
    id: user.id,
    role: user.role,
    partnerId: user.salesPartner?.id,
  });
  if (!file) return new NextResponse("Not found", { status: 404 });

  const safeName = file.fileName.replace(/[^A-Z0-9._-]/gi, "_");
  return new NextResponse(Buffer.from(file.bytes), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
