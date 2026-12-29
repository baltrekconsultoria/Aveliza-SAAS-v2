/** Reference-only QA crate types. This catalog has no persistence or product identity. */
export interface WarehouseT2QaCrateType {
  code: string;
  tareKg: number;
  source: "functional_reference";
  /** Kept to read earlier records; not offered for new weighings and not equivalent to any other code. */
  historic?: true;
  /** Only informative; SE is the master code for weighing without crates. */
  description?: string;
}

const crate = (code: string, tareKg: number): WarehouseT2QaCrateType => Object.freeze({ code, tareKg, source: "functional_reference" });

/** Master code "Sin envase" (tare 0 kg). With SE the weighing is by units: crates = 0. Confirmed by the functional team on 2026-11-10. */
export const WAREHOUSE_T2_QA_NO_CRATE_CODE = "SE";

/** Jabas de una pesada: enteras y positivas; 0 solo cuando se pesa sin jaba (SE), por unidades. */
export const validWeighingCrates = (crates: unknown, crate: unknown): boolean =>
  Number.isSafeInteger(crates) && ((crates as number) > 0 || (crates === 0 && crate === WAREHOUSE_T2_QA_NO_CRATE_CODE));

export const warehouseT2QaCrateTypes: readonly WarehouseT2QaCrateType[] = Object.freeze([
  crate("C", 7.05), crate("JS", 6.8), crate("JA", 6.2), crate("M", 7.0), crate("CU", 5.1), crate("BM", 3.0),
  crate("BMA", 2.2), crate("BA", 3.0), crate("BT", 2.5), Object.freeze({ code: "SL", tareKg: 6.8, source: "functional_reference" as const, historic: true as const }),
  crate("BJ", 4.5), crate("BP", 7.1), crate("JM", 6.7), crate("JC", 6.9),
  Object.freeze({ code: WAREHOUSE_T2_QA_NO_CRATE_CODE, tareKg: 0, source: "functional_reference" as const, description: "Sin envase" }),
]);

/** Codes offered for new records. */
export const selectableCrateTypes = warehouseT2QaCrateTypes.filter((crateType) => !crateType.historic);

export function findWarehouseT2QaCrateType(code: string | null | undefined): WarehouseT2QaCrateType | undefined {
  const normalized = code?.trim().toLocaleUpperCase();
  return normalized ? warehouseT2QaCrateTypes.find((crateType) => crateType.code === normalized) : undefined;
}

export function validateWarehouseT2QaCrateTypes(catalog: readonly WarehouseT2QaCrateType[] = warehouseT2QaCrateTypes): string[] {
  const codes = new Set<string>();
  const errors: string[] = [];
  for (const crateType of catalog) {
    const normalized = crateType.code.trim().toLocaleUpperCase();
    if (!normalized || codes.has(normalized)) errors.push(`Código de envase inválido o duplicado: ${crateType.code}`);
    codes.add(normalized);
    if (!Number.isFinite(crateType.tareKg) || crateType.tareKg < 0) errors.push(`Tara inválida para ${crateType.code}`);
  }
  return errors;
}
