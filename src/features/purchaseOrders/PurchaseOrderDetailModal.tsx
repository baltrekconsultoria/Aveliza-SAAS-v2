import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Pencil, RefreshCw, Route, X } from "lucide-react";
import type {
  CommercialPurchaseOrder,
  OperationalPurchaseOrder,
} from "../../types/purchaseOrdersCloud";
import type { RouteOperationalListItem } from "../../types/routesCloud";
import { listRoutesOperational } from "../routes/routesRepository";
import { normalizeRouteRepositoryError } from "../routes/routesRepositorySupport";
import { formatRouteDate, routeStatusLabel } from "../routes/routeUiAdapters";
import {
  formatPen,
  formatPurchaseOrderDate,
  isOperationalPurchaseOrder,
  purchaseOrderStatusLabel,
  purchaseOrderTotalBirds,
} from "./purchaseOrderUiAdapters";
import { sortByProductPriority } from "../products/productPriorityOrder";
import type { PurchaseOrderProjection } from "./purchaseOrderPermissions";

interface PurchaseOrderDetailModalProps {
  order: CommercialPurchaseOrder | null;
  projection: Exclude<PurchaseOrderProjection, "none">;
  showFinancials: boolean;
  buyerLockActive: boolean;
  onClose: () => void;
  onEdit?: (order: CommercialPurchaseOrder) => void;
  onAssignRoute?: (order: OperationalPurchaseOrder) => void;
}

const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "[href]",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

export function PurchaseOrderDetailModal({
  order,
  projection,
  showFinancials,
  buyerLockActive,
  onClose,
  onEdit,
  onAssignRoute,
}: PurchaseOrderDetailModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);

  const [routes, setRoutes] = useState<RouteOperationalListItem[]>([]);
  const [routesLoading, setRoutesLoading] = useState(false);
  const [routesError, setRoutesError] = useState<string | null>(null);
  const visibleItems = order
    ? sortByProductPriority(order.items, (item) => item.productName)
    : [];

  const showLogisticsRoutes =
    projection === "operational" && order !== null && isOperationalPurchaseOrder(order);

  useEffect(() => {
    if (!showLogisticsRoutes || !order) {
      setRoutes([]);
      return;
    }
    let cancelled = false;
    setRoutesLoading(true);
    setRoutesError(null);
    listRoutesOperational({ purchaseOrderId: order.supabaseId })
      .then((result) => {
        if (cancelled) return;
        setRoutes(result.items);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setRoutesError(normalizeRouteRepositoryError(error).message);
      })
      .finally(() => {
        if (!cancelled) setRoutesLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.supabaseId, showLogisticsRoutes]);

  useEffect(() => {
    if (!order) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [order]);

  useEffect(() => {
    if (!order) return;
    const activeElement = document.activeElement;
    previouslyFocusedElementRef.current =
      activeElement instanceof HTMLElement && activeElement !== document.body
        ? activeElement
        : null;
    closeButtonRef.current?.focus();

    const focusableElements = () => {
      const dialog = dialogRef.current;
      if (!dialog) return [];
      const elements: HTMLElement[] = [];
      dialog.querySelectorAll(FOCUSABLE_SELECTOR).forEach((element) => {
        if (
          element instanceof HTMLElement &&
          element.getClientRects().length > 0
        ) {
          elements.push(element);
        }
      });
      return elements;
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab") return;

      const elements = focusableElements();
      const firstElement = elements[0];
      const lastElement = elements[elements.length - 1];
      if (!firstElement || !lastElement) return;

      if (elements.length === 1 || !dialogRef.current?.contains(document.activeElement)) {
        event.preventDefault();
        firstElement.focus();
        return;
      }

      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      const previouslyFocusedElement = previouslyFocusedElementRef.current;
      if (previouslyFocusedElement?.isConnected) {
        previouslyFocusedElement.focus();
      }
    };
  }, [onClose, order]);

  if (!order) return null;

  const operationalOrder = isOperationalPurchaseOrder(order) ? order : null;

  const actionEntries: { key: string; node: ReactNode }[] = [];
  if (onEdit) {
    actionEntries.push({
      key: "edit",
      node: (
        <CommercialEditAction
          order={order}
          locked={buyerLockActive && order.hasRoutes}
          onEdit={onEdit}
          className="w-full justify-center sm:w-auto"
        />
      ),
    });
  }
  if (onAssignRoute && operationalOrder) {
    actionEntries.push({
      key: "assign-route",
      node: (
        <AssignRouteAction
          order={operationalOrder}
          onAssignRoute={onAssignRoute}
          className="w-full justify-center sm:w-auto"
        />
      ),
    });
  }
  const hasOddTrailingAction = actionEntries.length % 2 === 1;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/85 p-4 backdrop-blur-sm sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex min-h-full items-start justify-center sm:items-center">
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="purchase-order-detail-title"
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-5xl min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
      >
        <header className="flex flex-wrap items-start gap-3 border-b border-slate-800 px-4 py-4 sm:flex-nowrap sm:justify-between sm:gap-4 sm:px-6">
          <div className="min-w-0 flex-1">
            <p className="truncate font-mono text-xs font-bold text-[#d455a9]">
              {order.code}
            </p>
            <h2
              id="purchase-order-detail-title"
              className="mt-1 text-lg font-bold text-slate-100"
            >
              Detalle del pedido
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Información confirmada · Solo lectura
            </p>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle"
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] sm:order-3"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>

          {actionEntries.length > 0 && (
            <div className="grid w-full grid-cols-2 gap-2 sm:order-2 sm:flex sm:w-auto sm:flex-nowrap sm:items-center">
              {actionEntries.map((entry, index) => (
                <div
                  key={entry.key}
                  className={
                    hasOddTrailingAction && index === actionEntries.length - 1
                      ? "col-span-2"
                      : undefined
                  }
                >
                  {entry.node}
                </div>
              ))}
            </div>
          )}
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          <dl className="grid grid-cols-2 gap-4 rounded-xl border border-slate-800 bg-slate-950/50 p-4 lg:grid-cols-4">
            <div className="min-w-0">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Despacho
              </dt>
              <dd className="mt-1 break-words text-sm font-semibold text-slate-200">
                {formatPurchaseOrderDate(order.dispatchDate)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Proveedor
              </dt>
              <dd className="mt-1 break-words text-sm font-semibold text-slate-200">
                {order.supplierName}
              </dd>
              <dd className="mt-0.5 break-words font-mono text-[11px] text-slate-500">
                {order.supplierCode}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Razón social
              </dt>
              <dd className="mt-1 break-words text-sm font-semibold text-slate-200">
                {order.purchasingCompanyName ?? "Pendiente de asignación histórica"}
              </dd>
              {order.purchasingCompanyCode && (
                <dd className="mt-0.5 break-words font-mono text-[11px] text-slate-500">
                  {order.purchasingCompanyCode}
                </dd>
              )}
            </div>
            <div className="min-w-0">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Estado
              </dt>
              <dd className="mt-1 break-words text-sm font-semibold text-slate-200">
                {purchaseOrderStatusLabel(order.operationalStatus)}
              </dd>
            </div>
            {showFinancials && (
              <div className="min-w-0">
                <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Referencia
                </dt>
                <dd className="mt-1 break-words text-sm font-bold text-emerald-400">
                  {formatPen(order.referenceTotal ?? 0)}
                </dd>
              </div>
            )}
          </dl>

          {showLogisticsRoutes && operationalOrder && (
            <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/50 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Rutas / Logística
              </h3>

              {routesLoading && (
                <p className="mt-3 flex items-center gap-2 text-xs text-slate-500">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Cargando rutas…
                </p>
              )}
              {!routesLoading && routesError && (
                <p className="mt-3 flex items-center gap-2 text-xs text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {routesError}
                </p>
              )}

              {!routesLoading && !routesError && routes.length === 0 && (
                <>
                  <p className="mt-3 text-sm text-slate-400">
                    Sin rutas programadas.
                  </p>
                  {(operationalOrder.farmName || operationalOrder.carrierName || operationalOrder.destination) && (
                    <div className="mt-3 rounded-lg border border-slate-800/80 bg-slate-950/60 p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Logística preliminar / histórica del pedido
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Referencia previa a la creación de rutas — aún no es una Ruta.
                      </p>
                      <dl className="mt-2 grid grid-cols-2 gap-3 lg:grid-cols-3">
                        <div className="min-w-0">
                          <dt className="text-[10px] uppercase text-slate-500">Granja</dt>
                          <dd className="mt-0.5 break-words text-sm text-slate-300">
                            {operationalOrder.farmName || "Sin asignar"}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-[10px] uppercase text-slate-500">Transportista</dt>
                          <dd className="mt-0.5 break-words text-sm text-slate-300">
                            {operationalOrder.carrierName || "Por definir"}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-[10px] uppercase text-slate-500">Destino</dt>
                          <dd className="mt-0.5 break-words text-sm text-slate-300">
                            {operationalOrder.destination || "Sin destino"}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  )}
                </>
              )}

              {!routesLoading && !routesError && routes.length > 0 && (
                <div className="mt-3 space-y-3">
                  {routes.map((route) => (
                    <article
                      key={route.supabaseId}
                      className="min-w-0 rounded-lg border border-slate-800 bg-slate-950/60 p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-mono text-xs font-bold text-[#d455a9]">
                          {route.code}
                        </p>
                        <span className="inline-flex rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-[10px] font-bold uppercase text-slate-300">
                          {routeStatusLabel(route.status)}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {formatRouteDate(route.routeDate)} · Salida #{route.departureOrder}
                      </p>
                      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs sm:grid-cols-3">
                        <div className="min-w-0">
                          <dt className="text-slate-500">Granja</dt>
                          <dd className="mt-0.5 break-words text-slate-200">
                            {route.farmName}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-slate-500">Destino</dt>
                          <dd className="mt-0.5 break-words text-slate-200">
                            {route.destination}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-slate-500">Transportista</dt>
                          <dd className="mt-0.5 break-words text-slate-200">
                            {route.carrierName ?? "Por definir"}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-slate-500">Chofer</dt>
                          <dd className="mt-0.5 break-words text-slate-200">
                            {route.driverName ?? "Sin asignar"}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-slate-500">Unidad</dt>
                          <dd className="mt-0.5 break-words text-slate-200">
                            {route.fleetUnitPlate ?? "Sin asignar"}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-slate-500">Carreta</dt>
                          <dd className="mt-0.5 break-words text-slate-200">
                            {route.trailerPlate ?? "Sin carreta"}
                          </dd>
                        </div>
                      </dl>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Mobile <= sm: each item becomes a card, derived from the same `order.items` as the table below. */}
          <div className="mt-5 space-y-3 sm:hidden">
            {visibleItems.map((item) => (
              <article
                key={item.id}
                className="min-w-0 rounded-xl border border-slate-800 bg-slate-950/50 p-3.5"
              >
                <p className="break-words text-sm font-semibold text-slate-200">
                  {item.productName}
                </p>
                <p className="mt-0.5 break-words font-mono text-[10px] text-slate-500">
                  {item.productCode}
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs">
                  <div className="min-w-0">
                    <dt className="text-slate-500">Jabas</dt>
                    <dd className="mt-0.5 text-slate-200">{item.crates}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-slate-500">Aves/jaba</dt>
                    <dd className="mt-0.5 text-slate-200">{item.birdsPerCrate}</dd>
                  </div>
                  <div className="col-span-2 min-w-0">
                    <dt className="text-slate-500">Rango solicitado</dt>
                    <dd className="mt-0.5 break-words text-slate-200">
                      {item.requestedMinWeight.toFixed(3)}–{item.requestedMaxWeight.toFixed(3)} kg
                    </dd>
                  </div>
                  {showFinancials && (
                    <>
                      <div className="min-w-0">
                        <dt className="text-slate-500">Precio/kg</dt>
                        <dd className="mt-0.5 text-slate-200">
                          {formatPen(item.pricePerKg ?? 0)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-slate-500">Referencia</dt>
                        <dd className="mt-0.5 break-words font-semibold text-emerald-400">
                          {formatPen(item.referenceAmount ?? 0)}
                        </dd>
                      </div>
                    </>
                  )}
                </dl>
              </article>
            ))}
          </div>

          {/* Desktop/tablet > sm: existing table, unchanged. */}
          <div className="mt-5 hidden overflow-x-auto rounded-xl border border-slate-800 sm:block">
            <table className="w-full min-w-[840px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Producto</th>
                  <th className="px-4 py-3 text-right">Jabas</th>
                  <th className="px-4 py-3 text-right">Aves/jaba</th>
                  <th className="px-4 py-3 text-right">Rango solicitado</th>
                  {showFinancials && (
                    <>
                      <th className="px-4 py-3 text-right">Precio/kg</th>
                      <th className="px-4 py-3 text-right">Referencia</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {visibleItems.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-200">
                        {item.productName}
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                        {item.productCode}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right text-slate-300">
                      {item.crates}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-300">
                      {item.birdsPerCrate}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-300">
                      {item.requestedMinWeight.toFixed(3)}–{item.requestedMaxWeight.toFixed(3)} kg
                    </td>
                    {showFinancials && (
                      <>
                        <td className="px-4 py-3 text-right text-slate-300">
                          {formatPen(item.pricePerKg ?? 0)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-emerald-400">
                          {formatPen(item.referenceAmount ?? 0)}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-950/50 p-3.5">
              <p className="text-[10px] uppercase text-slate-500">Líneas</p>
              <p className="mt-1 text-lg font-bold text-slate-200">
                {order.itemCount}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-950/50 p-3.5">
              <p className="text-[10px] uppercase text-slate-500">Jabas</p>
              <p className="mt-1 text-lg font-bold text-slate-200">
                {order.totalCrates}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-950/50 p-3.5">
              <p className="text-[10px] uppercase text-slate-500">Aves</p>
              <p className="mt-1 text-lg font-bold text-slate-200">
                {purchaseOrderTotalBirds(order)}
              </p>
            </div>
            {showFinancials && (
              <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-950/50 p-3.5">
                <p className="text-[10px] uppercase text-slate-500">Total PEN</p>
                <p className="mt-1 break-words text-lg font-bold text-emerald-400">
                  {formatPen(order.referenceTotal ?? 0)}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>
      </div>
    </div>,
    document.body,
  );
}

function CommercialEditAction({
  order,
  locked,
  onEdit,
  className,
}: {
  order: CommercialPurchaseOrder;
  locked: boolean;
  onEdit: (order: CommercialPurchaseOrder) => void;
  className?: string;
}) {
  return (
    <>
      <button
        type="button"
        onClick={() => onEdit(order)}
        disabled={locked}
        aria-describedby={locked ? "purchase-order-detail-commercial-locked" : undefined}
        title={locked ? "Bloqueado: el Pedido ya tiene programación de rutas." : undefined}
        className={`inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-700 px-3 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-50 ${className ?? ""}`}
      >
        <Pencil className="h-4 w-4" aria-hidden="true" />
        Editar
      </button>
      {locked && (
        <span id="purchase-order-detail-commercial-locked" className="sr-only">
          Bloqueado: el Pedido ya tiene programación de rutas.
        </span>
      )}
    </>
  );
}

function AssignRouteAction({
  order,
  onAssignRoute,
  className,
}: {
  order: OperationalPurchaseOrder;
  onAssignRoute: (order: OperationalPurchaseOrder) => void;
  className?: string;
}) {
  const isTerminal =
    order.operationalStatus === "completed" ||
    order.operationalStatus === "cancelled";

  return (
    <>
      <button
        type="button"
        onClick={() => onAssignRoute(order)}
        disabled={isTerminal}
        aria-describedby={isTerminal ? "purchase-order-detail-assign-route-terminal" : undefined}
        className={`inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#971d75]/40 bg-[#971d75]/10 px-3 text-xs font-bold text-[#e17cbd] transition-colors hover:bg-[#971d75]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-50 ${className ?? ""}`}
      >
        <Route className="h-4 w-4" aria-hidden="true" />
        Crear ruta
      </button>
      {isTerminal && (
        <span id="purchase-order-detail-assign-route-terminal" className="sr-only">
          Los pedidos completados o cancelados no permiten crear una nueva Ruta.
        </span>
      )}
    </>
  );
}
