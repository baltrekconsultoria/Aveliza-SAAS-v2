import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Pencil, Route, X } from "lucide-react";
import type {
  CommercialPurchaseOrder,
  OperationalPurchaseOrder,
} from "../../types/purchaseOrdersCloud";
import {
  formatPen,
  formatPurchaseOrderDate,
  isOperationalPurchaseOrder,
  purchaseOrderStatusLabel,
  purchaseOrderSyncStatusLabel,
  purchaseOrderTotalBirds,
} from "./purchaseOrderUiAdapters";
import type { PurchaseOrderProjection } from "./purchaseOrderPermissions";

interface PurchaseOrderDetailModalProps {
  order: CommercialPurchaseOrder | null;
  projection: Exclude<PurchaseOrderProjection, "none">;
  showFinancials: boolean;
  buyerLockActive: boolean;
  onClose: () => void;
  onEdit?: (order: CommercialPurchaseOrder) => void;
  onEditLogistics?: (order: OperationalPurchaseOrder) => void;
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
  onEditLogistics,
  onAssignRoute,
}: PurchaseOrderDetailModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);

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
  const showLogistics =
    projection === "operational" && operationalOrder !== null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/85 p-3 backdrop-blur-sm sm:p-6"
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
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-800 px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="font-mono text-xs font-bold text-[#d455a9]">
              {order.code}
            </p>
            <h2
              id="purchase-order-detail-title"
              className="mt-1 text-lg font-bold text-slate-100"
            >
              Detalle del pedido
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Información confirmada por PostgreSQL · Solo lectura
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {onEdit && (
              <CommercialEditAction
                order={order}
                locked={buyerLockActive && order.hasRoutes}
                onEdit={onEdit}
              />
            )}
            {onEditLogistics && operationalOrder && (
              <LogisticsEditAction
                order={operationalOrder}
                onEditLogistics={onEditLogistics}
              />
            )}
            {onAssignRoute && operationalOrder && (
              <AssignRouteAction
                order={operationalOrder}
                onAssignRoute={onAssignRoute}
              />
            )}
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Cerrar detalle"
              className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          <dl className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-slate-950/50 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Despacho
              </dt>
              <dd className="mt-1 text-sm font-semibold text-slate-200">
                {formatPurchaseOrderDate(order.dispatchDate)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Proveedor
              </dt>
              <dd className="mt-1 text-sm font-semibold text-slate-200">
                {order.supplierName}
              </dd>
              <dd className="mt-0.5 font-mono text-[11px] text-slate-500">
                {order.supplierCode}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Estado
              </dt>
              <dd className="mt-1 text-sm font-semibold text-slate-200">
                {purchaseOrderStatusLabel(order.operationalStatus)}
              </dd>
            </div>
            {showFinancials && (
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Referencia
                </dt>
                <dd className="mt-1 text-sm font-bold text-emerald-400">
                  {formatPen(order.referenceTotal ?? 0)}
                </dd>
              </div>
            )}
          </dl>

          {showLogistics && (
            <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/50 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Logística
              </h3>
              <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <dt className="text-[10px] uppercase text-slate-500">Granja</dt>
                  <dd className="mt-1 text-sm text-slate-200">
                    {operationalOrder.farmName || "Por completar"}
                  </dd>
                  {operationalOrder.farmZone && (
                    <dd className="mt-0.5 text-xs text-slate-500">
                      {operationalOrder.farmZone}
                    </dd>
                  )}
                </div>
                <div>
                  <dt className="text-[10px] uppercase text-slate-500">
                    Transportista
                  </dt>
                  <dd className="mt-1 text-sm text-slate-200">
                    {operationalOrder.carrierName || "Por completar"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase text-slate-500">Destino</dt>
                  <dd className="mt-1 text-sm text-slate-200">
                    {operationalOrder.destination || "Por completar"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase text-slate-500">
                    Sincronización
                  </dt>
                  <dd className="mt-1 text-sm text-slate-200">
                    {purchaseOrderSyncStatusLabel(order.syncStatus)}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          <div className="mt-5 overflow-x-auto rounded-xl border border-slate-800">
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
                {order.items.map((item) => (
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
            <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
              <p className="text-[10px] uppercase text-slate-500">Líneas</p>
              <p className="mt-1 text-lg font-bold text-slate-200">
                {order.itemCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
              <p className="text-[10px] uppercase text-slate-500">Jabas</p>
              <p className="mt-1 text-lg font-bold text-slate-200">
                {order.totalCrates}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
              <p className="text-[10px] uppercase text-slate-500">Aves</p>
              <p className="mt-1 text-lg font-bold text-slate-200">
                {purchaseOrderTotalBirds(order)}
              </p>
            </div>
            {showFinancials && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
                <p className="text-[10px] uppercase text-slate-500">Total PEN</p>
                <p className="mt-1 text-lg font-bold text-emerald-400">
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
}: {
  order: CommercialPurchaseOrder;
  locked: boolean;
  onEdit: (order: CommercialPurchaseOrder) => void;
}) {
  return (
    <>
      <button
        type="button"
        onClick={() => onEdit(order)}
        disabled={locked}
        aria-describedby={locked ? "purchase-order-detail-commercial-locked" : undefined}
        title={locked ? "Bloqueado: el Pedido ya tiene programación de rutas." : undefined}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-700 px-3 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-50"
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

function LogisticsEditAction({
  order,
  onEditLogistics,
}: {
  order: OperationalPurchaseOrder;
  onEditLogistics: (order: OperationalPurchaseOrder) => void;
}) {
  const isTerminal =
    order.operationalStatus === "completed" ||
    order.operationalStatus === "cancelled";

  return (
    <>
      <button
        type="button"
        onClick={() => onEditLogistics(order)}
        disabled={isTerminal}
        aria-describedby={isTerminal ? "purchase-order-detail-logistics-terminal" : undefined}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-700 px-3 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Pencil className="h-4 w-4" aria-hidden="true" />
        Editar logística
      </button>
      {isTerminal && (
        <span id="purchase-order-detail-logistics-terminal" className="sr-only">
          Los pedidos completados o cancelados no permiten editar su logística.
        </span>
      )}
    </>
  );
}

function AssignRouteAction({
  order,
  onAssignRoute,
}: {
  order: OperationalPurchaseOrder;
  onAssignRoute: (order: OperationalPurchaseOrder) => void;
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
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#971d75]/40 bg-[#971d75]/10 px-3 text-xs font-bold text-[#e17cbd] transition-colors hover:bg-[#971d75]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Route className="h-4 w-4" aria-hidden="true" />
        Asignar ruta
      </button>
      {isTerminal && (
        <span id="purchase-order-detail-assign-route-terminal" className="sr-only">
          Los pedidos completados o cancelados no permiten asignar una nueva Ruta.
        </span>
      )}
    </>
  );
}
