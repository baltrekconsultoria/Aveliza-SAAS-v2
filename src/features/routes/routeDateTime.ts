import { Temporal } from "temporal-polyfill";

export const ROUTE_BUSINESS_TIME_ZONE = "America/Lima";

const DATETIME_LOCAL_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

function pad(value: number, length = 2): string {
  return String(value).padStart(length, "0");
}

function datetimeLocalFromZoned(
  zonedDateTime: Temporal.ZonedDateTime,
): string {
  return `${pad(zonedDateTime.year, 4)}-${pad(zonedDateTime.month)}-${pad(zonedDateTime.day)}T${pad(zonedDateTime.hour)}:${pad(zonedDateTime.minute)}`;
}

/** Interprets a datetime-local value as the Route business time in Lima. */
export function datetimeLocalLimaToIso(value: string): string {
  if (!DATETIME_LOCAL_PATTERN.test(value)) {
    throw new RangeError("La fecha y hora debe tener formato YYYY-MM-DDTHH:mm.");
  }
  const plainDateTime = Temporal.PlainDateTime.from(value);
  return plainDateTime
    .toZonedDateTime(ROUTE_BUSINESS_TIME_ZONE)
    .toInstant()
    .toString({ fractionalSecondDigits: 3 });
}

/** Projects a backend timestamptz into the datetime-local value used by Lima. */
export function isoToDatetimeLocalLima(value: string | null): string {
  if (value === null) return "";
  return datetimeLocalFromZoned(
    Temporal.Instant.from(value).toZonedDateTimeISO(ROUTE_BUSINESS_TIME_ZONE),
  );
}

/** Formats a backend timestamptz for the T1 UI in the Route business time zone. */
export function formatRouteDateTimeLima(value: string | null): string {
  if (value === null) return "—";
  const zonedDateTime = Temporal.Instant.from(value).toZonedDateTimeISO(
    ROUTE_BUSINESS_TIME_ZONE,
  );
  return `${pad(zonedDateTime.day)}/${pad(zonedDateTime.month)}/${pad(zonedDateTime.year, 4)}, ${pad(zonedDateTime.hour)}:${pad(zonedDateTime.minute)}`;
}
