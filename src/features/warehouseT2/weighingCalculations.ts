export interface WeighingReading {
  online: boolean;
  stable: boolean;
  weightKg: number;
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
