import type { ScaleReading, WarehouseT2PreviewCapture, WarehouseT2QaCapturedContainer, WarehouseT2QaCapturedProduct } from "./types";
import { findWarehouseT2QaCrateType } from "./warehouseT2QaCrateTypes";

export const WAREHOUSE_T2_QA_MIN_CRATES = 1;
/** Provisional QA guardrail; make configurable in a later increment. */
export const WAREHOUSE_T2_QA_MAX_CRATES = 10;

export type WarehouseT2QaCaptureRejectReason =
  | "numeric_edit_pending" | "scale_offline" | "scale_unstable" | "crate_count_invalid" | "product_missing"
  | "density_invalid" | "actual_birds_invalid" | "container_missing" | "tare_incoherent" | "gross_not_above_tare";

export interface WarehouseT2QaCaptureEligibilityInput {
  reading: Pick<ScaleReading, "online" | "stable" | "weightKg">;
  crateCount: number;
  tarePerCrateKg: number;
  birdsPerCrate: number;
  actualBirds: number;
  product: WarehouseT2QaCapturedProduct | null;
  container: WarehouseT2QaCapturedContainer | null;
  numericEditPending: boolean;
}

export const warehouseT2QaCaptureReasonMessage = (reason: WarehouseT2QaCaptureRejectReason): string => ({
  numeric_edit_pending: "Confirme o cancele la edición numérica antes de capturar.",
  scale_offline: "La balanza está offline.", scale_unstable: "La balanza está inestable.",
  crate_count_invalid: "Máximo provisional QA: 10 jabas",
  product_missing: "Seleccione un producto válido antes de capturar.",
  density_invalid: "Seleccione una densidad válida mayor que cero.",
  actual_birds_invalid: "Ingrese Aves reales válidas mayores que cero.",
  container_missing: "Seleccione un envase QA del catálogo.", tare_incoherent: "La tara no coincide con el envase QA seleccionado.",
  gross_not_above_tare: "El peso bruto debe ser mayor que la tara total.",
})[reason];

export function isWarehouseT2QaCrateCount(value: number): boolean {
  return Number.isFinite(value) && Number.isInteger(value) && value >= WAREHOUSE_T2_QA_MIN_CRATES && value <= WAREHOUSE_T2_QA_MAX_CRATES;
}

export function validateWarehouseT2QaCapture(input: WarehouseT2QaCaptureEligibilityInput): { ok: true } | { ok: false; reason: WarehouseT2QaCaptureRejectReason } {
  if (input.numericEditPending) return { ok: false, reason: "numeric_edit_pending" };
  if (!input.reading.online) return { ok: false, reason: "scale_offline" };
  if (!input.reading.stable) return { ok: false, reason: "scale_unstable" };
  if (!isWarehouseT2QaCrateCount(input.crateCount)) return { ok: false, reason: "crate_count_invalid" };
  if (!input.product?.code.trim() || !input.product.description.trim()) return { ok: false, reason: "product_missing" };
  if (!Number.isFinite(input.birdsPerCrate) || !Number.isInteger(input.birdsPerCrate) || input.birdsPerCrate <= 0) return { ok: false, reason: "density_invalid" };
  if (!Number.isFinite(input.actualBirds) || !Number.isInteger(input.actualBirds) || input.actualBirds <= 0) return { ok: false, reason: "actual_birds_invalid" };
  if (!input.container || input.container.mode !== "catalog") return { ok: false, reason: "container_missing" };
  const crate = findWarehouseT2QaCrateType(input.container.code);
  if (!crate) return { ok: false, reason: "container_missing" };
  if (!Number.isFinite(input.tarePerCrateKg) || input.tarePerCrateKg !== crate.tareKg || input.container.tareKg !== crate.tareKg) return { ok: false, reason: "tare_incoherent" };
  if (!Number.isFinite(input.reading.weightKg) || input.reading.weightKg <= input.crateCount * input.tarePerCrateKg) return { ok: false, reason: "gross_not_above_tare" };
  return { ok: true };
}

/** Rechecks new snapshots before they can enter a ticket or movement; historical snapshots are not mutated. */
export function validateWarehouseT2QaCaptureSnapshot(capture: WarehouseT2PreviewCapture): { ok: true } | { ok: false; reason: WarehouseT2QaCaptureRejectReason } {
  return validateWarehouseT2QaCapture({ reading: { online: true, stable: true, weightKg: capture.pesoBruto }, crateCount: capture.cantidadJabas, tarePerCrateKg: capture.taraUnitaria, birdsPerCrate: capture.avesPorJaba, actualBirds: capture.avesReales, product: capture.product, container: capture.container, numericEditPending: false });
}
