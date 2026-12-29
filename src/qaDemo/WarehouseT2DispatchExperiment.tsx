import { useReducer, useState } from "react";
import { boardButtonClass } from "../features/warehouseT2/WarehouseT2BoardPartial";
import { displayEquivalentCrates } from "../features/warehouseT2/warehouseT2DispatchBoardModel";
import { qaNumericTouchConfirmClass, WarehouseT2QaNumericTouchPad } from "../features/warehouseT2/WarehouseT2QaNumericTouchPad";
import type { DispatchProjectedLine, DispatchResolution } from "../features/warehouseT2/warehouseT2DispatchProjection";
import { experimentOrders, experimentTrucks } from "./dispatchExperimentFixtures";
import { createDispatchExperiment, dispatchExperimentReducer, experimentReservations, inspectDispatchExperiment } from "./dispatchExperimentModel";

const inputClass = "min-h-11 w-full rounded-md border border-zinc-500 bg-white px-2 text-sm text-zinc-950 outline-none focus-visible:ring-2 focus-visible:ring-cyan-700";
const labelClass = "grid gap-1 text-xs font-semibold";
const tileClass = "rounded-lg border border-zinc-300 bg-white p-3";
const sexLabels = { female: "Hembra", male: "Macho", mixed: "Mixto", not_applicable: "No aplica" };
const fieldLabels = { quantity: "Total", femaleQuantity: "Hembra", maleQuantity: "Macho" };

function resolutionLabel<T>(resolution: DispatchResolution<T>, label: (value: T) => string) {
  if (resolution.state === "accredited") return label(resolution.value);
  return resolution.state === "ambiguous" ? "Ambiguo" : "Sin acreditar";
}

function SourceDetails({ line, factorRequired }: { line: DispatchProjectedLine; factorRequired: boolean }) {
  const { total, female, male, components } = line.demand.confirmed;
  const referenceValues = [["Total", total], ["Hembra", female], ["Macho", male]] as const;
  const diagnoses = line.diagnostics.filter(item => ["identity", "mapping", "supplier", "product", "variant", "sex", "confirmed"].includes(item.field)
    || (factorRequired && item.field === "birdsPerCrate"));
  return <div className={`${tileClass} space-y-2`}>
    <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
      <div><dt className="text-xs text-zinc-600">Proveedor</dt><dd>{resolutionLabel(line.supplier, value => line.original.supplierName ?? value)}</dd></div>
      <div><dt className="text-xs text-zinc-600">Producto</dt><dd>{resolutionLabel(line.product, value => line.original.productName ?? value)}</dd></div>
      <div><dt className="text-xs text-zinc-600">Variante</dt><dd>{resolutionLabel(line.variant, value => value ?? "Sin variante")}</dd></div>
      <div><dt className="text-xs text-zinc-600">Sexo de la línea</dt><dd>{resolutionLabel(line.sex, value => sexLabels[value])}</dd></div>
      <div><dt className="text-xs text-zinc-600">Unidad original</dt><dd>{line.original.unit ?? "Sin informar"}</dd></div>
    </dl>
    <p className="border-t border-zinc-200 pt-2 text-xs text-zinc-700">
      Origen confirmado · {referenceValues.filter(([, observation]) => observation.value !== null)
        .map(([label, observation]) => `${label}: ${observation.value}`).join(" · ")}
    </p>
    <p className="text-xs font-semibold">{components.length} {components.length === 1 ? "componente acreditado" : "componentes acreditados"}</p>
    {diagnoses.length > 0 && <ul aria-label="Diagnósticos de correspondencia" className="space-y-0.5 text-xs text-amber-900">
      {diagnoses.map((item, index) => <li key={`${item.field}-${index}`}>{item.message}</li>)}
    </ul>}
  </div>;
}

export function WarehouseT2DispatchExperiment() {
  const [open, setOpen] = useState(false);
  const [state, dispatch] = useReducer(dispatchExperimentReducer, undefined, createDispatchExperiment);
  const view = inspectDispatchExperiment(state);
  const order = experimentOrders.find(item => item.id === view.source.line.ref.externalOrderId)!;
  const availability = view.balances?.availability;
  const sufficient = availability?.state === "positive" && view.validQuantity && view.quantity <= availability.remaining;
  const stockStatus = availability?.state === "positive"
    ? `${availability.remaining} ${view.source.unit}${view.validQuantity ? sufficient ? " · Saldo suficiente" : " · Saldo insuficiente" : ""}`
    : availability?.state === "zero" ? `0 ${view.source.unit} · Saldo cero`
      : availability?.state === "unknown" ? "Saldo desconocido" : "Sin correspondencia acreditada";
  const reservations = experimentReservations(state);
  const label = (field: keyof typeof fieldLabels | undefined) => field ? fieldLabels[field] : "Sin base acreditada";

  return <div id="dispatch-b3-control" className="mt-1 space-y-2">
    <button type="button" className={boardButtonClass} aria-expanded={open} aria-controls="dispatch-b3-experiment"
      onClick={() => setOpen(value => !value)}>Asignación parcial experimental · MOCK</button>
    {open && <section id="dispatch-b3-experiment" aria-labelledby="dispatch-b3-heading" className="space-y-3 rounded-xl border border-cyan-800 bg-cyan-50 p-3 text-zinc-950 sm:p-4">
      <header>
        <h3 id="dispatch-b3-heading" className="text-lg font-bold">Asignación parcial experimental</h3>
        <p className="text-sm text-zinc-700">Pedidos y camiones MOCK en una sesión independiente del tablero.</p>
      </header>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="space-y-2">
          <div className={`${tileClass} grid gap-2 sm:grid-cols-2`}>
            <label className={`${labelClass} sm:col-span-2`}>Pedido experimental
              <select className={inputClass} value={order.id} onChange={event => {
                const next = experimentOrders.find(item => item.id === event.target.value);
                if (next?.options[0]) dispatch({ type: "source", key: next.options[0].key });
              }}>{experimentOrders.map(item => <option key={item.id} value={item.id}>{item.id} · {item.description}</option>)}</select>
            </label>
            <label className={labelClass}>Línea y componente
              <select className={inputClass} value={view.source.key} onChange={event => dispatch({ type: "source", key: event.target.value })}>
                {order.options.map(item => <option key={item.key} value={item.key}>{item.line.ref.externalLineId} · {label(item.demand?.field)}</option>)}
              </select>
            </label>
            <label className={labelClass}>Camión experimental
              <select className={inputClass} value={view.truck.id} onChange={event => {
                const truck = experimentTrucks.find(item => item.id === event.target.value);
                if (truck) dispatch({ type: "truck", id: truck.id });
              }}>{experimentTrucks.map(item => <option key={item.id} value={item.id}>{item.id}</option>)}</select>
            </label>
          </div>
          <SourceDetails line={view.source.line} factorRequired={view.source.unit === "UND"} />
          <div className={`${tileClass} space-y-1 text-sm`} aria-live="polite">
            <p>Pendiente del pedido <strong>{view.balances ? `${view.balances.pending.remaining} ${view.balances.pending.unit}` : "Sin acreditar"}</strong></p>
            <p>Disponibilidad simulada <strong>{stockStatus}</strong></p>
            {view.validQuantity && view.balances && view.quantity > view.balances.pending.remaining && <p className="text-amber-900">La cantidad supera el pendiente.</p>}
            {view.changed && <p className="font-semibold text-amber-900">Cambió la versión del saldo. Revise los saldos para continuar.</p>}
            {view.changed && <button type="button" className={boardButtonClass} onClick={() => dispatch({ type: "refresh" })}>Revisar saldos</button>}
          </div>
          {view.canCompete && <button type="button" className={boardButtonClass} onClick={() => dispatch({ type: "compete" })}>Simular reserva de otro pedido</button>}
        </div>
        <form aria-label="Reserva parcial experimental" className={`${tileClass} space-y-2`} onSubmit={event => { event.preventDefault(); dispatch({ type: "confirm" }); }}
          onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); dispatch({ type: "cancel" }); } }}>
          <label className={labelClass}>Cantidad solicitada {view.source.unit && `(${view.source.unit})`}
            <input aria-label="Cantidad experimental solicitada" className={`${inputClass} max-w-40`} type="text" inputMode="none"
              value={state.draft.amount} onChange={event => dispatch({ type: "amount", value: event.target.value })} />
          </label>
          {state.draft.amount && !view.validQuantity && <p className="text-xs text-amber-900">Ingrese una cantidad entera positiva.</p>}
          <section aria-label="Capacidad vehicular simulada" className="space-y-1 rounded-md border border-zinc-300 bg-zinc-50 p-2 text-sm">
            <h4 className="font-semibold">Capacidad vehicular simulada</h4>
            <p>Carga actual {displayEquivalentCrates(view.load)} / {displayEquivalentCrates(view.truck.capacity)} jabas eq.</p>
            {view.factor === null && <p className="text-amber-900">Equivalencia sin acreditar. La confirmación queda bloqueada en esta prueba QA.</p>}
            {view.projected !== null && <p>Carga proyectada {displayEquivalentCrates(view.projected)} jabas eq.</p>}
            {view.excess > 0 && <div className="rounded border border-amber-500 bg-amber-50 p-2 text-amber-950">
              <p><strong>Sobrecarga de {displayEquivalentCrates(view.excess)} jabas eq.</strong></p>
              <label className="flex min-h-11 items-center gap-2">
                <input className="size-4" type="checkbox" checked={view.accepted} onChange={event => dispatch({ type: "accept_capacity", checked: event.target.checked })} />
                Acepto la sobrecarga experimental
              </label>
            </div>}
          </section>
          <WarehouseT2QaNumericTouchPad label="Teclado táctil experimental" draft={state.draft.amount}
            onDraft={value => dispatch({ type: "amount", value })}>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={!view.canConfirm} className={qaNumericTouchConfirmClass}>Confirmar reserva MOCK</button>
              <button type="button" className={boardButtonClass} onClick={() => dispatch({ type: "cancel" })}>Cancelar borrador</button>
            </div>
          </WarehouseT2QaNumericTouchPad>
        </form>
      </div>
      {state.notice && <p role="status" className="text-sm font-semibold text-cyan-900">{state.notice}</p>}
      {reservations.length > 0 && <section aria-label="Reservas experimentales activas" className={tileClass}>
        <h4 className="font-semibold">Reservas MOCK activas</h4>
        <ul className="divide-y divide-zinc-200">
          {reservations.map(reservation => <li key={reservation.key} className="flex flex-wrap items-center justify-between gap-2 py-1 text-sm">
            <span>{reservation.lines.map(line => `${line.demand.externalOrderId} · ${line.quantity} ${line.unit}`).join(", ")} · {reservation.truckId ?? "Otro despacho QA"}</span>
            <button type="button" className={boardButtonClass} onClick={() => dispatch({ type: "undo", key: reservation.key })}>Deshacer reserva</button>
          </li>)}
        </ul>
      </section>}
    </section>}
  </div>;
}
