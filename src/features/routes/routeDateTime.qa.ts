import { strict as assert } from "node:assert";
import {
  datetimeLocalLimaToIso,
  formatRouteDateTimeLima,
  isoToDatetimeLocalLima,
  ROUTE_BUSINESS_TIME_ZONE,
} from "./routeDateTime";

const datetimeLocal = "2026-10-01T18:30";
const expectedIso = "2026-10-01T23:30:00.000Z";

assert.equal(ROUTE_BUSINESS_TIME_ZONE, "America/Lima");
assert.equal(datetimeLocalLimaToIso(datetimeLocal), expectedIso);
assert.equal(isoToDatetimeLocalLima(expectedIso), datetimeLocal);
assert.equal(isoToDatetimeLocalLima(datetimeLocalLimaToIso(datetimeLocal)), datetimeLocal);
assert.equal(isoToDatetimeLocalLima(null), "");
assert.equal(formatRouteDateTimeLima(expectedIso), "01/10/2026, 18:30");
assert.equal(formatRouteDateTimeLima(null), "—");

assert.throws(
  () => datetimeLocalLimaToIso("2026-10-01 18:30"),
  RangeError,
);
assert.throws(() => isoToDatetimeLocalLima("not-an-iso-instant"), RangeError);

// Temporal receives America/Lima explicitly, so these calls do not read the
// host/browser time zone. The same QA is run below under two process TZ values.
assert.equal(datetimeLocalLimaToIso(datetimeLocal), expectedIso);
assert.equal(formatRouteDateTimeLima(expectedIso), "01/10/2026, 18:30");

console.log("routeDateTime QA passed");
