import { getPartnerDemoForCalendar } from "@/features/demos/demo.service";

function escapeCalendarText(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r/g, "")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function formatUtcDate(date: Date) {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const booking = await getPartnerDemoForCalendar(id);
  if (!booking || booking.status !== "SCHEDULED") {
    return new Response("Demo not found.", {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  const end = new Date(
    booking.scheduledAt.getTime() + booking.durationMinutes * 60_000,
  );
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ArclivoLabs//Sales Portal//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${booking.id}@arclivolabs-sales`,
    `DTSTAMP:${formatUtcDate(new Date())}`,
    `DTSTART:${formatUtcDate(booking.scheduledAt)}`,
    `DTEND:${formatUtcDate(end)}`,
    `SUMMARY:${escapeCalendarText(`School ERP demonstration - ${booking.lead.schoolName}`)}`,
    `DESCRIPTION:${escapeCalendarText(`Demo ${booking.bookingCode} (${booking.demoType.toLowerCase().replaceAll("_", " ")}).`)}`,
    ...(booking.meetingUrl
      ? [`URL:${escapeCalendarText(booking.meetingUrl)}`]
      : []),
    ...(booking.meetingLocation
      ? [`LOCATION:${escapeCalendarText(booking.meetingLocation)}`]
      : booking.lead.city
        ? [`LOCATION:${escapeCalendarText(booking.lead.city)}`]
        : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return new Response(`${lines.join("\r\n")}\r\n`, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${booking.bookingCode}.ics"`,
      "Content-Type": "text/calendar; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
