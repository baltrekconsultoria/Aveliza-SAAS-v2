import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { calculateTotalTare } from "./weighingCalculations";
import { findWarehouseT2QaCrateType, selectableCrateTypes, validateWarehouseT2QaCrateTypes, warehouseT2QaCrateTypes } from "./warehouseT2QaCrateTypes";

// C y JS confirmados por el funcional el 16/12/2026. SL se conserva por los registros previos.
const documented = new Map([["C", 7.05], ["JS", 6.8], ["JA", 6.2], ["M", 7.0], ["CU", 5.1], ["BM", 3.0], ["BMA", 2.2], ["BA", 3.0], ["BT", 2.5], ["SL", 6.8], ["BJ", 4.5], ["BP", 7.1], ["JM", 6.7], ["JC", 6.9]]);
// FB04-02: the catalog gains the master code SE "Sin envase" (tare 0). The 12 original codes are unchanged.
assert.equal(warehouseT2QaCrateTypes.length, 15, "contains the documented crate codes plus SE");
assert.deepEqual(new Map(warehouseT2QaCrateTypes.filter(({ code }) => code !== "SE").map(({ code, tareKg }) => [code, tareKg])), documented, "contains all exact documented tare values");
assert.equal(findWarehouseT2QaCrateType("SE")?.tareKg, 0, "SE has tare 0 kg");
assert.equal(findWarehouseT2QaCrateType("se")?.description, "Sin envase", "SE description");
assert.equal(validateWarehouseT2QaCrateTypes().length, 0, "catalog codes are unique and tares are finite and non-negative");
assert.equal(findWarehouseT2QaCrateType("jc")?.tareKg, 6.9, "lookup ignores case");
assert.equal(findWarehouseT2QaCrateType("M")?.tareKg, 7.0, "M has its documented tare");
for (const code of ["JR", "CI", "+", "unknown"]) assert.equal(findWarehouseT2QaCrateType(code), undefined, `${code} has no invented equivalence`);
assert.equal(Number(calculateTotalTare({ crateCount: 3, tarePerCrateKg: findWarehouseT2QaCrateType("JC")!.tareKg }).toFixed(1)), 20.7, "three JC crates total 20.7 kg without changing calculation precision");
assert.deepEqual(validateWarehouseT2QaCrateTypes([{ code: "JA", tareKg: 1, source: "functional_reference" }, { code: "ja", tareKg: -1, source: "functional_reference" }]), ["Código de envase inválido o duplicado: ja", "Tara inválida para ja"], "validator rejects duplicate codes and negative tare");
// El servidor valida con el mismo catálogo: ambos deben coincidir.
const seed = readFileSync("supabase/candidates/20261216240000_f2_evaluation_crate_tares.sql", "utf8");
assert.deepEqual(new Map([...seed.matchAll(/\('([A-Z]+)',([0-9.]+)\)/g)].map((m) => [m[1], Number(m[2])])), new Map(selectableCrateTypes.map((c) => [c.code, c.tareKg])), "server seed mirrors the codes offered for new records");
console.log("Warehouse T2 QA crate types passed: documented catalog and tare calculations.");
