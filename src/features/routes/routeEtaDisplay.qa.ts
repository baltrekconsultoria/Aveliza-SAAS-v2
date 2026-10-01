import { strict as assert } from "node:assert";
import { buildRouteEtaDisplay } from "./routeEtaDisplay";

const t1At = "2026-10-01T23:30:00.000Z";
const driverAt = "2026-10-02T01:15:00.000Z";

// D1 — no ETA.
const noEta = buildRouteEtaDisplay({ effectiveAt: null, t1At: null, driverAt: null });
assert.equal(noEta.effective, "—");
assert.equal(noEta.source, "none");
assert.equal(noEta.sourceLabel, null);

// D2 — ETA only from T1.
const t1Eta = buildRouteEtaDisplay({ effectiveAt: t1At, t1At, driverAt: null });
assert.equal(t1Eta.effective, "01/10/2026, 18:30");
assert.equal(t1Eta.source, "t1");
assert.equal(t1Eta.sourceLabel, "Programada por T1");

// D3 — driver ETA supersedes the planned ETA returned as effective by backend.
const overriddenEta = buildRouteEtaDisplay({ effectiveAt: driverAt, t1At, driverAt });
assert.equal(overriddenEta.effective, "01/10/2026, 20:15");
assert.equal(overriddenEta.source, "driver_override");
assert.equal(overriddenEta.sourceLabel, "Modificada por chofer");
assert.equal(overriddenEta.t1, "01/10/2026, 18:30");
assert.equal(overriddenEta.driver, "01/10/2026, 20:15");

// D4 — ETA only from driver.
const driverEta = buildRouteEtaDisplay({ effectiveAt: driverAt, t1At: null, driverAt });
assert.equal(driverEta.effective, "01/10/2026, 20:15");
assert.equal(driverEta.source, "driver");
assert.equal(driverEta.sourceLabel, "Informada por chofer");

// D5/D6 — this UTC instant is formatted in Lima, independently of host TZ.
for (const hostTimeZone of ["UTC", "Pacific/Auckland"]) {
  process.env.TZ = hostTimeZone;
  assert.equal(
    buildRouteEtaDisplay({ effectiveAt: t1At, t1At: null, driverAt: null }).effective,
    "01/10/2026, 18:30",
  );
}

console.log("route ETA display QA passed");
