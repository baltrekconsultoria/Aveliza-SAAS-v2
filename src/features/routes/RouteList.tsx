import { AlertTriangle, Eye, Pencil } from "lucide-react";
import type { RouteOperationalListItem, RouteOperationalStatus } from "../../types/routesCloud";
import {
  displayOrDash,
  formatCrateCapacity,
  formatRouteDate,
  routeStatusLabel,
} from "./routeUiAdapters";

interface RouteListProps {
  items: readonly RouteOperationalListItem[];
  onViewDetail: (routeId: string) => void;
  canEdit: boolean;
  onEdit: (routeId: string) => void;
}

const EDITABLE_STATUSES: ReadonlySet<RouteOperationalStatus> = new Set([
  "scheduled",
  "moving",
  "at_farm",
  "loading",
]);

function statusClasses(status: RouteOperationalStatus): string {
  switch (status) {
    case "completed":
      return "border-emerald-500/20 bg-emerald-500/15 text-emerald-400";
    case "moving":
    case "at_farm":
    case "loading":
      return "border-blue-500/20 bg-blue-500/15 text-blue-400";
    case "cancelled":
    case "annulled":
      return "border-red-500/20 bg-red-500/15 text-red-400";
    case "scheduled":
    default:
      return "border-slate-700 bg-slate-800 text-slate-300";
  }
}

function CapacityBadge({ item }: { item: RouteOperationalListItem }) {
  const label = formatCrateCapacity(
    item.assignedCratesTotal,
    item.effectiveCapacityCrates,
  );
  if (item.capacityExceeded === true) {
    const dimensions = [
      item.capacityCratesExceeded ? "jabas" : null,
      item.capacityWeightExceeded ? "peso" : null,
    ].filter(Boolean);
    return (
      <span
        className="inline-flex items-center gap-1 text-xs font-bold text-red-400"
        title={
          dimensions.length > 0
            ? `Excede capacidad de: ${dimensions.join(" y ")}`
            : undefined
        }
      >
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </span>
    );
  }
  if (item.capacityExceeded === false) {
    return <span className="text-xs font-semibold text-slate-300">{label}</span>;
  }
  return <span className="text-xs text-slate-500">{label} · sin definir</span>;
}

export function RouteList({ items, onViewDetail, canEdit, onEdit }: RouteListProps) {
  return (
    <>
      <div className="space-y-3 lg:hidden">
        {items.map((item) => (
          <article
            key={item.supabaseId}
            className="rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-xs font-bold text-[#d455a9]">
                  {item.code}
                </p>
                <h3 className="mt-1 truncate text-sm font-bold text-slate-200">
                  {item.supplierName}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {formatRouteDate(item.routeDate)} · Salida #{item.departureOrder}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase ${statusClasses(item.status)}`}
              >
                {routeStatusLabel(item.status)}
              </span>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-slate-500">Pedido</dt>
                <dd className="mt-1 font-mono text-slate-300">
                  {item.purchaseOrderCode}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Granja</dt>
                <dd className="mt-1 text-slate-300">{item.farmName}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Transportista</dt>
                <dd className="mt-1 text-slate-300">{item.carrierName ?? "Por definir"}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Chofer</dt>
                <dd className="mt-1 text-slate-300">
                  {displayOrDash(item.driverName)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Unidad / Trailer</dt>
                <dd className="mt-1 text-slate-300">
                  {displayOrDash(item.fleetUnitPlate)} / {displayOrDash(item.trailerPlate)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Capacidad</dt>
                <dd className="mt-1">
                  <CapacityBadge item={item} />
                </dd>
              </div>
            </dl>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => onViewDetail(item.supabaseId)}
                className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[#971d75]/40 bg-[#971d75]/10 px-4 text-xs font-bold text-[#e17cbd] transition-colors hover:bg-[#971d75]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                Ver detalle
              </button>
              {canEdit && EDITABLE_STATUSES.has(item.status) && (
                <button
                  type="button"
                  onClick={() => onEdit(item.supabaseId)}
                  className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  Editar
                </button>
              )}
            </div>
          </article>
        ))}
      </div>

      <div className="hidden overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900 shadow-sm lg:block">
        <table className="w-full min-w-[1200px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-950 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <th className="px-5 py-4">Ruta</th>
              <th className="px-5 py-4">Fecha / orden</th>
              <th className="px-5 py-4 text-center">Estado</th>
              <th className="px-5 py-4">Pedido / proveedor</th>
              <th className="px-5 py-4">Granja</th>
              <th className="px-5 py-4">Transportista / chofer</th>
              <th className="px-5 py-4">Unidad / trailer</th>
              <th className="px-5 py-4 text-right">Capacidad</th>
              <th className="px-5 py-4 text-right">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-xs">
            {items.map((item) => (
              <tr
                key={item.supabaseId}
                className="transition-colors hover:bg-slate-800/40"
              >
                <td className="px-5 py-4 font-mono font-bold text-[#d455a9]">
                  {item.code}
                </td>
                <td className="px-5 py-4 text-slate-400">
                  {formatRouteDate(item.routeDate)}
                  <span className="ml-1 text-slate-600">#{item.departureOrder}</span>
                </td>
                <td className="px-5 py-4 text-center">
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase ${statusClasses(item.status)}`}
                  >
                    {routeStatusLabel(item.status)}
                  </span>
                </td>
                <td className="max-w-[220px] px-5 py-4">
                  <p className="truncate font-mono text-slate-300">
                    {item.purchaseOrderCode}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-slate-500">
                    {item.supplierName}
                  </p>
                </td>
                <td className="max-w-[160px] px-5 py-4 text-slate-400">
                  <p className="truncate">{item.farmName}</p>
                  <p className="mt-1 truncate text-[11px] text-slate-500">
                    {item.farmZone}
                  </p>
                </td>
                <td className="max-w-[180px] px-5 py-4 text-slate-400">
                  <p className="truncate">{item.carrierName ?? "Por definir"}</p>
                  <p className="mt-1 truncate text-[11px] text-slate-500">
                    {displayOrDash(item.driverName)}
                  </p>
                </td>
                <td className="px-5 py-4 text-slate-400">
                  {displayOrDash(item.fleetUnitPlate)} / {displayOrDash(item.trailerPlate)}
                </td>
                <td className="px-5 py-4 text-right">
                  <CapacityBadge item={item} />
                </td>
                <td className="px-5 py-4 text-right">
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => onViewDetail(item.supabaseId)}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-700 px-3 text-[11px] font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                    >
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      Ver detalle
                    </button>
                    {canEdit && EDITABLE_STATUSES.has(item.status) && (
                      <button
                        type="button"
                        onClick={() => onEdit(item.supabaseId)}
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#971d75]/40 bg-[#971d75]/10 px-3 text-[11px] font-bold text-[#e17cbd] transition-colors hover:bg-[#971d75]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                        Editar
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
