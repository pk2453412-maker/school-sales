import { NextResponse } from "next/server";
import { requireUser } from "@/lib/permissions";
import { getAuthorizedProfilePhoto } from "@/features/partners/partner.service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ partnerId: string }> },
) {
  const { partnerId } = await params;
  const user = await requireUser();
  const photo = await getAuthorizedProfilePhoto(partnerId, {
    role: user.role,
    partnerId: user.salesPartner?.id,
  });
  if (!photo) return new NextResponse("Not found", { status: 404 });

  return new NextResponse(Buffer.from(photo.bytes), {
    headers: {
      "Content-Type": photo.mimeType,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
