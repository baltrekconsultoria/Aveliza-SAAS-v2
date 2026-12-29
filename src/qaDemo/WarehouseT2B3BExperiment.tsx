import { useReducer, useState, type Dispatch } from "react";
import { readMockDispatchAuthorizationManifest, type MockDispatchCycleLoad } from "../features/warehouseT2/warehouseT2MockDispatchLifecycle";
import { WarehouseT2QaNumericTouchPad, qaNumericTouchConfirmClass } from "../features/warehouseT2/WarehouseT2QaNumericTouchPad";
import { b3bEvidence, b3bFleet, b3bOrders } from "./dispatchB3BFixtures";
import { b3bReducer, createB3BState, inspectB3B, remainingB3BReturns, type B3BAction, type B3BState } from "./dispatchB3BModel";

const field = "min-h-11 w-full rounded-lg border border-zinc-400 bg-white px-3 text-sm text-zinc-950 focus-visible:outline-2 focus-visible:outline-teal-700";
const label = "grid gap-1 text-xs font-semibold text-zinc-700";
const button = "min-h-11 touch-manipulation rounded-lg border border-teal-800 bg-white px-3 text-sm font-semibold text-teal-950 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-teal-700 disabled:opacity-50";
const primary = qaNumericTouchConfirmClass + " px-3 text-sm";
const panel = "min-w-0 space-y-3 rounded-xl border border-zinc-200 bg-white p-4";
const unknown = "Desconocido";
const phase = { preparing: "En preparación", closed: "Cerrada", authorized: "Salida autorizada",
  departed: "Salida física registrada", cancelled: "Cancelada" };
const stock = { positive: "Saldo positivo", insufficient: "Saldo insuficiente", zero: "Saldo cero", unknown: "Saldo desconocido" };
const sex = { female: "Hembra", male: "Macho", mixed: "Mixto", not_applicable: "No aplica" };
const amount = (value: number | null, unit: string) => value === null ? unknown : `${value} ${unit}`;

function Metrics({ rows }: { rows: readonly [string, string][] }) {
  return <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
    {rows.map(([name, value]) => <div key={name} className="min-w-0 rounded-lg bg-zinc-50 px-3 py-2">
      <dt className="text-xs text-zinc-600">{name}</dt><dd className="break-words text-sm font-semibold text-zinc-950">{value}</dd>
    </div>)}
  </dl>;
}

function Returns({ load, dispatch }: { load: MockDispatchCycleLoad; dispatch: Dispatch<B3BAction> }) {
  const remaining = remainingB3BReturns(load);
  const [lineId, setLineId] = useState(remaining[0]?.lineId ?? "");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [destination, setDestination] = useState<"stock" | "temporary">("stock");
  const scope = { loadId: load.fleet.id, version: load.version };
  return <section aria-label="Devolución B3-B" className="space-y-3 border-t border-zinc-200 pt-3">
    <h5 className="font-semibold">Devolución</h5>
    {remaining.length > 0 && <form className="grid gap-2 sm:grid-cols-2" onSubmit={event => {
      event.preventDefault();
      dispatch({ ...scope, type: "register_return", lineId, amount: quantity, reason });
    }}>
      <label className={label}>Línea despachada
        <select className={field} value={lineId} onChange={event => setLineId(event.target.value)}>
          {remaining.map(line => <option key={line.lineId} value={line.lineId}>
            {line.demand.externalOrderId} · {line.demand.externalLineId} · {amount(line.quantity, line.unit)} por devolver
          </option>)}
        </select>
      </label>
      <label className={label}>Cantidad a devolver
        <input aria-label="Cantidad a devolver B3-B" className={field} inputMode="numeric" value={quantity}
          onChange={event => setQuantity(event.target.value)} />
      </label>
      <label className={label + " sm:col-span-2"}>Motivo de devolución
        <input aria-label="Motivo de devolución B3-B" className={field} value={reason} onChange={event => setReason(event.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button type="submit" className={button} disabled={!quantity || !reason.trim()}>Registrar devolución parcial</button>
        <button type="button" className={button} disabled={!reason.trim()}
          onClick={() => dispatch({ ...scope, type: "register_full_return", reason })}>Registrar devolución completa</button>
      </div>
    </form>}
    {[...load.returns.values()].some(item => item.status === "registered") && <label className={label + " max-w-sm"}>Destino de recepción
      <select className={field} value={destination} onChange={event => setDestination(event.target.value === "temporary" ? "temporary" : "stock")}>
        <option value="stock">Almacén · Elegible MOCK</option><option value="temporary">Temporal · Excluido MOCK</option>
      </select>
    </label>}
    {[...load.returns.values()].map(record => <div key={record.id} className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-sm">
      <strong>{record.status === "received" ? "Recibida físicamente" : "Registrada · Pendiente de recepción"}</strong>
      <p>{record.lines.map(line => amount(line.quantity, line.unit) + " · " + line.demand.externalLineId).join(" / ")}</p>
      <p className="text-xs text-zinc-600">{record.id} · {record.registration.reason}</p>
      {record.status === "registered" && <button type="button" className={button + " mt-2"}
        onClick={() => dispatch({ ...scope, type: "receive_return", returnId: record.id, destination })}>Acreditar recepción física</button>}
    </div>)}
  </section>;
}

function Load({ state, load, dispatch }: { key?: string; state: B3BState; load: MockDispatchCycleLoad; dispatch: Dispatch<B3BAction> }) {
  const [permit, setPermit] = useState(false);
  const scope = { loadId: load.fleet.id, version: load.version };
  const unlocked = load.phase === "preparing" || load.phase === "closed";
  const reviewed = readMockDispatchAuthorizationManifest(state.cycle, load.fleet.id);
  const lines = reviewed ?? load.authorization?.lines;
  return <div className="space-y-3">
    <Metrics rows={[
      ["Estado de la carga", phase[load.phase]], ["Camión asignado", load.fleet.resources.unit.label], ["Chofer asignado", load.fleet.resources.driver.label],
      ["Estado de la salida", load.departureId ? "Registrada físicamente" : load.authorization ? "Autorizada" : "Sin autorización"],
      ["Jabas al fijar carga", amount(load.fleet.calculated.crates, "jabas")],
      ["Capacidad al fijar carga", amount(load.fleet.resources.effectiveCapacity.crates?.value ?? null, "jabas")], ["Versión", String(load.version)],
    ]} />
    {lines && <p className="text-sm"><strong>Manifiesto</strong> · {lines.map(line => amount(line.quantity, line.unit)).join(" + ")}</p>}
    {load.authorization && <p className="rounded-lg bg-teal-50 p-3 text-sm font-semibold text-teal-950">
      Autorización registrada por {load.authorization.actorId}. El deshacer simple se bloqueó al autorizar la salida.
    </p>}
    {unlocked && <div className="flex flex-wrap gap-2">
      {load.phase === "preparing" && <button type="button" className={primary} disabled={!load.reservationKeys.length}
        onClick={() => dispatch({ ...scope, type: "close" })}>Cerrar carga</button>}
      <button type="button" className={button} disabled={!load.reservationKeys.length} onClick={() => dispatch({ ...scope, type: "undo" })}>Deshacer reserva B3-B</button>
      <button type="button" className={button} onClick={() => dispatch({ ...scope, type: "cancel" })}>Cancelar carga</button>
    </div>}
    {load.phase === "closed" && <div className="flex flex-wrap items-center gap-2">
      <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={permit}
        onChange={event => setPermit(event.target.checked)} /> Aplicar permiso de salida MOCK</label>
      <button type="button" className={primary} disabled={!permit || !reviewed}
        onClick={() => dispatch({ ...scope, type: "authorize", permit })}>Autorizar salida</button>
    </div>}
    {load.phase === "authorized" && <button type="button" className={primary}
      onClick={() => dispatch({ ...scope, type: "depart" })}>Registrar salida física</button>}
    {load.phase === "departed" && <Returns load={load} dispatch={dispatch} />}
  </div>;
}

export function WarehouseT2B3BExperiment() {
  const [open, setOpen] = useState(false);
  const [state, dispatch] = useReducer(b3bReducer, undefined, createB3BState);
  const view = inspectB3B(state);
  const { source, inventory, pending, assessed } = view;
  const draft = state.draft;
  const unit = source.component.unit;
  const proposed = assessed.status === "proposed" ? assessed.projection : null;
  const selectedLoad = state.selectedLoadId ? state.cycle.loads.get(state.selectedLoadId) : undefined;
  const conversion = view.loadDraft.groups.find(group => group.lines.some(line => line.source.externalLineId === source.key));
  const factor = conversion?.status === "calculated" ? conversion.appliedDensity?.birdsPerCrate : null;
  const insufficient = view.reservation?.status === "rejected" && view.reservation.issues.some(issue =>
    issue.code === "insufficient_availability" || issue.code === "insufficient_demand");
  return <div id="dispatch-b3b-control" className="mt-2">
    <button type="button" className={button} aria-expanded={open} aria-controls="dispatch-b3b-experiment"
      onClick={() => setOpen(!open)}>Ciclo de despacho B3-B · MOCK</button>
    {open && <section id="dispatch-b3b-experiment" className="mt-2 space-y-3 rounded-2xl border border-teal-900/20 bg-zinc-100 p-3 text-zinc-950 sm:p-4"
      aria-labelledby="dispatch-b3b-heading">
      <header className="rounded-xl bg-teal-950 px-4 py-3 text-white">
        <h3 id="dispatch-b3b-heading" className="text-xl font-bold">Programación T2 · Ciclo de despacho MOCK</h3>
        <p className="text-sm text-teal-100">Pedidos, almacén y flota sintéticos. Sesión de revisión sin almacenamiento.</p>
      </header>
      {state.notice && <p role="status" className="rounded-lg border border-teal-300 bg-teal-50 p-3 text-sm font-semibold text-teal-950">{state.notice}</p>}
      <div className="grid gap-3 xl:grid-cols-2">
        <div className={panel}>
          <h4 className="text-base font-bold">Pedido y disponibilidad</h4>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className={label}>Pedido B3-B
              <select aria-label="Pedido B3-B" className={field} value={view.order.id} onChange={event => dispatch({
                type: "source", lineKey: b3bOrders.find(order => order.id === event.target.value)!.lines[0].key,
              })}>
                {b3bOrders.map(order => <option key={order.id} value={order.id}>{order.id} · {order.label}</option>)}
              </select>
            </label>
            <label className={label}>Línea B3-B
              <select aria-label="Línea B3-B" className={field} value={source.key} onChange={event => dispatch({ type: "source", lineKey: event.target.value })}>
                {view.order.lines.map(item => <option key={item.key} value={item.key}>{item.key} · {item.offer.label}</option>)}
              </select>
            </label>
          </div>
          <Metrics rows={[["Proveedor", source.line.original.supplierName ?? unknown], ["Producto", source.line.original.productName ?? unknown],
            ["Variante", source.line.variant.value ?? unknown], ["Sexo", sex[source.line.sex.value!] ?? unknown],
            ["Unidad original", source.line.original.unit ?? unknown], ["Pendiente", amount(pending.remaining, unit)]]} />
          <div data-b3b-inventory aria-live="polite">
            <Metrics rows={[["Existencia física", amount(inventory.physical, unit)], ["Reservado", amount(inventory.reserved, unit)],
              ["Disponible neto", amount(inventory.net, unit)]]} />
            <p className="mt-1 text-sm font-semibold">{stock[inventory.state]}</p>
          </div>
          <p className="text-xs text-zinc-600">Origen acreditado MOCK · {b3bEvidence.demand.reference} · {b3bEvidence.inventory.reference}</p>
          {source.line.demand.confirmed.female.value !== null && <p className="text-xs text-zinc-700">
            Hembra informada: {source.line.demand.confirmed.female.value}. La base acreditada conserva un solo componente.
          </p>}
          <button type="button" className={button} disabled={inventory.physical === null}
            onClick={() => dispatch({ type: "receive_stock" })}>Simular recepción de 12 {unit}</button>
        </div>
        <form aria-label="Reserva B3-B" className={panel} onSubmit={event => {
          event.preventDefault(); dispatch({ type: "reserve", serial: state.serial });
        }} onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); dispatch({ type: "discard" }); } }}>
          <h4 className="text-base font-bold">Reserva y flota</h4>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className={label}>Modalidad
              <select aria-label="Modalidad B3-B" className={field} value={draft.mode}
                onChange={event => dispatch({ type: "mode", mode: event.target.value === "whole" ? "whole" : "partial" })}>
                <option value="partial">Asignación parcial</option><option value="whole">Pedido completo</option>
              </select>
            </label>
            <label className={label}>Camión y chofer T2
              <select aria-label="Camión y chofer B3-B" className={field} value={draft.unitId}
                onChange={event => dispatch({ type: "unit", unitId: event.target.value })}>
                {b3bFleet.units.map(truck => <option key={truck.id} value={truck.id}>{truck.label} · {
                  b3bFleet.drivers.find(driver => driver.id === b3bFleet.assignments.find(item => item.unitId === truck.id)?.driverId)?.label
                }</option>)}
              </select>
            </label>
          </div>
          {draft.mode === "partial" ? <label className={label}>Cantidad solicitada ({unit})
            <input aria-label="Cantidad solicitada B3-B" className={field + " max-w-xs"} inputMode="none" value={draft.amount}
              onChange={event => dispatch({ type: "amount", value: event.target.value })} />
          </label> : <p className="text-sm"><strong>Cantidad solicitada</strong> · {view.entries.map(({ amount: value, row }) =>
            amount(value, row.component.unit) + " · " + row.offer.label).join(" / ")}</p>}
          <Metrics rows={[["Densidad programada", unit === "UND" ? amount(source.offer.programmed, "aves/jaba") : "No aplica"],
            ["Densidad aplicada", unit === "UND" ? amount(factor ?? null, "aves/jaba") : "Jabas nativas"],
            ["Jabas calculadas", amount(proposed?.calculated.crates ?? null, "jabas")],
            ["Capacidad efectiva", amount(proposed?.resources.effectiveCapacity.crates?.value ?? null, "jabas")],
            ["Chofer vigente", proposed?.resources.driver.label ?? unknown]]} />
          <p className="text-xs text-zinc-600">{b3bEvidence.density.reference} · {b3bEvidence.fleet.reference}</p>
          {insufficient && <p className="text-sm font-semibold text-amber-950">Saldo insuficiente para la cantidad solicitada.</p>}
          {view.stale && <div className="space-y-1 text-sm text-amber-950"><p>Cambió la versión del saldo. La cantidad solicitada se conserva.</p>
            <button type="button" className={button} onClick={() => dispatch({ type: "refresh" })}>Revisar saldos B3-B</button></div>}
          {!!proposed?.warnings.length && <div className="rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950">
            <strong>{proposed.warnings.map(item => "Sobrecarga de " + item.excess
              + (item.dimension === "crates" ? item.excess === 1 ? " jaba" : " jabas" : " kg")).join(" · ")}</strong>
            <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={view.accepted}
              onChange={event => dispatch({ type: "accept_overload", checked: event.target.checked })} /> Acepto la sobrecarga B3-B</label>
          </div>}
          {draft.mode === "partial" && <WarehouseT2QaNumericTouchPad label="Teclado táctil B3-B" draft={draft.amount}
            onDraft={value => dispatch({ type: "amount", value })}>{null}</WarehouseT2QaNumericTouchPad>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primary} disabled={!view.canReserve}>Confirmar reserva B3-B</button>
            <button type="button" className={button} onClick={() => dispatch({ type: "discard" })}>Cancelar borrador B3-B</button>
          </div>
        </form>
      </div>
      <section aria-label="Carga y salida B3-B" className={panel}>
        <h4 className="text-base font-bold">Carga, salida y devolución</h4>
        {selectedLoad ? <>
          <label className={label + " max-w-sm"}>Carga B3-B
            <select className={field} value={state.selectedLoadId!} onChange={event => dispatch({ type: "choose_load", id: event.target.value })}>
              {[...state.cycle.loads.values()].map(load => <option key={load.fleet.id} value={load.fleet.id}>
                {load.fleet.code} · {phase[load.phase]}
              </option>)}
            </select>
          </label>
          <Load key={selectedLoad.fleet.id + ":" + selectedLoad.version} state={state} load={selectedLoad} dispatch={dispatch} />
          {state.lastCommand && <button type="button" className={button}
            onClick={() => dispatch({ type: "replay" })}>Reintentar última transición</button>}
        </> : <p className="text-sm text-zinc-600">Confirme una reserva para preparar la primera carga.</p>}
      </section>
    </section>}
  </div>;
}
