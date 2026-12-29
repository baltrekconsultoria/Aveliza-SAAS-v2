import assert from "node:assert/strict";
import {
  calculateNetWeight,
  calculateTheoreticalBirds,
  calculateTotalTare,
  canCaptureWeight,
  summarizeWarehouseT2QaSession,
} from "./weighingCalculations";
import type { WarehouseT2PreviewCapture } from "./types";

const totalTareKg = calculateTotalTare({ crateCount: 5, tarePerCrateKg: 2.1 });
assert.equal(totalTareKg, 10.5, "5 jabas × 2.10 kg debe ser 10.50 kg de tara");

const netWeightKg = calculateNetWeight({ grossWeightKg: 125.4, totalTareKg });
assert.equal(netWeightKg, 114.9, "125.40 - 10.50 debe ser 114.90 kg neto");

const theoreticalBirds = calculateTheoreticalBirds({ crateCount: 5, birdsPerCrate: 7 });
assert.equal(theoreticalBirds, 35, "5 × 7 debe ser 35 aves teóricas");
assert.notEqual(33, theoreticalBirds, "las 33 aves reales deben permanecer independientes");

const validCapture = {
  reading: { online: true, stable: true, weightKg: 125.4 },
  crateCount: 5,
  tarePerCrateKg: 2.1,
  birdsPerCrate: 7,
  actualBirds: 33,
};

assert.equal(canCaptureWeight(validCapture), true, "online + estable + bruto > tara permite capturar");
assert.equal(canCaptureWeight({ ...validCapture, reading: { ...validCapture.reading, online: false } }), false, "offline rechaza captura");
assert.equal(canCaptureWeight({ ...validCapture, reading: { ...validCapture.reading, stable: false } }), false, "inestable rechaza captura");
assert.equal(canCaptureWeight({ ...validCapture, reading: { ...validCapture.reading, weightKg: 10.5 } }), false, "bruto igual a tara rechaza captura");
assert.equal(canCaptureWeight({ ...validCapture, reading: { ...validCapture.reading, weightKg: 10.4 } }), false, "bruto menor a tara rechaza captura");
assert.equal(canCaptureWeight({ ...validCapture, crateCount: 0 }), false, "cero jabas rechaza captura");
assert.equal(canCaptureWeight({ ...validCapture, tarePerCrateKg: -0.1 }), false, "tara negativa rechaza captura");
assert.equal(canCaptureWeight({ ...validCapture, birdsPerCrate: -1 }), false, "aves por jaba negativas rechaza captura");
assert.equal(canCaptureWeight({ ...validCapture, actualBirds: -1 }), false, "aves reales negativas rechaza captura");

const capture = (overrides: Partial<WarehouseT2PreviewCapture> = {}): WarehouseT2PreviewCapture => ({
  id: "capture-001", scaleId: "BAL-01", pesoBruto: 125.4, taraUnitaria: 2.1, cantidadJabas: 5, taraTotal: 10.5, pesoNeto: 114.9, avesPorJaba: 7, avesTeoricas: 35, avesReales: 33, capturedAt: "2026-10-26T10:00:00.000Z", source: "simulator", product: null, container: { mode: "without_catalog", code: null, tareKg: 2.1, origin: "qa_default" }, ...overrides,
});
assert.deepEqual(summarizeWarehouseT2QaSession([]), { captureCount: 0, grossWeightKg: 0, totalTareKg: 0, netWeightKg: 0, crateCount: 0 }, "empty session is descriptive zeroes");
assert.deepEqual(summarizeWarehouseT2QaSession([capture()]), { captureCount: 1, grossWeightKg: 125.4, totalTareKg: 10.5, netWeightKg: 114.9, crateCount: 5 }, "one capture is preserved");
assert.deepEqual(summarizeWarehouseT2QaSession([capture(), capture({ id: "capture-002", pesoBruto: 84.6, taraTotal: 8.4, pesoNeto: 76.2, cantidadJabas: 4 })]), { captureCount: 2, grossWeightKg: 210, totalTareKg: 18.9, netWeightKg: 191.1, crateCount: 9 }, "multiple captures sum exact values without visual formatting");

console.log("warehouseT2 weighing calculations QA: PASS");
