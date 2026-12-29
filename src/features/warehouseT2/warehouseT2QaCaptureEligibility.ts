import type { ScaleReading, WarehouseT2PreviewCapture, WarehouseT2QaCapturedContainer, WarehouseT2QaCapturedProduct, WarehouseT2QaWeighingMode } from "./types";
import { findWarehouseT2QaCrateType } from "./warehouseT2QaCrateTypes";
import { getWarehouseT2QaWeighingMode, isWarehouseT2QaNoCrateContainerCode } from "./warehouseT2QaWeighingMode";

export const WAREHOUSE_T2_QA_MIN_CRATES = 1;
/** Provisional QA guardrail; make configurable in a later increment. */
export const WAREHOUSE_T2_QA_MAX_CRATES = 10;

export type WarehouseT2QaCaptureRejectReason =
  | "numeric_edit_pending" | "scale_offline" | "scale_unstable" | "crate_count_invalid" | "product_missing"
  | "density_invalid" | "actual_birds_invalid" | "container_missing" | "tare_incoherent" | "gross_not_above_tare" | "weighing_mode_incoherent";

export interface WarehouseT2QaCaptureEligibilityInput {
  reading: Pick<ScaleReading, "online" | "stable" | "weightKg">;
  crateCount: number;
  tarePerCrateKg: number;
  /** Ignored (not applicable) when `weighingMode` is "UNITS_NO_CRATE". */
  birdsPerCrate: number | null;
  actualBirds: number;
  product: WarehouseT2QaCapturedProduct | null;
  container: WarehouseT2QaCapturedContainer | null;
  numericEditPending: boolean;
  /** Defaults to "CRATED": the traditional rules are unchanged. */
  weighingMode?: WarehouseT2QaWeighingMode;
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
  weighing_mode_incoherent: "El envase SE solo se usa en pesaje sin jabas (por unidades), y ese modo exige el envase SE.",
})[reason];

const isPositiveInteger = (value: number | null): boolean => typeof value === "number" && Number.isFinite(value) && Number.isInteger(value) && value > 0;
/** Allows only binary floating-point residue; it is not a business rounding rule. */
const sameDerivedNumber = (actual: number, expected: number): boolean => Number.isFinite(actual) && Number.isFinite(expected)
  && Math.abs(actual - expected) <= Number.EPSILON * 32 * Math.max(1, Math.abs(actual), Math.abs(expected));

export function isWarehouseT2QaCrateCount(value: number): boolean {
  return Number.isFinite(value) && Number.isInteger(value) && value >= WAREHOUSE_T2_QA_MIN_CRATES && value <= WAREHOUSE_T2_QA_MAX_CRATES;
}

type Outcome = { ok: true } | { ok: false; reason: WarehouseT2QaCaptureRejectReason };

/** Weighing by units without crates (master container SE): zero crates, tare 0, manual birds, no density. No maximum of birds is defined. */
function validateUnitsCapture(input: WarehouseT2QaCaptureEligibilityInput): Outcome {
  if (!input.container || input.container.mode !== "catalog" || !isWarehouseT2QaNoCrateContainerCode(input.container.code)) return { ok: false, reason: "weighing_mode_incoherent" };
  const noCrate = findWarehouseT2QaCrateType(input.container.code);
  if (!noCrate) return { ok: false, reason: "container_missing" };
  if (input.crateCount !== 0) return { ok: false, reason: "crate_count_invalid" };
  if (!input.product?.code.trim() || !input.product.description.trim()) return { ok: false, reason: "product_missing" };
  if (!isPositiveInteger(input.actualBirds)) return { ok: false, reason: "actual_birds_invalid" };
  if (input.tarePerCrateKg !== 0 || input.container.tareKg !== 0 || noCrate.tareKg !== 0) return { ok: false, reason: "tare_incoherent" };
  if (!Number.isFinite(input.reading.weightKg) || input.reading.weightKg <= 0) return { ok: false, reason: "gross_not_above_tare" };
  return { ok: true };
}

export function validateWarehouseT2QaCapture(input: WarehouseT2QaCaptureEligibilityInput): Outcome {
  if (input.numericEditPending) return { ok: false, reason: "numeric_edit_pending" };
  if (!input.reading.online) return { ok: false, reason: "scale_offline" };
  if (!input.reading.stable) return { ok: false, reason: "scale_unstable" };
  if ((input.weighingMode ?? "CRATED") === "UNITS_NO_CRATE") return validateUnitsCapture(input);
  if (!isWarehouseT2QaCrateCount(input.crateCount)) return { ok: false, reason: "crate_count_invalid" };
  if (!input.product?.code.trim() || !input.product.description.trim()) return { ok: false, reason: "product_missing" };
  if (input.birdsPerCrate === null || !Number.isFinite(input.birdsPerCrate) || !Number.isInteger(input.birdsPerCrate) || input.birdsPerCrate <= 0) return { ok: false, reason: "density_invalid" };
  if (!Number.isFinite(input.actualBirds) || !Number.isInteger(input.actualBirds) || input.actualBirds <= 0) return { ok: false, reason: "actual_birds_invalid" };
  if (!input.container || input.container.mode !== "catalog") return { ok: false, reason: "container_missing" };
  const crate = findWarehouseT2QaCrateType(input.container.code);
  if (!crate) return { ok: false, reason: "container_missing" };
  if (isWarehouseT2QaNoCrateContainerCode(crate.code)) return { ok: false, reason: "weighing_mode_incoherent" };
  if (!Number.isFinite(input.tarePerCrateKg) || input.tarePerCrateKg !== crate.tareKg || input.container.tareKg !== crate.tareKg) return { ok: false, reason: "tare_incoherent" };
  if (!Number.isFinite(input.reading.weightKg) || input.reading.weightKg <= input.crateCount * input.tarePerCrateKg) return { ok: false, reason: "gross_not_above_tare" };
  return { ok: true };
}

/** Rechecks new snapshots before they can enter a ticket or movement; historical snapshots are not mutated. */
export function validateWarehouseT2QaCaptureSnapshot(capture: WarehouseT2PreviewCapture): Outcome {
  const weighingMode = getWarehouseT2QaWeighingMode(capture);
  const intrinsic = validateWarehouseT2QaCapture({ reading: { online: true, stable: true, weightKg: capture.pesoBruto }, crateCount: capture.cantidadJabas, tarePerCrateKg: capture.taraUnitaria, birdsPerCrate: capture.avesPorJaba, actualBirds: capture.avesReales, product: capture.product, container: capture.container, numericEditPending: false, weighingMode });
  if (!intrinsic.ok) return intrinsic;
  if (weighingMode === "UNITS_NO_CRATE") {
    // Frozen derived fields must be coherent: density not applicable (null, never 0), tare 0, net = gross.
    if (capture.avesPorJaba !== null || capture.avesTeoricas !== null) return { ok: false, reason: "weighing_mode_incoherent" };
    if (!sameDerivedNumber(capture.taraTotal, 0)) return { ok: false, reason: "tare_incoherent" };
    if (!sameDerivedNumber(capture.pesoNeto, capture.pesoBruto)) return { ok: false, reason: "gross_not_above_tare" };
  } else {
    // Ticket and movement snapshots retain these derived values. Recheck them so
    // an externally malformed snapshot cannot pass one workflow and fail another.
    if (!sameDerivedNumber(capture.taraTotal, capture.cantidadJabas * capture.taraUnitaria)) return { ok: false, reason: "tare_incoherent" };
    if (!sameDerivedNumber(capture.pesoNeto, capture.pesoBruto - capture.taraTotal)) return { ok: false, reason: "gross_not_above_tare" };
    if (capture.avesPorJaba === null || !sameDerivedNumber(capture.avesTeoricas, capture.cantidadJabas * capture.avesPorJaba)) return { ok: false, reason: "density_invalid" };
  }
  return { ok: true };
}
