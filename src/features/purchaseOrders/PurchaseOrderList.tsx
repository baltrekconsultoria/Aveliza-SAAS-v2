import { Eye, Pencil, Route } from "lucide-react";
import type {
  CommercialPurchaseOrder,
  OperationalPurchaseOrder,
  PurchaseOrderOperationalStatus,
} from "../../types/purchaseOrdersCloud";
import {
  formatPen,
  formatPurchaseOrderDate,
  isOperationalPurchaseOrder,
  purchaseOrderProductSummary,
  purchaseOrderStatusLabel,
  purchaseOrderSyncStatusLabel,
} from "./purchaseOrderUiAdapters";
import type { PurchaseOrderProjection } from "./purchaseOrderPermissions";

interface PurchaseOrderListProps {
  orders: readonly CommercialPurchaseOrder[];
  projection: Exclude<PurchaseOrderProjection, "none">;
  showFinancials: boolean;
  buyerLockActive: boolean;
  onViewDetail: (orderId: string) => void;
  onEdit?: (order: CommercialPurchaseOrder) => void;
  onEditLogistics?: (order: OperationalPurchaseOrder) => void;
  onAssignRoute?: (order: OperationalPurchaseOrder) => void;
}

function statusClasses(status: PurchaseOrderOperationalStatus): string {
  switch (status) {
    case "completed":
      return "border-emerald-500/20 bg-emerald-500/15 text-emerald-400";
    case "scheduled":
      return "border-blue-500/20 bg-blue-500/15 text-blue-400";
    case "partial":
      return "border-amber-500/20 bg-amber-500/15 text-amber-400";
    case "cancelled":
      return "border-red-500/20 bg-red-500/15 text-red-400";
    case "unrouted":
    default:
      return "border-slate-700 bg-slate-800 text-slate-300";
  }
}

export function PurchaseOrderList({
  orders,
  projection,
  showFinancials,
  buyerLockActive,
  onViewDetail,
  onEdit,
  onEditLogistics,
  onAssignRoute,
}: PurchaseOrderListProps) {
  const showLogistics = projection === "operational";

  return (
    <>
      <div className="space-y-3 lg:hidden">
        {orders.map((order) => {
          const operationalOrder = isOperationalPurchaseOrder(order)
            ? order
            : null;
          return (
            <article
              key={order.supabaseId}
              className="rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-xs font-bold text-[#d455a9]">
                    {order.code}
                  </p>
                  <h3 className="mt-1 truncate text-sm font-bold text-slate-200">
                    {order.supplierName}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {formatPurchaseOrderDate(order.dispatchDate)}
                  </p>
                </div>
                {showLogistics && operationalOrder && (
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase ${statusClasses(operationalOrder.operationalStatus)}`}
                  >
                    {purchaseOrderStatusLabel(operationalOrder.operationalStatus)}
                  </span>
                )}
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-slate-500">Productos</dt>
                  <dd className="mt-1 text-slate-300">
                    {purchaseOrderProductSummary(order) || "Sin productos"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Jabas</dt>
                  <dd className="mt-1 font-semibold text-slate-300">
                    {order.totalCrates}
                  </dd>
                </div>
                {showFinancials && (
                  <div>
                    <dt className="text-slate-500">Referencia</dt>
                    <dd className="mt-1 font-semibold text-emerald-400">
                      {formatPen(order.referenceTotal ?? 0)}
                    </dd>
                  </div>
                )}
                {showLogistics && operationalOrder && (
                  <div className="col-span-2 rounded-xl border border-slate-800 bg-slate-950/40 p-3">
                    <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Logística operativa
                    </dt>
                    <dd>
                      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3">
                        <div>
                          <dt className="text-slate-500">Granja</dt>
                          <dd className="mt-1 text-slate-300">
                            {operationalOrder.farmName || "Sin asignar"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Transportista</dt>
                          <dd className="mt-1 text-slate-300">
                            {operationalOrder.carrierName || "Sin asignar"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Destino</dt>
                          <dd className="mt-1 text-slate-300">
                            {operationalOrder.destination || "Sin destino"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Estado operativo</dt>
                          <dd className="mt-1 text-slate-300">
                            {purchaseOrderStatusLabel(
                              operationalOrder.operationalStatus,
                            )}
                          </dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="text-slate-500">Sincronización</dt>
                          <dd className="mt-1 text-slate-300">
                            {purchaseOrderSyncStatusLabel(
                              operationalOrder.syncStatus,
                            )}
                          </dd>
                        </div>
                      </dl>
                    </dd>
                  </div>
                )}
              </dl>

              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => onViewDetail(order.supabaseId)}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#971d75]/40 bg-[#971d75]/10 px-4 text-xs font-bold text-[#e17cbd] transition-colors hover:bg-[#971d75]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  Ver detalle
                </button>
                {onEdit && (
                  <CommercialEditAction
                    order={order}
                    locked={buyerLockActive && order.hasRoutes}
                    onEdit={onEdit}
                  />
                )}
                {showLogistics && onEditLogistics && operationalOrder && (
                  <LogisticsEditAction
                    order={operationalOrder}
                    onEditLogistics={onEditLogistics}
                  />
                )}
                {showLogistics && onAssignRoute && operationalOrder && (
                  <AssignRouteAction
                    order={operationalOrder}
                    onAssignRoute={onAssignRoute}
                  />
                )}
              </div>
            </article>
          );
        })}
      </div>

      <div className="hidden overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900 shadow-sm lg:block">
        <table className="w-full min-w-[1080px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-950 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <th className="px-5 py-4">Pedido</th>
              <th className="px-5 py-4">Despacho</th>
              <th className="px-5 py-4">Proveedor / productos</th>
              <th className="px-5 py-4 text-right">Jabas</th>
              {showFinancials && (
                <th className="px-5 py-4 text-right">Referencia</th>
              )}
              {showLogistics && (
                <>
                  <th className="px-5 py-4 text-center">Estado operativo</th>
                  <th className="px-5 py-4">Granja / destino</th>
                  <th className="px-5 py-4">Transportista / sincronización</th>
                </>
              )}
              <th className="px-5 py-4 text-right">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-xs">
            {orders.map((order) => {
              const operationalOrder = isOperationalPurchaseOrder(order)
                ? order
                : null;
              return (
                <tr
                  key={order.supabaseId}
                  className="transition-colors hover:bg-slate-800/40"
                >
                  <td className="px-5 py-4 font-mono font-bold text-[#d455a9]">
                    {order.code}
                  </td>
                  <td className="px-5 py-4 text-slate-400">
                    {formatPurchaseOrderDate(order.dispatchDate)}
                  </td>
                  <td className="max-w-[280px] px-5 py-4">
                    <p className="truncate font-semibold text-slate-200">
                      {order.supplierName}
                    </p>
                    <p className="mt-1 truncate text-[11px] text-slate-500">
                      {purchaseOrderProductSummary(order) || "Sin productos"}
                    </p>
                  </td>
                  <td className="px-5 py-4 text-right font-semibold text-slate-300">
                    {order.totalCrates}
                  </td>
                  {showFinancials && (
                    <td className="px-5 py-4 text-right font-semibold text-emerald-400">
                      {formatPen(order.referenceTotal ?? 0)}
                    </td>
                  )}
                  {showLogistics && (
                    <>
                      <td className="px-5 py-4 text-center">
                        {operationalOrder ? (
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase ${statusClasses(operationalOrder.operationalStatus)}`}
                          >
                            {purchaseOrderStatusLabel(
                              operationalOrder.operationalStatus,
                            )}
                          </span>
                        ) : (
                          "Pendiente"
                        )}
                      </td>
                      <td className="max-w-[180px] px-5 py-4 text-slate-400">
                        {operationalOrder ? (
                          <>
                            <p className="break-words">
                              {operationalOrder.farmName || "Sin asignar"}
                            </p>
                            <p className="mt-1 break-words text-[11px] text-slate-500">
                              Destino: {operationalOrder.destination || "Sin destino"}
                            </p>
                          </>
                        ) : (
                          "Sin asignar"
                        )}
                      </td>
                      <td className="max-w-[180px] px-5 py-4 text-slate-400">
                        {operationalOrder ? (
                          <>
                            <p className="break-words">
                              {operationalOrder.carrierName || "Sin asignar"}
                            </p>
                            <p className="mt-1 break-words text-[11px] text-slate-500">
                              {purchaseOrderSyncStatusLabel(
                                operationalOrder.syncStatus,
                              )}
                            </p>
                          </>
                        ) : (
                          "Pendiente"
                        )}
                      </td>
                    </>
                  )}
                  <td className="px-5 py-4 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onViewDetail(order.supabaseId)}
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-700 px-3 text-[11px] font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                        Ver detalle
                      </button>
                      {onEdit && (
                        <CommercialEditAction
                          order={order}
                          locked={buyerLockActive && order.hasRoutes}
                          onEdit={onEdit}
                          compact
                        />
                      )}
                      {showLogistics && onEditLogistics && operationalOrder && (
                        <LogisticsEditAction
                          order={operationalOrder}
                          onEditLogistics={onEditLogistics}
                          compact
                        />
                      )}
                      {showLogistics && onAssignRoute && operationalOrder && (
                        <AssignRouteAction
                          order={operationalOrder}
                          onAssignRoute={onAssignRoute}
                          compact
                        />
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

function CommercialEditAction({
  order,
  locked,
  onEdit,
  compact = false,
}: {
  order: CommercialPurchaseOrder;
  locked: boolean;
  onEdit: (order: CommercialPurchaseOrder) => void;
  compact?: boolean;
}) {
  const reasonId = `purchase-order-commercial-locked-${order.supabaseId}`;

  return (
    <>
      <button
        type="button"
        onClick={() => onEdit(order)}
        disabled={locked}
        aria-describedby={locked ? reasonId : undefined}
        className={`inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-700 ${compact ? "px-3 text-[11px]" : "w-full justify-center px-4 text-xs"} font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-50`}
        title={locked ? "Bloqueado: el Pedido ya tiene programación de rutas." : undefined}
      >
        <Pencil className="h-4 w-4" aria-hidden="true" />
        Editar
      </button>
      {locked && (
        <span id={reasonId} className="sr-only">
          Bloqueado: el Pedido ya tiene programación de rutas.
        </span>
      )}
    </>
  );
}

function LogisticsEditAction({
  order,
  onEditLogistics,
  compact = false,
}: {
  order: OperationalPurchaseOrder;
  onEditLogistics: (order: OperationalPurchaseOrder) => void;
  compact?: boolean;
}) {
  const isTerminal =
    order.operationalStatus === "completed" ||
    order.operationalStatus === "cancelled";
  const reasonId = `purchase-order-logistics-terminal-${order.supabaseId}`;

  return (
    <>
      <button
        type="button"
        onClick={() => onEditLogistics(order)}
        disabled={isTerminal}
        aria-describedby={isTerminal ? reasonId : undefined}
        className={`inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-700 ${compact ? "px-3 text-[11px]" : "w-full justify-center px-4 text-xs"} font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-50`}
      >
        <Pencil className="h-4 w-4" aria-hidden="true" />
        Editar logística
      </button>
      {isTerminal && (
        <span id={reasonId} className="sr-only">
          Los pedidos completados o cancelados no permiten editar su logística.
        </span>
      )}
    </>
  );
}

function AssignRouteAction({
  order,
  onAssignRoute,
  compact = false,
}: {
  order: OperationalPurchaseOrder;
  onAssignRoute: (order: OperationalPurchaseOrder) => void;
  compact?: boolean;
}) {
  const isTerminal =
    order.operationalStatus === "completed" ||
    order.operationalStatus === "cancelled";
  const reasonId = `purchase-order-assign-route-terminal-${order.supabaseId}`;

  return (
    <>
      <button
        type="button"
        onClick={() => onAssignRoute(order)}
        disabled={isTerminal}
        aria-describedby={isTerminal ? reasonId : undefined}
        className={`inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#971d75]/40 bg-[#971d75]/10 ${compact ? "px-3 text-[11px]" : "w-full justify-center px-4 text-xs"} font-bold text-[#e17cbd] transition-colors hover:bg-[#971d75]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-50`}
      >
        <Route className="h-4 w-4" aria-hidden="true" />
        Asignar ruta
      </button>
      {isTerminal && (
        <span id={reasonId} className="sr-only">
          Los pedidos completados o cancelados no permiten asignar una nueva Ruta.
        </span>
      )}
    </>
  );
}
