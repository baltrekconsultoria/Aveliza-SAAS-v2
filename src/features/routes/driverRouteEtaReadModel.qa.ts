import { strict as assert } from "node:assert";
import { parseDriverRouteDetail } from "./driverRoutesRepositorySupport";

const t1At = "2026-10-01T23:30:00.000Z";
const driverAt = "2026-10-02T00:15:00.000Z";

function rawDetail(
  estimatedDestinationArrivalT1At: string | null,
  estimatedDestinationArrivalDriverAt: string | null,
  estimatedDestinationArrivalEffectiveAt: string | null,
): unknown {
  return {
    data: {
      route: {
        id: "11111111-1111-4111-8111-111111111111",
        code: "R-001",
        status: "scheduled",
        version: 1,
        route_date: "2026-10-01",
        departure_order: 1,
        origin: "Origen",
        destination: "Destino",
        supplier_name: "Proveedor",
        farm_id: "22222222-2222-4222-8222-222222222222",
        farm_name: "Granja",
        farm_zone: "Zona",
        driver_name: "Chofer",
        fleet_unit_code: null,
        fleet_unit_plate: null,
        trailer_code: null,
        trailer_plate: null,
        assigned_crates_total: 10,
        gross_weight_kg: null,
        observations: null,
        departed_origin_at: null,
        arrived_farm_at: null,
        loading_started_at: null,
        loading_completed_at: null,
        departed_farm_at: null,
        estimated_destination_arrival_t1_at: estimatedDestinationArrivalT1At,
        estimated_destination_arrival_driver_at: estimatedDestinationArrivalDriverAt,
        estimated_destination_arrival_effective_at:
          estimatedDestinationArrivalEffectiveAt,
        arrived_destination_at: null,
        completed_at: null,
        cancelled_at: null,
        cancel_reason: null,
        annulled_at: null,
        annul_reason: null,
        lines: [],
        farm_reference: null,
      },
    },
  };
}

// R1 — all backend values are carried through unchanged.
const allPresent = parseDriverRouteDetail(rawDetail(t1At, driverAt, driverAt));
assert.equal(allPresent.estimatedDestinationArrivalT1At, t1At);
assert.equal(allPresent.estimatedDestinationArrivalDriverAt, driverAt);
assert.equal(allPresent.estimatedDestinationArrivalEffectiveAt, driverAt);

// R2 — planned ETA remains when driver ETA is null.
const t1Only = parseDriverRouteDetail(rawDetail(t1At, null, t1At));
assert.equal(t1Only.estimatedDestinationArrivalT1At, t1At);
assert.equal(t1Only.estimatedDestinationArrivalDriverAt, null);
assert.equal(t1Only.estimatedDestinationArrivalEffectiveAt, t1At);

// R3 — driver ETA remains when planned ETA is null.
const driverOnly = parseDriverRouteDetail(rawDetail(null, driverAt, driverAt));
assert.equal(driverOnly.estimatedDestinationArrivalT1At, null);
assert.equal(driverOnly.estimatedDestinationArrivalDriverAt, driverAt);
assert.equal(driverOnly.estimatedDestinationArrivalEffectiveAt, driverAt);

// R4 — nulls remain null.
const allNull = parseDriverRouteDetail(rawDetail(null, null, null));
assert.equal(allNull.estimatedDestinationArrivalT1At, null);
assert.equal(allNull.estimatedDestinationArrivalDriverAt, null);
assert.equal(allNull.estimatedDestinationArrivalEffectiveAt, null);

// R5 — effective ETA is backend truth and is never recalculated client-side.
const backendEffectiveAt = "2026-10-03T06:45:00.000Z";
const inconsistent = parseDriverRouteDetail(rawDetail(t1At, null, backendEffectiveAt));
assert.notEqual(inconsistent.estimatedDestinationArrivalT1At, backendEffectiveAt);
assert.equal(inconsistent.estimatedDestinationArrivalDriverAt, null);
assert.equal(inconsistent.estimatedDestinationArrivalEffectiveAt, backendEffectiveAt);

console.log("driver route ETA read model QA passed");
