import { Fragment, useEffect, useRef, useState } from "react";
import { Truck, X } from "lucide-react";
import type { CarrierMaster } from "../../types/carriers";
import type { FarmMaster } from "../../types/farms";
import type {
  OperationalPurchaseOrder,
  UpdatePurchaseOrderLogisticsInput,
} from "../../types/purchaseOrdersCloud";
import {
  buildUpdatePurchaseOrderLogisticsInput,
  createPurchaseOrderLogisticsFormState,
  countUnicodeCharacters,
  getLogisticsOrderBlockingMessage,
  type PurchaseOrderLogisticsFormErrors,
} from "./purchaseOrderLogisticsForm";

interface PurchaseOrderLogisticsFormModalSharedProps {
  order: OperationalPurchaseOrder;
  farms: readonly FarmMaster[];
  carriers: readonly CarrierMaster[];
  farmCatalogAvailable?: boolean;
  carrierCatalogAvailable?: boolean;
  farmCatalogLoading?: boolean;
  carrierCatalogLoading?: boolean;
  farmCatalogError?: string | null;
  carrierCatalogError?: string | null;
  onRefreshFarms?: () => void;
  onRefreshCarriers?: () => void;
  onCancel: () => void;
  isSubmitting: boolean;
  interactionLocked?: boolean;
  submitError?: string | null;
  sessionRevision?: number;
  submitBlocked?: boolean;
  conflict?: {
    isReloading: boolean;
    reloadError: string | null;
    onDiscardAndReload: () => void;
  } | null;
}

type PurchaseOrderLogisticsFormModalProps =
  | (PurchaseOrderLogisticsFormModalSharedProps & {
      submissionDisabled: true;
      submissionDisabledReason: string;
      onSubmit?: never;
    })
  | (PurchaseOrderLogisticsFormModalSharedProps & {
      submissionDisabled?: false;
      submissionDisabledReason?: string;
      onSubmit: (input: UpdatePurchaseOrderLogisticsInput) => Promise<void>;
    });

const FOCUSABLE_SELECTOR = [
  "button:not([disabled])", "input:not([disabled])", "select:not([disabled])",
  "textarea:not([disabled])", '[tabindex]:not([tabindex="-1"])',
].join(", ");

function errorId(field: "farm" | "carrier" | "destination", error?: string): string | undefined {
  return error ? `purchase-order-logistics-${field}-error` : undefined;
}

export function PurchaseOrderLogisticsFormModal(
  props: PurchaseOrderLogisticsFormModalProps,
) {
  return (
    <Fragment key={`logistics:${props.order.supabaseId}:${props.sessionRevision ?? 0}`}>
      <PurchaseOrderLogisticsFormSession {...props} />
    </Fragment>
  );
}

function PurchaseOrderLogisticsFormSession(
  props: PurchaseOrderLogisticsFormModalProps,
) {
  const initialStateRef = useRef(createPurchaseOrderLogisticsFormState(props.order));
  const [draft, setDraft] = useState(initialStateRef.current.draft);
  const [errors, setErrors] = useState<PurchaseOrderLogisticsFormErrors>({});
  const [localSubmitError, setLocalSubmitError] = useState<string | null>(null);
  const [isAwaitingSubmit, setIsAwaitingSubmit] = useState(false);
  const mountedRef = useRef(false);
  const submitLockRef = useRef(false);
  const dialogRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const controlsDisabled =
    props.isSubmitting || props.interactionLocked === true || isAwaitingSubmit;
  const controlsDisabledRef = useRef(controlsDisabled);
  const onCancelRef = useRef(props.onCancel);
  controlsDisabledRef.current = controlsDisabled;
  onCancelRef.current = props.onCancel;
  const farmCatalogAvailable = props.farmCatalogAvailable ?? true;
  const carrierCatalogAvailable = props.carrierCatalogAvailable ?? true;
  const submissionDisabled = props.submissionDisabled === true;
  const submitBlocked = props.submitBlocked === true;
  const base = initialStateRef.current.base;
  const orderBlockingMessage = getLogisticsOrderBlockingMessage(base.operationalStatus);
  const activeFarms = props.farms.filter(
    (farm) => farm.activo && farm.supplierSupabaseId === base.supplierId,
  );
  const activeCarriers = props.carriers.filter((carrier) => carrier.activo);

  useEffect(() => {
    mountedRef.current = true;
    const activeElement = document.activeElement;
    previousFocusRef.current = activeElement instanceof HTMLElement ? activeElement : null;
    closeButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!controlsDisabledRef.current) onCancelRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const elements = Array.from(dialogRef.current?.querySelectorAll(FOCUSABLE_SELECTOR) ?? [])
        .filter((element): element is HTMLElement => element instanceof HTMLElement && element.getClientRects().length > 0);
      const first = elements[0] ?? dialogRef.current;
      const last = elements[elements.length - 1] ?? dialogRef.current;
      if (!first || !last) return;
      if (!dialogRef.current?.contains(document.activeElement)) {
        event.preventDefault(); first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      mountedRef.current = false;
      document.removeEventListener("keydown", handleKeyDown);
      if (previousFocusRef.current?.isConnected) previousFocusRef.current.focus();
    };
  }, []);

  const submit = async () => {
    if (
      submissionDisabled ||
      submitBlocked ||
      controlsDisabled ||
      submitLockRef.current
    ) return;
    setLocalSubmitError(null);
    const result = buildUpdatePurchaseOrderLogisticsInput(draft, base, props.farms, props.carriers);
    if (result.ok === false) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    submitLockRef.current = true;
    setIsAwaitingSubmit(true);
    try {
      await props.onSubmit(result.input);
    } catch {
      if (mountedRef.current) {
        setLocalSubmitError("No se pudo guardar la logística. Revise el estado e inténtelo nuevamente.");
      }
    } finally {
      submitLockRef.current = false;
      if (mountedRef.current) setIsAwaitingSubmit(false);
    }
  };

  const catalogNotice = !farmCatalogAvailable || !carrierCatalogAvailable
    ? "Algunas opciones de catálogo no están disponibles. Puede conservar relaciones actuales o quitarlas, pero no seleccionar nuevas hasta actualizar los catálogos."
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm sm:p-6" role="presentation">
      <section ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="purchase-order-logistics-title" className="flex max-h-[94vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-slate-800 px-4 py-4 sm:px-6">
          <div>
            <div className="flex items-center gap-2 text-[#d455a9]"><Truck className="h-5 w-5" aria-hidden="true" /><span className="text-xs font-bold uppercase tracking-wider">Logística Cloud</span></div>
            <h2 id="purchase-order-logistics-title" className="mt-2 text-lg font-bold text-slate-100">Editar logística de {props.order.code}</h2>
            <p className="mt-1 text-xs text-slate-400">Granja, transportista y destino del pedido operativo.</p>
          </div>
          <button ref={closeButtonRef} type="button" onClick={props.onCancel} disabled={controlsDisabled} aria-label="Cerrar formulario logístico" className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-50"><X className="h-5 w-5" aria-hidden="true" /></button>
        </header>
        <form className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6" noValidate onSubmit={(event) => { event.preventDefault(); void submit(); }}>
          <div className="space-y-5">
            {(orderBlockingMessage || props.submitError || localSubmitError || errors.form) && <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">{orderBlockingMessage ?? props.submitError ?? localSubmitError ?? errors.form}</p>}
            {props.conflict && <div role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-300"><p>Para evitar sobrescribir cambios confirmados, recargue la versión actual del pedido. Sus cambios continúan en este formulario hasta que decida descartarlos.</p>{props.conflict.reloadError && <p className="mt-2 text-rose-300">{props.conflict.reloadError}</p>}<button type="button" onClick={props.conflict.onDiscardAndReload} disabled={props.conflict.isReloading || controlsDisabled} className="mt-3 min-h-11 rounded-lg border border-amber-400/40 px-3 text-xs font-bold hover:bg-amber-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:cursor-wait disabled:opacity-60">{props.conflict.isReloading ? "Recargando…" : "Descartar mis cambios y recargar"}</button></div>}
            {submissionDisabled && <p id="purchase-order-logistics-submission-disabled" role="status" className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3 text-sm text-blue-300">{props.submissionDisabledReason}</p>}
            {catalogNotice && <p role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-300">{catalogNotice}</p>}
            {props.farmCatalogLoading && <p role="status" className="rounded-xl border border-slate-700 bg-slate-950/70 p-3 text-sm text-slate-300">Cargando Granjas. Las relaciones histÃ³ricas siguen disponibles.</p>}
            {props.farmCatalogError && <div role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-300"><p>{props.farmCatalogError}</p>{props.onRefreshFarms && <button type="button" onClick={props.onRefreshFarms} disabled={props.farmCatalogLoading} className="mt-3 min-h-11 rounded-lg border border-amber-400/40 px-3 text-xs font-bold hover:bg-amber-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:cursor-wait disabled:opacity-60">Actualizar Granjas</button>}</div>}
            {props.carrierCatalogLoading && <p role="status" className="rounded-xl border border-slate-700 bg-slate-950/70 p-3 text-sm text-slate-300">Cargando Transportistas. Las relaciones histÃ³ricas siguen disponibles.</p>}
            {props.carrierCatalogError && <div role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-300"><p>{props.carrierCatalogError}</p>{props.onRefreshCarriers && <button type="button" onClick={props.onRefreshCarriers} disabled={props.carrierCatalogLoading} className="mt-3 min-h-11 rounded-lg border border-amber-400/40 px-3 text-xs font-bold hover:bg-amber-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:cursor-wait disabled:opacity-60">Actualizar Transportistas</button>}</div>}
            <div>
              <label htmlFor="purchase-order-logistics-farm" className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-400">Granja</label>
              <select id="purchase-order-logistics-farm" value={draft.farmId ?? ""} disabled={controlsDisabled} aria-invalid={Boolean(errors.farmId)} aria-describedby={errorId("farm", errors.farmId)} onChange={(event) => { setDraft((current) => ({ ...current, farmId: event.target.value || null })); setErrors((current) => ({ ...current, farmId: undefined, form: undefined })); }} className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-60">
                <option value="">Sin asignar</option>
                {base.originalFarm && !activeFarms.some((farm) => farm.supabaseId === base.originalFarm?.id) && <option value={base.originalFarm.id}>{base.originalFarm.name ?? base.originalFarm.code ?? "Granja histórica"} — relación actual</option>}
                {farmCatalogAvailable && activeFarms.map((farm) => <option key={farm.supabaseId} value={farm.supabaseId}>{farm.id_granja} — {farm.nombre}</option>)}
              </select>
              {errors.farmId && <p id="purchase-order-logistics-farm-error" className="mt-1 text-xs text-rose-300">{errors.farmId}</p>}
            </div>
            <div>
              <label htmlFor="purchase-order-logistics-carrier" className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-400">Transportista</label>
              <select id="purchase-order-logistics-carrier" value={draft.carrierId ?? ""} disabled={controlsDisabled} aria-invalid={Boolean(errors.carrierId)} aria-describedby={errorId("carrier", errors.carrierId)} onChange={(event) => { setDraft((current) => ({ ...current, carrierId: event.target.value || null })); setErrors((current) => ({ ...current, carrierId: undefined, form: undefined })); }} className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-60">
                <option value="">Sin transportista definido</option>
                {base.originalCarrier && !activeCarriers.some((carrier) => carrier.supabaseId === base.originalCarrier?.id) && <option value={base.originalCarrier.id}>{base.originalCarrier.name ?? base.originalCarrier.code ?? "Transportista histórico"} — relación actual</option>}
                {carrierCatalogAvailable && activeCarriers.map((carrier) => <option key={carrier.supabaseId} value={carrier.supabaseId}>{carrier.id_transportista} — {carrier.nombre}</option>)}
              </select>
              {errors.carrierId && <p id="purchase-order-logistics-carrier-error" className="mt-1 text-xs text-rose-300">{errors.carrierId}</p>}
            </div>
            <div>
              <label htmlFor="purchase-order-logistics-destination" className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-400">Destino</label>
              <input id="purchase-order-logistics-destination" type="text" value={draft.destination} disabled={controlsDisabled} aria-invalid={Boolean(errors.destination)} aria-describedby={errorId("destination", errors.destination)} onChange={(event) => { setDraft((current) => ({ ...current, destination: event.target.value })); setErrors((current) => ({ ...current, destination: undefined, form: undefined })); }} className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-60" />
              <p className="mt-1 text-xs text-slate-500">{countUnicodeCharacters(draft.destination.trim())} de 240 caracteres; opcional.</p>
              {errors.destination && <p id="purchase-order-logistics-destination-error" className="mt-1 text-xs text-rose-300">{errors.destination}</p>}
            </div>
          </div>
          <footer className="mt-6 flex flex-col-reverse gap-3 border-t border-slate-800 pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={props.onCancel} disabled={controlsDisabled} className="min-h-11 rounded-xl border border-slate-700 px-5 text-sm font-semibold text-slate-300 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-50">Cancelar</button>
            <button type="submit" disabled={submissionDisabled || submitBlocked || controlsDisabled || Boolean(errors.form) || orderBlockingMessage !== null} aria-disabled={submissionDisabled || submitBlocked || controlsDisabled || Boolean(errors.form) || orderBlockingMessage !== null} aria-describedby={submissionDisabled ? "purchase-order-logistics-submission-disabled" : undefined} className="min-h-11 rounded-xl bg-[#971d75] px-6 text-sm font-bold text-white hover:bg-[#b1288d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-60">{props.isSubmitting || isAwaitingSubmit ? "Guardando…" : props.interactionLocked ? "Recargando…" : "Guardar logística"}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}
