import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { INITIAL_DISPATCH_BOARD_ORDERS, assignOrdersToTruck, assignedEquivalentCrates, derivePendingZones, equivalentCrates } from "./warehouseT2DispatchBoardModel";
import { deriveDispatchCustomerBlocks, dispatchZoneAccent, initialDispatchBoardSequence, moveDispatchBoardOrderToDrop, moveDispatchBoardZoneToDrop, orderDispatchBoardOrders, orderDispatchBoardZoneNames, stepDispatchBoardOrder, stepDispatchBoardZone } from "./warehouseT2DispatchSequenceModel";

const src = (name: string) => readFileSync(new URL(`./${name}`, import.meta.url), "utf8");
const board = src("WarehouseT2DispatchBoard.tsx"); const blocksView = src("WarehouseT2DispatchCustomerBlocks.tsx"); const hmi = src("WarehouseT2WeighingHmi.tsx"); const preview = src("WarehouseT2PreviewPage.tsx"); const model = src("warehouseT2DispatchSequenceModel.ts");
const orders = INITIAL_DISPATCH_BOARD_ORDERS; const initial = initialDispatchBoardSequence(orders);

// ---- Board: pure sequence ----
assert.deepEqual(initial.zones, ["Zona Norte", "Zona Centro", "Zona Sur"]);
assert.deepEqual(initial.ordersByZone["Zona Norte"], ["mock-order-001", "mock-order-002"]);
const zoneMoved = moveDispatchBoardZoneToDrop(initial, "Zona Sur", "Zona Norte", "before");
assert.deepEqual(zoneMoved.zones, ["Zona Sur", "Zona Norte", "Zona Centro"], "whole zones reorder");
assert.deepEqual(zoneMoved.ordersByZone, initial.ordersByZone, "a zone move keeps every order in its zone");
assert.deepEqual(moveDispatchBoardZoneToDrop(initial, "Zona Norte", "missing", "after"), initial, "invalid zone target changes nothing (cancelled drop)");
const orderMoved = moveDispatchBoardOrderToDrop(initial, "Zona Norte", "Zona Norte", "mock-order-002", "mock-order-001", "before");
assert.deepEqual(orderMoved.ordersByZone["Zona Norte"], ["mock-order-002", "mock-order-001"], "orders reorder inside their zone");
assert.deepEqual(orderMoved.ordersByZone["Zona Centro"], initial.ordersByZone["Zona Centro"], "other zones are untouched");
assert.deepEqual(moveDispatchBoardOrderToDrop(initial, "Zona Norte", "Zona Centro", "mock-order-001", "mock-order-003", "before"), initial, "cross-zone move is rejected");
assert.deepEqual(moveDispatchBoardOrderToDrop(initial, "Zona Centro", "Zona Centro", "mock-order-001", "mock-order-003", "before"), initial, "an order cannot be moved from a zone it does not belong to");
assert.equal(orderMoved.zones, orderMoved.zones); assert.notEqual(orderMoved.ordersByZone, initial.ordersByZone, "sequence helpers return new objects (no mutation)");
assert.deepEqual(initial.ordersByZone["Zona Norte"], ["mock-order-001", "mock-order-002"], "the input sequence is never mutated");
assert.deepEqual(stepDispatchBoardZone(initial, "Zona Norte", -1), initial, "first zone cannot step up");
assert.deepEqual(stepDispatchBoardZone(initial, "Zona Norte", 1).zones, ["Zona Centro", "Zona Norte", "Zona Sur"], "keyboard/button step moves a zone");
assert.deepEqual(stepDispatchBoardOrder(initial, "Zona Norte", "mock-order-001", 1).ordersByZone["Zona Norte"], ["mock-order-002", "mock-order-001"], "keyboard/button step moves an order");
assert.deepEqual(stepDispatchBoardOrder(initial, "Zona Norte", "mock-order-002", 1), initial, "last order cannot step down");
assert.deepEqual(stepDispatchBoardOrder(initial, "Zona Norte", "mock-order-001", 1, ["mock-order-001", "mock-order-002"]).ordersByZone["Zona Norte"], ["mock-order-002", "mock-order-001"]);

// ---- Board: sequence is independent from assignments / capacity ----
const reordered = moveDispatchBoardZoneToDrop(orderMoved, "Zona Sur", "Zona Norte", "before");
const ordered = orderDispatchBoardOrders(orders, reordered);
assert.deepEqual(ordered.map((order) => order.id), ["mock-order-005", "mock-order-002", "mock-order-001", "mock-order-003", "mock-order-004"], "orders follow zone then in-zone sequence");
assert.equal(new Set(ordered.map((order) => order.id)).size, orders.length, "no order is duplicated or lost");
assert.deepEqual(new Set(ordered.map((order) => order.code)), new Set(orders.map((order) => order.code)), "references are preserved");
const assigned = assignOrdersToTruck(orders, ["mock-order-001", "mock-order-003"], "mock-t2-01");
const reorderedAssigned = orderDispatchBoardOrders(assigned, reordered);
assert.deepEqual(reorderedAssigned.filter((order) => order.assignedTruckId).map((order) => [order.id, order.assignedTruckId]).sort(), [["mock-order-001", "mock-t2-01"], ["mock-order-003", "mock-t2-01"]], "assignments survive reordering");
assert.equal(assignedEquivalentCrates(reorderedAssigned, "mock-t2-01"), assignedEquivalentCrates(assigned, "mock-t2-01"), "capacity math is unaffected");
assert.deepEqual(reorderedAssigned.map(equivalentCrates).sort(), assigned.map(equivalentCrates).sort(), "equivalent crates unchanged, null stays null (no invented birds/crate)");
assert.equal(equivalentCrates(orders[2]), null);
assert.deepEqual(orderDispatchBoardZoneNames(derivePendingZones(assignOrdersToTruck(orders, ["mock-order-003", "mock-order-004"], "mock-t2-02")).map((zone) => zone.name), reordered), ["Zona Sur", "Zona Norte"], "zone names follow the sequence when some zones are already assigned");
const restored = initialDispatchBoardSequence(orders);
assert.deepEqual(restored, initial, "restore recovers the initial order only");
assert.deepEqual(orderDispatchBoardOrders(assigned, restored).map((order) => order.assignedTruckId), assigned.map((order) => order.assignedTruckId), "restoring the order does not undo assignments");

// ---- Zone colour coding ----
const accents = ["Zona Norte", "Zona Centro", "Zona Sur"].map(dispatchZoneAccent);
assert.equal(new Set(accents.map((accent) => accent.stripe)).size, 3, "each zone has its own stripe");
assert.equal(new Set(accents.map((accent) => accent.badge)).size, 3, "each zone has its own badge");
assert.doesNotMatch(JSON.stringify(accents), /amber|red-|rose|orange|yellow/, "zone colours never reuse warning hues");
assert.match(model, /text-sky-950/); assert.match(model, /text-emerald-950/); assert.match(model, /text-teal-950/, "dark text on light tints");
assert.match(board, /function ZoneBadge/); assert.match(board, /\{zone\}<\/span>/, "the zone name is printed, not colour alone");

// ---- Customer blocks (HMI) ----
const blocks = deriveDispatchCustomerBlocks(orders, initial);
assert.deepEqual(blocks.map((block) => block.customer), ["Mercado Norte", "Bodega Miraflores", "Mercado Central", "Restaurante Alameda", "Distribuidora Sur"]);
assert.deepEqual(blocks.map((block) => block.position), [1, 2, 3, 4, 5]);
assert.ok(blocks.every((block) => block.orderCodes.every((code) => code.startsWith("MOCK-PED-"))), "blocks derive only from Board mock ids; never from QA-PED sheet fixtures");
const propagated = deriveDispatchCustomerBlocks(orders, reordered);
assert.deepEqual(propagated.map((block) => block.customer), ["Distribuidora Sur", "Bodega Miraflores", "Mercado Norte", "Mercado Central", "Restaurante Alameda"], "a Board reorder propagates to the HMI blocks");
const multi = deriveDispatchCustomerBlocks([...orders, { id: "mock-order-006", code: "MOCK-PED-006", customer: "Mercado Norte", zone: "Zona Norte" }], initialDispatchBoardSequence([...orders, { id: "mock-order-006", zone: "Zona Norte" }]));
assert.equal(multi.filter((block) => block.customer === "Mercado Norte").length, 1, "one customer with several orders is a single block");
assert.deepEqual(multi.find((block) => block.customer === "Mercado Norte")?.orderCodes, ["MOCK-PED-001", "MOCK-PED-006"], "all of its references are listed");
const sameName = deriveDispatchCustomerBlocks([{ id: "a", code: "A", customer: "Mercado", zone: "Zona Norte" }, { id: "b", code: "B", customer: "Mercado", zone: "Zona Sur" }], initialDispatchBoardSequence([{ id: "a", zone: "Zona Norte" }, { id: "b", zone: "Zona Sur" }]));
assert.equal(sameName.length, 2, "same-name customers in different zones are not merged by name");

// ---- Board component contract ----
assert.match(board, /Arrastrar zona/); assert.match(board, /Arrastrar pedido/); assert.match(board, /touch-none/); assert.match(board, /onPointerDown[\s\S]*onPointerMove[\s\S]*onPointerUp[\s\S]*onPointerCancel/, "Pointer Events: mouse and touch with cancellation");
assert.match(board, /data-board-drag-kind="zone"/); assert.match(board, /data-board-drag-kind="order"/); assert.match(board, /data-board-drag-zone/, "order targets carry their zone");
assert.match(board, /Subir zona/); assert.match(board, /Bajar zona/); assert.match(board, /Subir pedido/); assert.match(board, /Bajar pedido/); assert.match(board, /Restaurar orden/);
assert.match(board, /aria-live="polite"/); assert.match(board, /quedará \$\{position === "before" \? "antes" : "después"\}/, "before/after destination is announced");
assert.match(board, /Arrastre cancelado/); assert.match(board, /event\.key === "Escape"/);
assert.match(board, /Las asignaciones a camiones no cambian/, "restoring order does not touch assignments");
assert.match(board, /useState<DispatchBoardOrder\[\]>\(initialOrders\)/, "assignments remain Board-local state");
assert.doesNotMatch(board, /assignOrdersToTruck\([^)]*(drag|sequence)/, "dragging never assigns to trucks");
assert.match(board, /Asignar zona completa/); assert.match(board, /Cancelar asignación del camión/);
assert.doesNotMatch(board + model + blocksView, /localStorage|sessionStorage|indexedDB|supabase|\.insert\(|\.update\(|\.delete\(|fetch\(|functions\.invoke/i, "ephemeral and isolated");

// ---- Preview page: shared state ----
assert.match(preview, /useState<DispatchBoardSequence>/); assert.match(preview, /deriveDispatchCustomerBlocks\(INITIAL_DISPATCH_BOARD_ORDERS, dispatchSequence\)/);
assert.match(preview, /<WarehouseT2DispatchBoard sequence=\{dispatchSequence\} onSequenceChange=\{setDispatchSequence\}/);
assert.match(preview, /dispatchCustomerBlocks=\{dispatchCustomerBlocks\} selectedDispatchCustomerKey=\{selectedDispatchCustomerKey\}/, "HMI receives the shared sequence and the visual selection");
assert.doesNotMatch(preview, /selectedDispatchCustomerKey[^;]*(setTickets|setCaptures|setSelectedContextId|setSelectedTicketId)/, "visual customer selection never drives operational state");

// ---- HMI customer blocks ----
assert.match(blocksView, /Clientes de despacho · Secuencia QA/);
assert.doesNotMatch(blocksView, /<select|<option/, "customers are blocks, not a dropdown");
assert.match(blocksView, /aria-pressed=\{isSelected\}/); assert.match(blocksView, /<button type="button"/, "keyboard-selectable blocks");
assert.match(blocksView, /block\.position/); assert.match(blocksView, /block\.zone/); assert.match(blocksView, /block\.orderCodes\.join/); assert.match(blocksView, /max-h-\[22rem\] space-y-1 overflow-y-auto/, "narrow side rail scrolls internally");
assert.match(blocksView, /no asigna tickets ni capturas/, "visual marker is not an operational selection");
assert.doesNotMatch(blocksView, /onCapture|onTicket|onSelectContext|selectedContextId/);
assert.match(hmi, /<WarehouseT2DispatchCustomerBlocks blocks=\{props\.dispatchCustomerBlocks\}/);
assert.doesNotMatch(hmi, /dispatchCustomerBlocks[^<]*(onCapture|associateWarehouseT2QaCapture)/, "customer blocks do not feed capture/ticket logic");
assert.doesNotMatch(hmi, /selectedDispatchCustomerKey[\s\S]{0,60}(taraUnitaria|pesoBruto)/);

// ---- Contexto T1 preserved (read-only purchase-order cards) ----
assert.match(hmi, /Contexto T1 · solo lectura · pedidos de compra/);
assert.doesNotMatch(hmi, /aria-label="Contexto T1 solo lectura" value=/, "T1 dropdown replaced by cards");
assert.match(hmi, /props\.onSelectContext\(isSelected \? "" : option\.id\)/, "T1 reads still go through the existing selection callback");
assert.match(hmi, /\{option\.code\}<\/span> · \{option\.supplierName\}/, "cards keep purchase-order code and supplier");
assert.match(hmi, /Cargando contextos T1/); assert.match(hmi, /Sin pedidos de compra T1 disponibles/); assert.match(hmi, /No fue posible listar los contextos T1/); assert.match(hmi, /No altera las capturas\./);
assert.match(preview, /receptionContextSource\.listAvailableContexts\(\)/); assert.match(preview, /receptionContextSource\.getContext\(selectedContextId\)/);
assert.doesNotMatch(preview, /setSelectedContextId\([^)]*dispatch/i, "T1 ids are never fed from dispatch customers");

// ---- Crate/tare indicator ----
assert.match(hmi, /ENVASE QA: \$\{props\.selectedCrateTypeCode\} · TARA: \$\{props\.taraUnitaria\.toFixed\(1\)\} kg/, "exact crate and tare text is kept");
assert.match(hmi, /Seleccione un envase QA/);
assert.match(hmi, /border-2 border-\[#0e7490\] bg-\[#ecfeff\] px-2 py-1 text-right text-\[12px\] font-extrabold leading-tight text-\[#0f172a\]/, "explicit light background and dark text: the sibling of the crate grid sits outside the light slate scope, where slate-950 resolves to a near-white colour");
assert.doesNotMatch(hmi.match(/<p className="rounded border-2 border-\[#0e7490\][^>]*>/)?.[0] ?? "", /slate-/, "the indicator no longer depends on the remapped slate tokens");
// FIX01 layout: exactly four direct grid zones, so no fifth child wraps into an isolated second row.
assert.match(hmi, /xl:grid-cols-\[188px_minmax\(430px,1\.75fr\)_minmax\(214px,0\.7fr\)_minmax\(230px,0\.75fr\)\] xl:items-start/);
const gridBlock = hmi.slice(hmi.indexOf('xl:grid-cols-[188px'), hmi.indexOf('aria-label="Siete posiciones de tickets QA"'));
assert.ok(gridBlock.indexOf('aria-label="Comandos rápidos"') < gridBlock.indexOf('aria-label="Proveedores módulos y contexto QA"') && gridBlock.indexOf('aria-label="Proveedores módulos y contexto QA"') < gridBlock.indexOf("<WarehouseT2DispatchCustomerBlocks"), "commands and T1 context share one column, customers take the fourth");
assert.match(hmi, /<div className="flex min-w-0 flex-col gap-2">\s*<section aria-label="Comandos rápidos"/, "quick commands and T1 context stack in one wrapper");
assert.doesNotMatch(hmi, /<p className="rounded border-2 border-\[#0e7490\][^>]*(onClick|role="button"|tabIndex)/, "indicator stays non-interactive");

console.log("F2-FEEDBACK03 QA passed: board sequence, zone accents, customer blocks, T1 context cards and crate indicator.");

// ---- FIX02: vertical optimisation (composition only) ----
{
  const hmiSrc = readFileSync(new URL("./WarehouseT2WeighingHmi.tsx", import.meta.url), "utf8");
  assert.match(hmiSrc, /aria-label="Resumen descriptivo de sesión QA"[^]*?<dl className="flex flex-wrap items-end gap-x-5 gap-y-1 text-\[10px\]">/, "summary stats are one wrapping row, not a 3-column grid");
  for (const label of ["Capturas QA", "Registros QA", "Capturas pendientes de registro QA", "Peso neto acumulado", "Jabas capturadas", "Historial cerrados", "Revisar capturas QA"]) assert.ok(hmiSrc.includes(label), `summary keeps ${label}`);
  assert.doesNotMatch(hmiSrc, /grid-cols-\[minmax\(0,1fr\)_126px\]/, "the 126px right-hand action column is gone");
  assert.match(hmiSrc, /aria-label="Acciones laterales"/);
  const actionsAt = hmiSrc.indexOf('aria-label="Acciones laterales"'); const ticketsAt = hmiSrc.indexOf('aria-label="Siete posiciones de tickets QA"');
  assert.ok(actionsAt > ticketsAt, "the action bar sits right below the seven ticket lists");
  assert.match(hmiSrc, /aria-label="Acciones laterales"><h2[^>]*>Acciones<\/h2>\{\["Clientes", "Grabar registro", "Consulta registros", "Quitar pesada", "Estándar ave"\]\.map\(\(label\) => <DisabledReferenceButton key=\{label\} label=\{label\} \/>\)\}<DisabledReferenceButton label="Cerrar" \/>/, "all six existing actions are preserved, unchanged (still non-operative reference buttons)");
  assert.match(hmiSrc, /compact \? "min-h-10" : "min-h-11"/,"action buttons keep 44px touch targets");
  assert.match(hmiSrc, /Otros envases QA/); assert.match(hmiSrc, /Limpiar producto QA/); assert.match(hmiSrc, /Tara total/); assert.match(hmiSrc, /Aves teóricas/);
  assert.match(hmiSrc, /<div className="mt-2 flex items-stretch gap-1"><div className="grid min-w-0 flex-1 grid-cols-4 gap-1" aria-label="Selección de envases QA">/, "the four quick crates stay visible next to 'Otros envases QA'");
  assert.ok((hmiSrc.match(/overflow-hidden/g) ?? []).length <= 3, "no new overflow-hidden beyond the 3 pre-existing dialog containers of the base commit");
}
