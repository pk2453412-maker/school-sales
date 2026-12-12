import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/permissions";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "@/features/notifications/notification.service";

const payloadSchema = z.object({
  notificationId: z.string().trim().min(1).optional(),
  all: z.boolean().optional(),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.status !== "ACTIVE") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  const parsed = payloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  if (parsed.data.all) {
    await markAllNotificationsRead(user.id);
  } else if (parsed.data.notificationId) {
    await markNotificationRead(user.id, parsed.data.notificationId);
  } else {
    return NextResponse.json(
      { error: "Provide notificationId or all: true" },
      { status: 400 },
    );
  }

  return NextResponse.json({ ok: true });
}
