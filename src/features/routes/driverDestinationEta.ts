const LIMA_TIME_ZONE = "America/Lima";

interface LocalDateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

function parseLocalDateTime(value: string): LocalDateTimeParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;

  const [, yearText, monthText, dayText, hourText, minuteText] = match;
  const parts = {
    year: Number(yearText),
    month: Number(monthText),
    day: Number(dayText),
    hour: Number(hourText),
    minute: Number(minuteText),
  };
  const calendarCheck = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  if (
    parts.hour > 23 ||
    parts.minute > 59 ||
    calendarCheck.getUTCFullYear() !== parts.year ||
    calendarCheck.getUTCMonth() !== parts.month - 1 ||
    calendarCheck.getUTCDate() !== parts.day
  ) {
    return null;
  }
  return parts;
}

function timeZoneParts(date: Date): LocalDateTimeParts {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: LIMA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)]),
  );
  return {
    year: values.year,
    month: values.month,
    day: values.day,
    hour: values.hour,
    minute: values.minute,
  };
}

// A datetime-local input is a civil time with no zone. The Driver always
// declares it in Lima time, regardless of the browser/device time zone.
export function limaLocalDateTimeToIso(value: string): string | null {
  const local = parseLocalDateTime(value);
  if (!local) return null;

  const localAsUtc = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute);
  const formattedAtCandidate = timeZoneParts(new Date(localAsUtc));
  const formattedAsUtc = Date.UTC(
    formattedAtCandidate.year,
    formattedAtCandidate.month - 1,
    formattedAtCandidate.day,
    formattedAtCandidate.hour,
    formattedAtCandidate.minute,
  );
  const offsetMs = formattedAsUtc - localAsUtc;
  return new Date(localAsUtc - offsetMs).toISOString();
}
