const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

function getDateTimeParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const value = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  return {
    year: value("year"),
    month: value("month"),
    day: value("day"),
    hour: value("hour"),
    minute: value("minute"),
    second: value("second"),
  };
}

export function getDateInTimeZone(date: Date, timeZone: string): string {
  const { year, month, day } = getDateTimeParts(date, timeZone);
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function getTimeInTimeZone(date: Date, timeZone: string): string {
  const { hour, minute } = getDateTimeParts(date, timeZone);
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function addCalendarDays(date: string, days: number): string {
  const match = DATE_PATTERN.exec(date);
  if (!match) throw new RangeError("Enter a valid calendar date.");
  const [, year, month, day] = match;
  const value = new Date(
    Date.UTC(Number(year), Number(month) - 1, Number(day)),
  );
  if (
    value.getUTCFullYear() !== Number(year) ||
    value.getUTCMonth() !== Number(month) - 1 ||
    value.getUTCDate() !== Number(day)
  ) {
    throw new RangeError("Enter a valid calendar date.");
  }
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function dateTimeInTimeZoneToUtc(
  date: string,
  time: string,
  timeZone: string,
): Date {
  const dateMatch = DATE_PATTERN.exec(date);
  const timeMatch = TIME_PATTERN.exec(time);
  if (!dateMatch || !timeMatch) {
    throw new RangeError("Enter a valid date and time.");
  }
  const [, yearText, monthText, dayText] = dateMatch;
  const [, hourText, minuteText] = timeMatch;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const targetLocalTime = Date.UTC(year, month - 1, day, hour, minute);
  const calendarDate = new Date(targetLocalTime);
  if (
    calendarDate.getUTCFullYear() !== year ||
    calendarDate.getUTCMonth() !== month - 1 ||
    calendarDate.getUTCDate() !== day
  ) {
    throw new RangeError("Enter a valid calendar date.");
  }

  let guess = targetLocalTime;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = getDateTimeParts(new Date(guess), timeZone);
    const localAsUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    );
    const next = guess + (targetLocalTime - localAsUtc);
    if (next === guess) break;
    guess = next;
  }

  const resolved = getDateTimeParts(new Date(guess), timeZone);
  if (
    resolved.year !== year ||
    resolved.month !== month ||
    resolved.day !== day ||
    resolved.hour !== hour ||
    resolved.minute !== minute
  ) {
    throw new RangeError("That local time does not exist in this timezone.");
  }
  return new Date(guess);
}

export function getBusinessDayRange(
  date: string,
  timeZone: string,
): { start: Date; end: Date } {
  const start = dateTimeInTimeZoneToUtc(date, "00:00", timeZone);
  const end = dateTimeInTimeZoneToUtc(
    addCalendarDays(date, 1),
    "00:00",
    timeZone,
  );
  return { start, end };
}
