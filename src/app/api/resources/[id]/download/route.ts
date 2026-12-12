import { NextResponse } from "next/server";
import { requireUser } from "@/lib/permissions";
import { getAuthorizedResourceFile } from "@/features/resources/resource.service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const user = await requireUser();
  const file = await getAuthorizedResourceFile(id, user.role);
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
