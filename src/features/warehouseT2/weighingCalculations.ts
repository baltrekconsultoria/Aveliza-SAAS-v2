import type { WarehouseT2PreviewCapture } from "./types";

export interface WeighingReading {
  online: boolean;
  stable: boolean;
  weightKg: number;
}

export interface WarehouseT2QaSessionSummary {
  captureCount: number;
  grossWeightKg: number;
  totalTareKg: number;
  netWeightKg: number;
  crateCount: number;
}

function compensatedSum(values: readonly number[]): number {
  let sum = 0;
  let compensation = 0;
  for (const value of values) {
    const adjusted = value - compensation;
    const next = sum + adjusted;
    compensation = (next - sum) - adjusted;
    sum = next;
  }
  // Normalizes binary floating-point residue while retaining meaningful
  // calculation precision; formatting remains exclusively a UI concern.
  return Number(sum.toPrecision(15));
}

/** Descriptive, in-memory totals for the current QA session only. */
export function summarizeWarehouseT2QaSession(captures: readonly WarehouseT2PreviewCapture[]): WarehouseT2QaSessionSummary {
  return {
    captureCount: captures.length,
    grossWeightKg: compensatedSum(captures.map((capture) => capture.pesoBruto)),
    totalTareKg: compensatedSum(captures.map((capture) => capture.taraTotal)),
    netWeightKg: compensatedSum(captures.map((capture) => capture.pesoNeto)),
    crateCount: compensatedSum(captures.map((capture) => capture.cantidadJabas)),
  };
}

export function calculateTotalTare({
  crateCount,
  tarePerCrateKg,
}: {
  crateCount: number;
  tarePerCrateKg: number;
}): number {
  return crateCount * tarePerCrateKg;
}

export function calculateNetWeight({
  grossWeightKg,
  totalTareKg,
}: {
  grossWeightKg: number;
  totalTareKg: number;
}): number {
  return grossWeightKg - totalTareKg;
}

export function calculateTheoreticalBirds({
  crateCount,
  birdsPerCrate,
}: {
  crateCount: number;
  birdsPerCrate: number;
}): number {
  return crateCount * birdsPerCrate;
}

export function canCaptureWeight({
  reading,
  crateCount,
  tarePerCrateKg,
  birdsPerCrate,
  actualBirds,
}: {
  reading: WeighingReading;
  crateCount: number;
  tarePerCrateKg: number;
  birdsPerCrate: number;
  actualBirds: number;
}): boolean {
  const totalTareKg = calculateTotalTare({ crateCount, tarePerCrateKg });

  return reading.online === true
    && reading.stable === true
    && crateCount > 0
    && tarePerCrateKg >= 0
    && birdsPerCrate >= 0
    && actualBirds >= 0
    && reading.weightKg > totalTareKg;
}
