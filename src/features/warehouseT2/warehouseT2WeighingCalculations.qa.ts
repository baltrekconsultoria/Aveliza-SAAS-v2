import assert from "node:assert/strict";
import {
  calculateNetWeight,
  calculateTheoreticalBirds,
  calculateTotalTare,
  canCaptureWeight,
} from "./weighingCalculations";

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

console.log("warehouseT2 weighing calculations QA: PASS");
