import { AlertTriangle, ClipboardList } from 'lucide-react';
import { boardCrateSummary, boardTruckLoad, BOARD_PROJECTION_ID, type BoardLedger, type BoardLine } from './warehouseT2BoardLedger';
import { displayEquivalentCrates, INITIAL_DISPATCH_BOARD_ORDERS, INITIAL_DISPATCH_BOARD_TRUCKS } from './warehouseT2DispatchBoardModel';
import { dispatchZoneAccent } from './warehouseT2DispatchSequenceModel';
import { availableQuantity } from './warehouseT2PartialDispatchModel';

export type DispatchDetailSelection = { kind: 'zone' | 'order' | 'truck'; id: string };
export type DispatchZoneSummary = {
  name: string;
  customerCount: number;
  orderCount: number;
  crates: number;
  incomplete: boolean;
};

export function DispatchZoneBadge({ zone }: { zone: string }) {
  return <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-bold ${dispatchZoneAccent(zone).badge}`}>{zone}</span>;
}

export function DispatchDataWarning({ children }: { children: string }) {
  return <span className="inline-flex items-start gap-1 text-xs font-semibold text-amber-950">
    <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden="true" />{children}
  </span>;
}

export function DispatchLineQuantity({ line, quantity }: { line: BoardLine; quantity: number }) {
  return <span className="inline-flex shrink-0 items-baseline gap-1.5 rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs tabular-nums">
    {line.birdType && <strong className="text-cyan-950">{line.birdType}</strong>}{line.birdType && " "}
    <strong>{quantity}</strong> {quantity === 1 ? line.unit === "jabas" ? "jaba" : "ave" : line.unit}
  </span>;
}

const detailBox = "rounded-lg border border-zinc-200 bg-white p-3";
const detailHeading = "text-lg font-bold leading-tight text-zinc-950";
const metricLabel = "text-xs font-semibold text-zinc-600";

export function WarehouseT2DispatchDetail({ selection, zones, ledger }: {
  selection: DispatchDetailSelection | null;
  zones: readonly DispatchZoneSummary[];
  ledger: BoardLedger;
}) {
  if (selection?.kind === 'order') {
    const order = INITIAL_DISPATCH_BOARD_ORDERS.find(item => item.id === selection.id);
    if (order) {
      const lines = ledger.lines.filter(line => line.projectionId === BOARD_PROJECTION_ID && line.orderId === order.id);
      const total = boardCrateSummary(lines.map(line => ({ line, quantity: line.total })));
      const pending = boardCrateSummary(lines.map(line => ({ line, quantity: availableQuantity(ledger, line, 'total') ?? 0 })));
      const bySupplier = new Map<string, BoardLine[]>();
      for (const line of lines) {
        const group = bySupplier.get(line.supplier);
        if (group) group.push(line);
        else bySupplier.set(line.supplier, [line]);
      }
      return <>
        <div className={detailBox}>
          <p className={metricLabel}>Pedido · {order.code}</p>
          <h4 className={`mt-1 ${detailHeading}`}>{order.customer}</h4>
          <div className="mt-2 flex flex-wrap items-center gap-2"><DispatchZoneBadge zone={order.zone} /><span className="text-xs text-zinc-700">{order.deliveryTime}</span></div>
          <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-zinc-200 pt-3">
            <div><dt className={metricLabel}>Total de jabas eq.</dt><dd className="mt-0.5 text-xl font-extrabold tabular-nums">{total.incomplete ? 'Incompleto' : displayEquivalentCrates(total.crates)}</dd></div>
            <div><dt className={metricLabel}>Jabas eq. pendientes</dt><dd className="mt-0.5 text-xl font-extrabold tabular-nums">{pending.incomplete ? 'Incompleto' : displayEquivalentCrates(pending.crates)}</dd></div>
          </dl>
          {total.incomplete && <div className="mt-2"><DispatchDataWarning>Dato incompleto: falta aves/jaba</DispatchDataWarning></div>}
        </div>
        <div className={detailBox}>
          <h4 className="text-sm font-bold text-zinc-950">Cantidades por proveedor</h4>
          <ul className="mt-2 divide-y divide-zinc-200">
            {[...bySupplier].map(([supplier, supplierLines]) => <li key={supplier} className="space-y-1.5 py-2 first:pt-0 last:pb-0">
              <p className="text-sm font-semibold">{supplier}</p>
              <div className="flex flex-wrap gap-1.5">{supplierLines.map(line =>
                <span key={line.lineId}><DispatchLineQuantity line={line} quantity={line.total} /></span>
              )}</div>
              {supplierLines.some(line => line.birdType === null) && <DispatchDataWarning>Tipo de ave sin informar</DispatchDataWarning>}
              {supplierLines.some(line => line.unit === 'jabas') && <p className="text-xs text-zinc-700">Las cantidades en jabas se incluyen directamente en el total.</p>}
            </li>)}
          </ul>
        </div>
      </>;
    }
  }
  if (selection?.kind === 'truck') {
    const truck = INITIAL_DISPATCH_BOARD_TRUCKS.find(item => item.id === selection.id);
    if (truck) {
      const load = boardTruckLoad(ledger, truck.id);
      return <div className={detailBox}>
        <p className={metricLabel}>Camión</p>
        <h4 className={`mt-1 ${detailHeading}`}>{truck.code}</h4>
        <dl className="mt-3 grid gap-3 text-sm">
          <div><dt className={metricLabel}>Placa</dt><dd className="font-semibold">{truck.plate ?? 'Sin informar'}</dd></div>
          <div><dt className={metricLabel}>Chofer</dt><dd className="font-semibold">{truck.driver ?? 'Sin informar'}</dd></div>
          <div className="grid grid-cols-2 gap-2 border-t border-zinc-200 pt-3">
            <div><dt className={metricLabel}>Capacidad</dt><dd className="text-base font-extrabold tabular-nums">{displayEquivalentCrates(truck.nominalCapacityEquivalentCrates)} jabas eq.</dd></div>
            <div><dt className={metricLabel}>Carga actual</dt><dd className="text-base font-extrabold tabular-nums">{load === null ? 'Sin acreditar' : `${displayEquivalentCrates(load)} jabas eq.`}</dd></div>
          </div>
        </dl>
      </div>;
    }
  }
  if (selection?.kind === 'zone') {
    const zone = zones.find(item => item.name === selection.id);
    return <div className={detailBox}>
      <p className={metricLabel}>Zona</p>
      <h4 className={`mt-1 ${detailHeading}`}>{selection.id}</h4>
      <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-zinc-200 pt-3">
        <div><dt className={metricLabel}>Pedidos pendientes</dt><dd className="text-xl font-extrabold">{zone?.orderCount ?? 0}</dd></div>
        <div><dt className={metricLabel}>Clientes pendientes</dt><dd className="text-xl font-extrabold">{zone?.customerCount ?? 0}</dd></div>
        <div className="col-span-2"><dt className={metricLabel}>{zone?.incomplete ? 'Jabas eq. pendientes conocidas' : 'Jabas eq. pendientes'}</dt><dd className="text-xl font-extrabold tabular-nums">{displayEquivalentCrates(zone?.crates ?? 0)}</dd></div>
      </dl>
      {zone?.incomplete && <DispatchDataWarning>Dato incompleto: falta aves/jaba</DispatchDataWarning>}
    </div>;
  }
  return <div className={detailBox}><p className="flex items-center gap-2 text-sm text-zinc-700"><ClipboardList className="size-4 shrink-0" aria-hidden="true" />Toca una zona, pedido o camión para ver sus datos.</p></div>;
}
