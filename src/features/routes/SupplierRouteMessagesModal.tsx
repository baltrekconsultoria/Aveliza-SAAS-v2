import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Check, Copy, ExternalLink, RefreshCw, X } from "lucide-react";
import type { OperationalPurchaseOrder } from "../../types/purchaseOrdersCloud";
import type { RouteDetail, RouteOperationalListItem } from "../../types/routesCloud";
import { getRouteDetail } from "./routesRepository";
import {
  assignSupplierOrdinals,
  formatSupplierRouteMessages,
  groupRoutesBySupplier,
  type SupplierOrdinalRoute,
  type SupplierRouteMessageData,
  validateSupplierRouteMessageData,
} from "./supplierRouteMessages";
import { listAllSupplierMessageRoutes } from "./supplierRouteMessagesRepository";

interface SupplierRouteMessagesModalProps {
  initialDate: string;
  orders: readonly OperationalPurchaseOrder[];
  getOrderById: (purchaseOrderId: string) => Promise<OperationalPurchaseOrder>;
  onClose: () => void;
}

type LoadState = "idle" | "loading" | "success" | "error";

interface GeneratedMessage {
  supplierId: string;
  text: string;
}

type ActionFeedback =
  | { type: "success"; message: string }
  | { type: "error"; message: string }
  | null;

function localToday(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toOrdinalRoute(route: RouteOperationalListItem): Omit<SupplierOrdinalRoute, "supplierOrdinal"> {
  return {
    supabaseId: route.supabaseId,
    supplierId: route.supplierId,
    supplierName: route.supplierName,
    departureOrder: route.departureOrder,
    fleetUnitPlate: route.fleetUnitPlate,
    farmName: route.farmName,
  };
}

function toMessageData(
  detail: RouteDetail,
  supplierOrdinal: number,
  purchasingCompanyName: string | null,
): SupplierRouteMessageData {
  return {
    routeId: detail.supabaseId,
    supplierOrdinal,
    supplierName: detail.supplierName,
    origin: detail.origin,
    destination: detail.destination,
    assignedCratesTotal: detail.assignedCratesTotal,
    fleetUnitPlate: detail.fleetUnitPlate,
    trailerPlate: detail.trailerPlate,
    carrierName: detail.carrierName,
    driverName: detail.driverName,
    farmName: detail.farmName,
    farmZone: detail.farmZone,
    purchasingCompanyName,
    lines: detail.lines.map((line) => ({
      productName: line.productName,
      assignedCrates: line.assignedCrates,
      birdsPerCrate: line.birdsPerCrate,
    })),
  };
}

export function SupplierRouteMessagesModal({
  initialDate,
  orders,
  getOrderById,
  onClose,
}: SupplierRouteMessagesModalProps) {
  const [date, setDate] = useState(initialDate || localToday());
  const [routes, setRoutes] = useState<RouteOperationalListItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [generatingSupplierId, setGeneratingSupplierId] = useState<string | null>(null);
  const [generated, setGenerated] = useState<GeneratedMessage | null>(null);
  const [generationErrors, setGenerationErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<ActionFeedback>(null);
  const mountedRef = useRef(false);
  const loadGenerationRef = useRef(0);
  const actionLockRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loadGenerationRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (actionFeedback?.type !== "success") return;
    const timeout = window.setTimeout(() => setActionFeedback(null), 4000);
    return () => window.clearTimeout(timeout);
  }, [actionFeedback]);

  const ordinalRoutes = useMemo(
    () => assignSupplierOrdinals(routes.map(toOrdinalRoute)),
    [routes],
  );
  const groups = useMemo(() => groupRoutesBySupplier(ordinalRoutes), [ordinalRoutes]);

  const reload = useCallback(async () => {
    const generation = ++loadGenerationRef.current;
    setLoadState("loading");
    setLoadError(null);
    setNotice(null);
    setGenerated(null);
    setGenerationErrors([]);
    try {
      const nextRoutes = await listAllSupplierMessageRoutes(date);
      if (!mountedRef.current || generation !== loadGenerationRef.current) return;
      const availableIds = new Set(nextRoutes.map((route) => route.supabaseId));
      setRoutes(nextRoutes);
      setSelectedIds((current) => new Set([...current].filter((id) => availableIds.has(id))));
      setLoadState("success");
    } catch (error) {
      if (!mountedRef.current || generation !== loadGenerationRef.current) return;
      setLoadError(error instanceof Error ? error.message : "No se pudo cargar la programación.");
      setLoadState("error");
    }
  }, [date]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const toggleRoute = (routeId: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(routeId)) next.delete(routeId);
      else next.add(routeId);
      return next;
    });
  };

  const resolveMessage = async (
    supplierId: string,
    showReadyFeedback = true,
  ): Promise<string | null> => {
    if (actionLockRef.current) return null;
    setActionFeedback(null);
    const group = groups.find((item) => item.supplierId === supplierId);
    const selectedRoutes = group?.routes.filter((route) => selectedIds.has(route.supabaseId)) ?? [];
    if (selectedRoutes.length === 0) {
      setGenerationErrors(["Seleccione al menos una Ruta para este proveedor."]);
      setActionFeedback({ type: "error", message: "Seleccione al menos una Ruta para este proveedor." });
      return null;
    }
    actionLockRef.current = true;
    setGeneratingSupplierId(supplierId);
    setGenerationErrors([]);
    setNotice(null);
    try {
      const orderCache = new Map(orders.map((order) => [order.supabaseId, order]));
      const orderPromises = new Map<string, Promise<OperationalPurchaseOrder>>();
      const getPurchasingCompany = async (purchaseOrderId: string): Promise<string | null> => {
        const known = orderCache.get(purchaseOrderId);
        if (known) return known.purchasingCompanyName;
        let pending = orderPromises.get(purchaseOrderId);
        if (!pending) {
          pending = getOrderById(purchaseOrderId);
          orderPromises.set(purchaseOrderId, pending);
        }
        return (await pending).purchasingCompanyName;
      };
      const data = await Promise.all(
        selectedRoutes.map(async (route) => {
          const detail = await getRouteDetail(route.supabaseId);
          return toMessageData(
            detail,
            route.supplierOrdinal,
            await getPurchasingCompany(detail.purchaseOrderId),
          );
        }),
      );
      const validationErrors = data.flatMap((route) => {
        const validation = validateSupplierRouteMessageData(route);
        return validation.valid
          ? []
          : [`No se puede generar el mensaje de Ruta ${route.supplierOrdinal}. Falta: ${validation.missing.join(", ")}.`];
      });
      if (validationErrors.length > 0) {
        if (mountedRef.current) {
          setGenerationErrors(validationErrors);
          setActionFeedback({
            type: "error",
            message: validationErrors.length === 1
              ? validationErrors[0]
              : `No se pudo generar el mensaje. Hay ${validationErrors.length} rutas con datos incompletos. Revise el detalle.`,
          });
        }
        return null;
      }
      const text = formatSupplierRouteMessages(data);
      if (mountedRef.current) {
        setGenerated({ supplierId, text });
        if (showReadyFeedback) {
          setActionFeedback({ type: "success", message: "Mensaje listo para copiar." });
        }
      }
      return text;
    } catch (error) {
      if (mountedRef.current) {
        setGenerationErrors([
          error instanceof Error ? error.message : "No se pudo generar el mensaje.",
        ]);
        setActionFeedback({ type: "error", message: "No se pudo generar el mensaje." });
      }
      return null;
    } finally {
      actionLockRef.current = false;
      if (mountedRef.current) setGeneratingSupplierId(null);
    }
  };

  const copyMessage = async (supplierId: string) => {
    setActionFeedback(null);
    const text = await resolveMessage(supplierId, false);
    if (!text) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard no disponible");
      await navigator.clipboard.writeText(text);
      if (mountedRef.current) {
        setNotice("Mensaje copiado.");
        setActionFeedback({ type: "success", message: "Mensaje copiado." });
      }
    } catch {
      if (mountedRef.current) {
        const message = "No se pudo copiar automáticamente. Use la vista previa para copiarlo.";
        setNotice(message);
        setActionFeedback({ type: "error", message });
      }
    }
  };

  const openWhatsApp = () => {
    window.open("https://web.whatsapp.com/", "_blank", "noopener,noreferrer");
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end bg-slate-950/80 p-0 backdrop-blur-sm sm:items-center sm:justify-center sm:p-4">
      {actionFeedback && (
        <div
          role={actionFeedback.type === "success" ? "status" : "alert"}
          aria-live={actionFeedback.type === "success" ? "polite" : undefined}
          className={`fixed left-1/2 top-4 z-[60] flex w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 items-start gap-3 rounded-xl border p-4 shadow-2xl ${actionFeedback.type === "success" ? "border-emerald-500/40 bg-emerald-950 text-emerald-100" : "border-red-500/40 bg-red-950 text-red-100"}`}
        >
          {actionFeedback.type === "success" ? <Check className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /> : <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />}
          <p className="flex-1 text-sm font-semibold">{actionFeedback.message}</p>
          <button type="button" onClick={() => setActionFeedback(null)} aria-label="Cerrar mensaje" className="rounded-lg p-1 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"><X className="h-5 w-5" aria-hidden="true" /></button>
        </div>
      )}
      <section role="dialog" aria-modal="true" aria-labelledby="supplier-messages-title" className="flex max-h-[94dvh] w-full max-w-5xl flex-col rounded-t-2xl border border-slate-700 bg-slate-900 shadow-2xl sm:rounded-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-slate-800 p-4 sm:p-6">
          <div>
            <h2 id="supplier-messages-title" className="text-xl font-bold text-slate-100">Mensajes a proveedores</h2>
            <p className="mt-1 text-sm text-slate-400">Genere un resumen por proveedor; WhatsApp se abre para envío manual.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"><X className="h-5 w-5" /></button>
        </header>
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-950/50 p-3 sm:flex-row sm:items-end">
            <label className="flex flex-1 flex-col gap-1.5"><span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Fecha</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="min-h-11 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]" /></label>
            <button type="button" onClick={() => void reload()} disabled={loadState === "loading"} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-300 hover:border-[#971d75]/60 disabled:cursor-wait disabled:opacity-60"><RefreshCw className={`h-4 w-4 ${loadState === "loading" ? "animate-spin" : ""}`} />Actualizar</button>
          </div>
          {loadState === "loading" && <p role="status" className="py-12 text-center text-sm text-slate-300">Cargando programación...</p>}
          {loadState === "error" && <div role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{loadError}</div>}
          {loadState === "success" && routes.length === 0 && <div className="mt-4 rounded-xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">No hay rutas disponibles para esta fecha.</div>}
          {loadState === "success" && groups.length > 0 && <div className="mt-4 space-y-4">{groups.map((group) => {
            const selectedCount = group.routes.filter((route) => selectedIds.has(route.supabaseId)).length;
            const busy = generatingSupplierId === group.supplierId;
            return <article key={group.supplierId} className="rounded-xl border border-slate-800 bg-slate-950/50 p-4"><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><h3 className="font-bold text-slate-100">{group.supplierName}</h3><p className="text-xs text-slate-500">{selectedCount} de {group.routes.length} rutas seleccionadas</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => setSelectedIds((current) => new Set([...current, ...group.routes.map((route) => route.supabaseId)]))} className="text-xs font-bold text-[#e17cbd] hover:text-white">Seleccionar todas</button><button type="button" onClick={() => setSelectedIds((current) => new Set([...current].filter((id) => !group.routes.some((route) => route.supabaseId === id))))} className="text-xs font-bold text-slate-400 hover:text-white">Limpiar selección</button></div></div><div className="mt-3 space-y-2">{group.routes.map((route) => <label key={route.supabaseId} className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-800 p-3 text-sm hover:border-slate-600"><input type="checkbox" checked={selectedIds.has(route.supabaseId)} onChange={() => toggleRoute(route.supabaseId)} className="h-4 w-4 accent-[#971d75]" /><span className="font-semibold text-slate-200">Ruta {route.supplierOrdinal}</span><span className="text-slate-400">— {route.fleetUnitPlate ?? "Unidad pendiente"} — {route.farmName || "Granja pendiente"}</span></label>)}</div><div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap"><button type="button" disabled={busy} onClick={() => void resolveMessage(group.supplierId)} className="min-h-11 rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-200 hover:border-[#971d75]/60 disabled:opacity-60">{busy ? "Generando mensaje..." : "Vista previa"}</button><button type="button" disabled={busy} onClick={() => void copyMessage(group.supplierId)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#971d75] px-4 text-xs font-bold text-white hover:bg-[#801862] disabled:opacity-60"><Copy className="h-4 w-4" />Copiar mensaje</button><button type="button" onClick={openWhatsApp} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-200 hover:border-[#971d75]/60"><ExternalLink className="h-4 w-4" />Abrir WhatsApp</button></div></article>;
          })}</div>}
          {generationErrors.length > 0 && <div role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200"><div className="flex gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><div>{generationErrors.map((message) => <p key={message}>{message}</p>)}</div></div></div>}
          {notice && <div role="status" className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200"><Check className="h-4 w-4" />{notice}</div>}
          {generated && <div className="mt-4 rounded-xl border border-slate-700 bg-slate-950/70 p-3"><p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Vista previa</p><textarea readOnly aria-label="Vista previa del mensaje" value={generated.text} className="min-h-64 w-full resize-y rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs leading-5 text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]" /></div>}
        </div>
      </section>
    </div>,
    document.body,
  );
}
