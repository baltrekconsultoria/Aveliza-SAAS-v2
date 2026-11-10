import type { WarehouseT2PreviewCapture, WarehouseT2QaWeighingMode } from "./types";
import { WAREHOUSE_T2_QA_NO_CRATE_CODE } from "./warehouseT2QaCrateTypes";

/** A snapshot without the discriminant is a traditional (crated) weighing. Historical snapshots are never rewritten. */
export const getWarehouseT2QaWeighingMode = (capture: Pick<WarehouseT2PreviewCapture, "weighingMode">): WarehouseT2QaWeighingMode => capture.weighingMode ?? "CRATED";

export const isWarehouseT2QaUnitsWeighing = (capture: Pick<WarehouseT2PreviewCapture, "weighingMode">): boolean => getWarehouseT2QaWeighingMode(capture) === "UNITS_NO_CRATE";

export const isWarehouseT2QaNoCrateContainerCode = (code: string | null | undefined): boolean => code?.trim().toLocaleUpperCase() === WAREHOUSE_T2_QA_NO_CRATE_CODE;
