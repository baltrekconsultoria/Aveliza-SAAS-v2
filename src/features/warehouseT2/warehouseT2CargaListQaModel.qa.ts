import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  orderWarehouseT2AsignacionQa,
  orderWarehouseT2CargaQa,
  resolveWarehouseT2CargaListQaState,
  warehouseT2CargaListQaFixtures,
} from "./warehouseT2CargaListQaModel";
import type { WarehouseT2CargaListQaInput, WarehouseT2CargaQaDiagnostic } from "./warehouseT2CargaListQaModel";

const fixture = warehouseT2CargaListQaFixtures;
const codes = (state: ReturnType<typeof resolveWarehouseT2CargaListQaState>) => state.diagnostics.map(({ code }) => code);

assert.deepEqual([fixture.zeroCargas, fixture.oneCarga, fixture.sevenCargas, fixture.nineCargas].map(({ cargas }) => cargas.length), [0, 1, 7, 9], "fixtures 0/1/7/9 preserve their declared cardinalities");
assert.equal(resolveWarehouseT2CargaListQaState(fixture.nineCargas).cargas.length, 9, "nine cargas are never truncated to the seven-panel reference");

const valid = resolveWarehouseT2CargaListQaState({ ...fixture.asignacionesValidas, requestedSelectedCargaId: "carga-a", requestedSelectedAsignacionId: "asignacion-a2" });
assert.deepEqual(codes(valid), [], "valid fixture identities and references are diagnostic-free");
assert.deepEqual(valid.cargas.map(({ id }) => id), ["carga-b", "carga-a"], "cargas use presentationOrder");
assert.deepEqual(valid.asignaciones.map(({ id }) => id), ["asignacion-a2", "asignacion-b1", "asignacion-a1"], "asignaciones use presentationOrder");
assert.equal(valid.selectedCargaId, "carga-a");
assert.equal(valid.selectedAsignacionId, "asignacion-a2");

assert.deepEqual(orderWarehouseT2CargaQa([{ ...fixture.oneCarga.cargas[0], id: "first", presentationOrder: 1 }, { ...fixture.oneCarga.cargas[0], id: "second", presentationOrder: 1 }]).map(({ id }) => id), ["first", "second"], "equal carga order has explicit stable input tie-break");
assert.deepEqual(orderWarehouseT2AsignacionQa([{ id: "first", cargaId: "c", referenceLabel: "x", presentationOrder: 1 }, { id: "second", cargaId: "c", referenceLabel: "y", presentationOrder: 1 }]).map(({ id }) => id), ["first", "second"], "equal assignment order has explicit stable input tie-break");

const negativeCases: Array<[string, WarehouseT2CargaListQaInput, WarehouseT2CargaQaDiagnostic["code"]]> = [
  ["missing reference", fixture.referenciaInexistente, "missing_assignment_reference"],
  ["declared other carga", fixture.asignacionDeclaraOtraCarga, "assignment_declares_other_carga"],
  ["missing inverse reference", fixture.asignacionSinReferenciaInversa, "missing_inverse_assignment_reference"],
  ["unknown declared carga", fixture.asignacionConCargaInexistente, "assignment_declares_unknown_carga"],
  ["repeated reference", fixture.referenciaRepetida, "duplicate_assignment_reference"],
  ["duplicate carga", fixture.identidadesCargaDuplicadas, "duplicate_carga_identity"],
  ["duplicate assignment", fixture.identidadesAsignacionDuplicadas, "duplicate_asignacion_identity"],
];
for (const [name, input, expected] of negativeCases) assert.ok(codes(resolveWarehouseT2CargaListQaState(input)).includes(expected), `${name} emits ${expected}`);

const crossedSelection = resolveWarehouseT2CargaListQaState(fixture.seleccionCruzada);
assert.deepEqual([crossedSelection.requestedSelectedCargaId, crossedSelection.requestedSelectedAsignacionId], ["carga-a", "asignacion-b1"], "crossed selection preserves requested IDs");
assert.deepEqual([crossedSelection.selectedCargaId, crossedSelection.selectedAsignacionId], ["carga-a", null], "crossed assignment is never reassigned to the selected carga");
assert.ok(codes(crossedSelection).includes("assignment_declares_other_carga"), "crossed selection explains the carga discordance");

const nonexistent = resolveWarehouseT2CargaListQaState(fixture.seleccionInexistente);
assert.deepEqual([nonexistent.selectedCargaId, nonexistent.selectedAsignacionId], [null, null]);
assert.ok(codes(nonexistent).includes("unknown_selected_carga"));
assert.ok(codes(nonexistent).includes("unknown_selected_asignacion"));
const ambiguous = resolveWarehouseT2CargaListQaState(fixture.seleccionAmbigua);
assert.deepEqual([ambiguous.selectedCargaId, ambiguous.selectedAsignacionId], [null, null], "ambiguous IDs are never selected arbitrarily");
assert.ok(codes(ambiguous).includes("ambiguous_selected_carga"));
assert.ok(codes(ambiguous).includes("ambiguous_selected_asignacion"));

const frozenInput = Object.freeze({ cargas: Object.freeze(fixture.asignacionesValidas.cargas.map((item) => Object.freeze({ ...item, assignmentIds: Object.freeze([...item.assignmentIds]) }))), asignaciones: Object.freeze(fixture.asignacionesValidas.asignaciones.map((item) => Object.freeze({ ...item }))), requestedSelectedCargaId: "carga-a", requestedSelectedAsignacionId: "asignacion-a1" });
const frozenBefore = structuredClone(frozenInput);
assert.doesNotThrow(() => resolveWarehouseT2CargaListQaState(frozenInput));
assert.deepEqual(frozenInput, frozenBefore, "resolver does not mutate frozen snapshots");
assert.deepEqual(codes(resolveWarehouseT2CargaListQaState(fixture.referenciaRepetida)), codes(resolveWarehouseT2CargaListQaState(structuredClone(fixture.referenciaRepetida))), "equivalent snapshots produce stable diagnostics");
assert.deepEqual(codes(resolveWarehouseT2CargaListQaState(fixture.seleccionCruzada)), codes(resolveWarehouseT2CargaListQaState(structuredClone(fixture.seleccionCruzada))), "equivalent crossed selections produce stable diagnostics");
assert.equal(resolveWarehouseT2CargaListQaState({ ...fixture.asignacionesValidas, requestedSelectedCargaId: "carga-b", requestedSelectedAsignacionId: "asignacion-b1" }).selectedAsignacionId, "asignacion-b1", "independent snapshots retain no previous selection");

const source = readFileSync(new URL("./warehouseT2CargaListQaModel.ts", import.meta.url), "utf8");
assert.doesNotMatch(source, /fetch\s*\(|supabase|graph|sharepoint|rpc|localStorage|indexedDB|WarehouseT2PreviewCapture|eligibleByStatus|react|from\s+["'][^"']+["']/i, "model has no external, capture, eligibility, or framework dependency");
assert.doesNotMatch(source, /peso|weight|stock|lote|veh[ií]culo|ruta|placa|permiso|pedido|inventario|autorizaci[oó]n/i, "model contains no prohibited operational fields");

console.log("warehouseT2 carga/list QA model: PASS");
