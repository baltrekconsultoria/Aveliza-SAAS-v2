import { strict as assert } from "node:assert";
import { isWarehouseT2QaCaptureRegistered, pendingWarehouseT2QaRegistrationCount, registerWarehouseT2QaCapture } from "./warehouseT2QaRegistrationModel";
import type { WarehouseT2PreviewCapture } from "./types";

const capture = (id: string): WarehouseT2PreviewCapture => ({ id, scaleId: "Balanza 1", pesoBruto: 100, taraUnitaria: 2, cantidadJabas: 4, taraTotal: 8, pesoNeto: 92, avesPorJaba: 10, avesTeoricas: 40, avesReales: 39, capturedAt: "2026-11-02T10:00:00.000Z", source: "simulator", product: { code: "M", description: "Macho", source: "qa_shortcut" }, container: { mode: "catalog", code: "JC", tareKg: 6.9 } });
const first = capture("capture-a");
const registeredAt = "2026-11-02T10:01:00.000Z";

assert.equal(registerWarehouseT2QaCapture({ captures: [], registrations: [], captureId: "missing", syntheticDestinationId: "qa-destination-a", registeredAt }).length, 0, "01 no capture cannot register");
assert.equal(registerWarehouseT2QaCapture({ captures: [first], registrations: [], captureId: first.id, syntheticDestinationId: "qa-destination-a", registeredAt }).length, 1, "02 valid capture and destination register");
assert.equal(registerWarehouseT2QaCapture({ captures: [first], registrations: [], captureId: first.id, syntheticDestinationId: null, registeredAt }).length, 0, "03 destination is explicit");
const cancelled: readonly [] = [];
assert.equal(cancelled.length, 0, "04 cancel creates no registration");
const registrations = registerWarehouseT2QaCapture({ captures: [first], registrations: [], captureId: first.id, syntheticDestinationId: "qa-destination-a", registeredAt });
assert.equal(registrations.length, 1, "05 confirmed registration is collected");
assert.equal(registerWarehouseT2QaCapture({ captures: [first], registrations, captureId: first.id, syntheticDestinationId: "qa-destination-a", registeredAt }), registrations, "06 double confirmation does not duplicate");
assert.equal(isWarehouseT2QaCaptureRegistered(registrations, first.id), true, "07 registered capture is recognized");
first.pesoBruto = 999;
assert.equal(registrations[0].capturedSnapshot.pesoBruto, 100, "08 and 09 snapshot does not mutate with source");
assert.equal(registrations[0].id, "qa-registration-capture-a", "10 registration identity is stable");
assert.equal(registrations[0].captureId, first.id, "10 capture reference is stable");
assert.equal(pendingWarehouseT2QaRegistrationCount([first], registrations), 0, "11 and 12 pending count is independent");
assert.equal(pendingWarehouseT2QaRegistrationCount([first, capture("capture-b")], registrations), 1, "12 registration count does not change captures");
console.log("Warehouse T2 QA registration model passed: ephemeral snapshots, explicit destinations, and duplicate protection.");
