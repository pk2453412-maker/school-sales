import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/permissions";
import { getUserNotifications } from "@/features/notifications/notification.service";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || user.status !== "ACTIVE") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const data = await getUserNotifications(user.id, 25);
    return NextResponse.json(data, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return NextResponse.json(
      { error: "Notifications temporarily unavailable" },
      { status: 503 },
    );
  }
}
