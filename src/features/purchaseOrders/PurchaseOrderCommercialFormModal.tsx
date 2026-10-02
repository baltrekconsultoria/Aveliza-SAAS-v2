import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Plus, Trash2, X } from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import type { ProductMaster } from "../../types/products";
import type {
  CommercialPurchaseOrder,
  CreatePurchaseOrderCommercialInput,
  PurchaseOrderLatestSupplierProductPrice,
  UpdatePurchaseOrderCommercialInput,
} from "../../types/purchaseOrdersCloud";
import type { SupplierMaster } from "../../types/suppliers";
import type { PurchasingCompanyMaster } from "../../types/purchasingCompanies";
import {
  applyPurchaseOrderHistoricalProductSelection,
  applyPurchaseOrderProductSelection,
  buildCreatePurchaseOrderCommercialInput,
  buildUpdatePurchaseOrderCommercialInput,
  calculatePurchaseOrderLinePreview,
  calculatePurchaseOrderTotalPreview,
  createEmptyPurchaseOrderCommercialDraft,
  createEmptyPurchaseOrderCommercialLine,
  createPurchaseOrderCommercialEditState,
  formatLocalCivilDate,
  getPurchaseOrderHistoricalItem,
  isSelectablePurchaseOrderProduct,
  isSelectablePurchaseOrderSupplier,
  isSelectablePurchasingCompany,
  numberAsDraftText,
  resolvePurchaseOrderProductContext,
  revalidatePurchaseOrderProductSelectionErrors,
  type PurchaseOrderCommercialDraft,
  type PurchaseOrderCommercialDraftLine,
  type PurchaseOrderCommercialEditBase,
  type PurchaseOrderCommercialFormErrors,
  type PurchaseOrderCommercialLineErrors,
} from "./purchaseOrderCommercialForm";
import { formatPen } from "./purchaseOrderUiAdapters";
import { sortByProductPriority } from "../products/productPriorityOrder";

const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "[href]",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

interface PurchaseOrderCommercialFormCommonProps {
  suppliers: readonly SupplierMaster[];
  products: readonly ProductMaster[];
  purchasingCompanies: readonly PurchasingCompanyMaster[];
  onCancel: () => void;
  isSubmitting: boolean;
  submitError?: string | null;
  sessionRevision?: number;
  submitBlocked?: boolean;
  supplierCatalogAvailable?: boolean;
  productCatalogAvailable?: boolean;
  purchasingCompanyCatalogAvailable?: boolean;
  catalogAvailabilityNotice?: string | null;
  conflict?: {
    isReloading: boolean;
    reloadError: string | null;
    onDiscardAndReload: () => Promise<void>;
  } | null;
  /**
   * Reference-only lookup of the last price_per_kg negotiated with a
   * supplier for a product. Optional so the modal degrades gracefully
   * (no suggestion, no crash) if the caller doesn't wire it up. Never
   * treated as validation - the price field always stays editable.
   */
  onFetchLatestPrice?: (
    supplierId: string,
    productId: string,
  ) => Promise<PurchaseOrderLatestSupplierProductPrice | null>;
}

interface PurchaseOrderCommercialCreateFormProps
  extends PurchaseOrderCommercialFormCommonProps {
  mode: "create";
  editingOrder?: never;
  onSubmit: (input: CreatePurchaseOrderCommercialInput) => Promise<void>;
}

interface PurchaseOrderCommercialEditFormProps
  extends PurchaseOrderCommercialFormCommonProps {
  mode: "edit";
  editingOrder: CommercialPurchaseOrder;
  onSubmit: (input: UpdatePurchaseOrderCommercialInput) => Promise<void>;
  onAssignPurchasingCompany: (purchasingCompanyId: string) => Promise<void>;
}

export type PurchaseOrderCommercialFormModalProps =
  | PurchaseOrderCommercialCreateFormProps
  | PurchaseOrderCommercialEditFormProps;

type DraftLineField = Exclude<
  keyof PurchaseOrderCommercialDraftLine,
  "draftKey" | "itemId"
>;

function errorDescriptionId(
  draftKey: string,
  field: keyof PurchaseOrderCommercialLineErrors,
): string {
  return `purchase-order-${draftKey}-${field}-error`;
}

function fieldErrorId(
  error: string | undefined,
  id: string,
): string | undefined {
  return error ? id : undefined;
}

export function PurchaseOrderCommercialFormModal(
  props: PurchaseOrderCommercialFormModalProps,
) {
  const operationKey =
    props.mode === "create"
      ? `create:${props.sessionRevision ?? 0}`
      : `edit:${props.editingOrder.supabaseId}:${props.sessionRevision ?? 0}`;

  return (
    <Fragment key={operationKey}>
      <PurchaseOrderCommercialFormSession formProps={props} />
    </Fragment>
  );
}

function PurchaseOrderCommercialFormSession(
  { formProps: props }: { formProps: PurchaseOrderCommercialFormModalProps },
) {
  const lineSequenceRef = useRef(0);
  const dialogRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const addLineButtonRef = useRef<HTMLButtonElement>(null);
  const lineProductRefsRef = useRef(new Map<string, HTMLButtonElement>());
  const pendingLineRemovalFocusRef = useRef<
    { kind: "line"; draftKey: string } | { kind: "add" } | null
  >(null);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);
  const submissionLockRef = useRef(false);
  const mountedRef = useRef(false);
  const interactionDisabledRef = useRef(props.isSubmitting);
  const onCancelRef = useRef(props.onCancel);
  onCancelRef.current = props.onCancel;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const nextDraftKey = () => {
    lineSequenceRef.current += 1;
    return `draft-line-${lineSequenceRef.current}`;
  };

  const initialStateRef = useRef<{
    draft: PurchaseOrderCommercialDraft;
    editBase: PurchaseOrderCommercialEditBase | null;
  }>();
  if (initialStateRef.current === undefined) {
    if (props.mode === "edit") {
      const draftKeys = props.editingOrder.items.map(() => nextDraftKey());
      const editState = createPurchaseOrderCommercialEditState(
        props.editingOrder,
        draftKeys,
      );
      initialStateRef.current = {
        draft: editState.draft,
        editBase: editState.base,
      };
    } else {
      initialStateRef.current = {
        draft: createEmptyPurchaseOrderCommercialDraft(
          nextDraftKey(),
          formatLocalCivilDate(new Date()),
        ),
        editBase: null,
      };
    }
  }

  const [draft, setDraft] = useState<PurchaseOrderCommercialDraft>(
    initialStateRef.current.draft,
  );
  const [errors, setErrors] = useState<PurchaseOrderCommercialFormErrors>({
    lines: {},
  });
  const [localSubmitError, setLocalSubmitError] = useState<string | null>(null);
  const [isAwaitingSubmit, setIsAwaitingSubmit] = useState(false);
  const [historicalPurchasingCompanyId, setHistoricalPurchasingCompanyId] = useState("");
  const [historicalAssignmentNotice, setHistoricalAssignmentNotice] = useState<string | null>(null);
  const editBase = initialStateRef.current.editBase;

  // Last-price reference (Objetivo: sugerir último precio proveedor/producto).
  // Session-scoped cache so revisiting the same supplier+product combination
  // across lines/edits during this modal's lifetime never re-queries.
  const priceReferenceCacheRef = useRef(
    new Map<string, PurchaseOrderLatestSupplierProductPrice | null>(),
  );
  // Per-line monotonic token: a response only gets applied if it is still the
  // most recently issued request for that draftKey, so a fast product/product
  // switch can never let a stale response clobber a newer selection.
  const priceRequestTokenRef = useRef(new Map<string, number>());
  const [priceReferences, setPriceReferences] = useState<
    Record<string, PurchaseOrderLatestSupplierProductPrice | null>
  >({});
  const [priceLoadingLines, setPriceLoadingLines] = useState<
    Record<string, boolean>
  >({});
  const supplierCatalogAvailable = props.supplierCatalogAvailable ?? true;
  const productCatalogAvailable = props.productCatalogAvailable ?? true;
  const purchasingCompanyCatalogAvailable = props.purchasingCompanyCatalogAvailable ?? true;
  const controlsDisabled =
    props.isSubmitting || isAwaitingSubmit || props.conflict?.isReloading === true;
  interactionDisabledRef.current = controlsDisabled;

  const selectableSuppliers = useMemo(
    () => props.suppliers.filter(isSelectablePurchaseOrderSupplier),
    [props.suppliers],
  );
  const selectableProducts = useMemo(
    () => props.products.filter(isSelectablePurchaseOrderProduct),
    [props.products],
  );
  const prioritizedSelectableProducts = useMemo(
    () =>
      sortByProductPriority<ProductMaster>(
        selectableProducts,
        (product) => product.producto,
      ),
    [selectableProducts],
  );
  const selectablePurchasingCompanies = useMemo(
    () => props.purchasingCompanies.filter(isSelectablePurchasingCompany),
    [props.purchasingCompanies],
  );
  const purchasingCompanyOptions = useMemo(() => selectablePurchasingCompanies.map((company) => ({
    id: company.supabaseId,
    label: `${company.code} — ${company.name}`,
  })), [selectablePurchasingCompanies]);
  const supplierOptions = useMemo(() => {
    const activeOptions = selectableSuppliers.map((supplier) => ({
      id: supplier.supabaseId,
      label: `${supplier.id_proveedor} — ${supplier.nombre}`,
    }));
    if (
      !editBase ||
      activeOptions.some((option) => option.id === editBase.originalSupplierId)
    ) {
      return activeOptions;
    }
    return [
      ...activeOptions,
      {
        id: editBase.originalSupplierId,
        label: `${editBase.originalSupplierName} — relación actual inactiva`,
      },
    ];
  }, [editBase, selectableSuppliers]);
  const totalPreview = calculatePurchaseOrderTotalPreview(draft.items);
  const visibleItems = useMemo(
    () =>
      sortByProductPriority<PurchaseOrderCommercialDraftLine>(draft.items, (line) =>
        resolvePurchaseOrderProductContext(
          line,
          {
            suppliers: props.suppliers,
            products: props.products,
            purchasingCompanies: props.purchasingCompanies,
          },
          editBase,
        )?.productName ?? "",
      ),
    [draft.items, editBase, props.products, props.purchasingCompanies, props.suppliers],
  );

  useEffect(() => {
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
          !element.matches(":disabled") &&
          element.getClientRects().length > 0
        ) {
          elements.push(element);
        }
      });
      return elements;
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!interactionDisabledRef.current) onCancelRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const elements = focusableElements();
      const firstElement = elements[0];
      const lastElement = elements[elements.length - 1];
      if (!firstElement || !lastElement) {
        event.preventDefault();
        dialogRef.current?.focus();
        return;
      }
      if (
        elements.length === 1 ||
        !dialogRef.current?.contains(document.activeElement)
      ) {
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
  }, []);

  useLayoutEffect(() => {
    if (!controlsDisabled) return;
    const dialog = dialogRef.current;
    const activeElement = document.activeElement;
    if (
      dialog &&
      (!(activeElement instanceof HTMLElement) ||
        !dialog.contains(activeElement) ||
        activeElement.matches(":disabled"))
    ) {
      dialog.focus();
    }
  }, [controlsDisabled]);

  useLayoutEffect(() => {
    const pendingFocus = pendingLineRemovalFocusRef.current;
    if (!pendingFocus) return;
    pendingLineRemovalFocusRef.current = null;
    if (pendingFocus.kind === "line") {
      const lineProduct = lineProductRefsRef.current.get(pendingFocus.draftKey);
      if (lineProduct) {
        lineProduct.focus();
        return;
      }
    }
    addLineButtonRef.current?.focus();
  }, [draft.items]);

  const clearLineError = (
    draftKey: string,
    field: keyof PurchaseOrderCommercialLineErrors,
  ) => {
    setErrors((current) => {
      const currentLineErrors = current.lines[draftKey];
      if (!currentLineErrors?.[field]) return current;
      const nextLineErrors = { ...currentLineErrors };
      delete nextLineErrors[field];
      const nextLines = { ...current.lines };
      if (Object.keys(nextLineErrors).length === 0) {
        delete nextLines[draftKey];
      } else {
        nextLines[draftKey] = nextLineErrors;
      }
      return { ...current, lines: nextLines, form: undefined };
    });
  };

  const updateLineField = (
    draftKey: string,
    field: DraftLineField,
    value: string,
  ) => {
    setLocalSubmitError(null);
    setDraft((current) => ({
      ...current,
      items: current.items.map((line) =>
        line.draftKey === draftKey ? { ...line, [field]: value } : line,
      ),
    }));
    clearLineError(draftKey, field);
  };

  const clearLinePriceReferenceState = (draftKey: string) => {
    setPriceReferences((current) => {
      if (!(draftKey in current)) return current;
      const next = { ...current };
      delete next[draftKey];
      return next;
    });
    setPriceLoadingLines((current) => {
      if (!current[draftKey]) return current;
      const next = { ...current };
      delete next[draftKey];
      return next;
    });
  };

  const applyPriceReference = (
    draftKey: string,
    token: number,
    result: PurchaseOrderLatestSupplierProductPrice | null,
  ) => {
    // Stale response (a newer product/supplier selection already superseded
    // this request for this line) - discard silently.
    if (priceRequestTokenRef.current.get(draftKey) !== token) return;
    setPriceLoadingLines((current) => {
      if (!current[draftKey]) return current;
      const next = { ...current };
      delete next[draftKey];
      return next;
    });
    setPriceReferences((current) => ({ ...current, [draftKey]: result }));
    setDraft((current) => ({
      ...current,
      items: current.items.map((line) =>
        line.draftKey === draftKey
          ? {
              ...line,
              pricePerKg: result
                ? numberAsDraftText(result.lastPricePerKg)
                : "",
            }
          : line,
      ),
    }));
  };

  // Only called when both supplierId and productId are known for this line
  // (4B/4C/4D). A fresh token is issued on every call so an in-flight
  // response from a superseded selection can never win.
  const refreshLinePriceReference = (
    draftKey: string,
    supplierId: string,
    productId: string,
  ) => {
    const token = (priceRequestTokenRef.current.get(draftKey) ?? 0) + 1;
    priceRequestTokenRef.current.set(draftKey, token);

    const fetchLatestPrice = props.onFetchLatestPrice;
    if (!fetchLatestPrice || !supplierId || !productId) {
      clearLinePriceReferenceState(draftKey);
      return;
    }

    const cacheKey = `${supplierId}:${productId}`;
    if (priceReferenceCacheRef.current.has(cacheKey)) {
      applyPriceReference(
        draftKey,
        token,
        priceReferenceCacheRef.current.get(cacheKey) ?? null,
      );
      return;
    }

    setPriceLoadingLines((current) => ({ ...current, [draftKey]: true }));
    void fetchLatestPrice(supplierId, productId)
      .then((result) => {
        priceReferenceCacheRef.current.set(cacheKey, result);
        applyPriceReference(draftKey, token, result);
      })
      .catch(() => {
        // Reference lookup is informational only; a failed lookup must not
        // block the form or clobber whatever price is already in the field.
        if (priceRequestTokenRef.current.get(draftKey) === token) {
          setPriceLoadingLines((current) => {
            if (!current[draftKey]) return current;
            const next = { ...current };
            delete next[draftKey];
            return next;
          });
        }
      });
  };

  const selectProduct = (draftKey: string, productId: string) => {
    setLocalSubmitError(null);
    const product = selectableProducts.find(
      (candidate) => candidate.supabaseId === productId,
    );
    const selectedLine = draft.items.find(
      (line) => line.draftKey === draftKey,
    );
    const historicalItem = selectedLine
      ? getPurchaseOrderHistoricalItem(selectedLine, editBase)
      : null;
    const isHistoricalRestore = historicalItem?.productId === productId;
    const nextDraft: PurchaseOrderCommercialDraft = {
      ...draft,
      items: draft.items.map((line) => {
        if (line.draftKey !== draftKey) return line;
        if (isHistoricalRestore) {
          return applyPurchaseOrderHistoricalProductSelection(
            line,
            historicalItem,
          );
        }
        return applyPurchaseOrderProductSelection(line, product ?? null);
      }),
    };
    setDraft(nextDraft);
    setErrors((current) => {
      const nextLines = { ...current.lines };
      const nextTargetErrors = { ...nextLines[draftKey] };
      delete nextTargetErrors.requestedMinWeight;
      delete nextTargetErrors.requestedMaxWeight;
      if (Object.keys(nextTargetErrors).length === 0) {
        delete nextLines[draftKey];
      } else {
        nextLines[draftKey] = nextTargetErrors;
      }
      return revalidatePurchaseOrderProductSelectionErrors(
        nextDraft,
        { suppliers: props.suppliers, products: props.products, purchasingCompanies: props.purchasingCompanies },
        editBase,
        { ...current, lines: nextLines, form: undefined },
      );
    });
    // Historical restore already carries its own (possibly manually edited
    // at save time) price and must not be overwritten by a global "last
    // price" lookup; a genuinely new product selection refreshes it.
    if (!isHistoricalRestore) {
      refreshLinePriceReference(draftKey, nextDraft.supplierId, productId);
    }
  };

  const addLine = () => {
    setLocalSubmitError(null);
    setDraft((current) => ({
      ...current,
      // Prepended, not appended: the newest line becomes Línea 1, matching
      // the "el orden visible será el orden comercial enviado" rule shown
      // to the user, and keeping the new line next to the button on mobile
      // instead of requiring a scroll to the bottom of a long list.
      items: [
        createEmptyPurchaseOrderCommercialLine(nextDraftKey()),
        ...current.items,
      ],
    }));
    setErrors((current) => ({ ...current, items: undefined, form: undefined }));
  };

  const removeLine = (draftKey: string) => {
    setLocalSubmitError(null);
    const removedIndex = draft.items.findIndex(
      (line) => line.draftKey === draftKey,
    );
    const remainingItems = draft.items.filter(
      (line) => line.draftKey !== draftKey,
    );
    const focusTarget =
      remainingItems[removedIndex] ?? remainingItems[removedIndex - 1];
    pendingLineRemovalFocusRef.current = focusTarget
      ? { kind: "line", draftKey: focusTarget.draftKey }
      : { kind: "add" };
    const nextDraft = { ...draft, items: remainingItems };
    setDraft(nextDraft);
    setErrors((current) =>
      revalidatePurchaseOrderProductSelectionErrors(
        nextDraft,
      { suppliers: props.suppliers, products: props.products, purchasingCompanies: props.purchasingCompanies },
        editBase,
        current,
      ),
    );
    priceRequestTokenRef.current.delete(draftKey);
    clearLinePriceReferenceState(draftKey);
  };

  const submit = async () => {
    if (
      controlsDisabled ||
      props.submitBlocked ||
      submissionLockRef.current
    ) return;
    const catalogs = {
      suppliers: props.suppliers,
      products: props.products,
      purchasingCompanies: props.purchasingCompanies,
    };
    if (props.mode === "create") {
      setLocalSubmitError(null);
      const result = buildCreatePurchaseOrderCommercialInput(draft, catalogs);
      if (result.ok === false) {
        setErrors(result.errors);
        return;
      }
      setErrors({ lines: {} });
      submissionLockRef.current = true;
      setIsAwaitingSubmit(true);
      try {
        await props.onSubmit(result.input);
      } catch {
        if (mountedRef.current) {
          setLocalSubmitError(
            "No se pudo completar la operación. Revise el estado e inténtelo nuevamente.",
          );
        }
      } finally {
        submissionLockRef.current = false;
        if (mountedRef.current) setIsAwaitingSubmit(false);
      }
      return;
    }

    if (!editBase) {
      setErrors({
        form: "No se pudo recuperar la versión base del pedido.",
        lines: {},
      });
      return;
    }
    setLocalSubmitError(null);
    const result = buildUpdatePurchaseOrderCommercialInput(
      draft,
      editBase,
      catalogs,
    );
    if (result.ok === false) {
      setErrors(result.errors);
      return;
    }
    setErrors({ lines: {} });
    submissionLockRef.current = true;
    setIsAwaitingSubmit(true);
    try {
      await props.onSubmit(result.input);
    } catch {
      if (mountedRef.current) {
        setLocalSubmitError(
          "No se pudo completar la operación. Revise el estado e inténtelo nuevamente.",
        );
      }
    } finally {
      submissionLockRef.current = false;
      if (mountedRef.current) setIsAwaitingSubmit(false);
    }
  };

  const assignHistoricalPurchasingCompany = async () => {
    if (
      props.mode !== "edit" ||
      props.editingOrder.purchasingCompanyId !== null ||
      controlsDisabled ||
      !purchasingCompanyCatalogAvailable ||
      !historicalPurchasingCompanyId ||
      submissionLockRef.current
    ) return;
    setHistoricalAssignmentNotice(null);
    submissionLockRef.current = true;
    setIsAwaitingSubmit(true);
    try {
      await props.onAssignPurchasingCompany(historicalPurchasingCompanyId);
      if (mountedRef.current) {
        setHistoricalAssignmentNotice("Razón social asignada correctamente.");
      }
    } catch {
      // The repository error remains visible in the existing form alert.
    } finally {
      submissionLockRef.current = false;
      if (mountedRef.current) setIsAwaitingSubmit(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/85 p-3 backdrop-blur-sm sm:p-6"
      role="presentation"
    >
      <div className="flex min-h-full items-start justify-center sm:items-center">
      <section
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="purchase-order-commercial-form-title"
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-800 px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <h2
              id="purchase-order-commercial-form-title"
              className="text-lg font-bold text-slate-100"
            >
              {props.mode === "edit"
                ? `Editar pedido ${props.editingOrder.code}`
                : "Nuevo pedido de compra"}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Datos comerciales · El sistema validará y confirmará el importe
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={props.onCancel}
            disabled={controlsDisabled}
            aria-label="Cerrar formulario de pedido"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          noValidate
        >
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-6">
            {(props.submitError || localSubmitError || errors.form) && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300"
              >
                {props.submitError ?? localSubmitError ?? errors.form}
              </div>
            )}
            {historicalAssignmentNotice && (
              <div role="status" aria-live="polite" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">
                {historicalAssignmentNotice}
              </div>
            )}

            {props.conflict && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300">
                <p>
                  Para continuar, descarte este borrador y cargue la versión
                  confirmada más reciente.
                </p>
                {props.conflict.reloadError && (
                  <p className="mt-2 text-rose-300" role="alert">
                    {props.conflict.reloadError}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    void props.conflict
                      ?.onDiscardAndReload()
                      .catch(() => undefined);
                  }}
                  disabled={props.conflict.isReloading}
                  className="mt-3 min-h-11 rounded-xl border border-amber-400/40 px-4 text-xs font-bold text-amber-300 transition-colors hover:bg-amber-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:cursor-wait disabled:opacity-60"
                >
                  {props.conflict.isReloading
                    ? "Recargando…"
                    : "Descartar mis cambios y recargar"}
                </button>
              </div>
            )}

            {props.catalogAvailabilityNotice && (
              <p
                role="status"
                className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-300"
              >
                {props.catalogAvailabilityNotice}
              </p>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {props.mode === "create" && (
                <div>
                  <label
                    htmlFor="purchase-order-purchasing-company"
                    className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-400"
                  >
                    Razón social compradora *
                  </label>
                  <SearchableSelect
                    id="purchase-order-purchasing-company"
                    value={draft.purchasingCompanyId}
                    onChange={(value) => {
                      setLocalSubmitError(null);
                      setDraft((current) => ({ ...current, purchasingCompanyId: value }));
                      setErrors((current) => ({ ...current, purchasingCompanyId: undefined, form: undefined }));
                    }}
                    disabled={controlsDisabled || !purchasingCompanyCatalogAvailable || purchasingCompanyOptions.length === 0}
                    aria-describedby={fieldErrorId(errors.purchasingCompanyId, "purchase-order-purchasing-company-error")}
                    placeholder="Seleccione una razón social"
                    options={purchasingCompanyOptions.map((company) => ({ value: company.id, label: company.label }))}
                    className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-60"
                  />
                  {selectablePurchasingCompanies.length === 0 && (
                    <p className="mt-1 text-xs text-amber-300">No hay razones sociales activas disponibles.</p>
                  )}
                  {errors.purchasingCompanyId && (
                    <p id="purchase-order-purchasing-company-error" className="mt-1 text-xs text-rose-300">
                      {errors.purchasingCompanyId}
                    </p>
                  )}
                </div>
              )}
              {props.mode === "edit" && props.editingOrder.purchasingCompanyId !== null && (
                <div>
                  <p className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-400">Razón social</p>
                  <p className="text-sm font-semibold text-slate-200">
                    {props.editingOrder.purchasingCompanyName ?? "Pendiente de asignación histórica"}
                  </p>
                  {props.editingOrder.purchasingCompanyCode && (
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500">{props.editingOrder.purchasingCompanyCode}</p>
                  )}
                </div>
              )}
              {props.mode === "edit" && props.editingOrder.purchasingCompanyId === null && (
                <div>
                  <label htmlFor="purchase-order-historical-purchasing-company" className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-400">
                    Razón social compradora
                  </label>
                  <SearchableSelect
                    id="purchase-order-historical-purchasing-company"
                    value={historicalPurchasingCompanyId}
                    onChange={(value) => {
                      setHistoricalPurchasingCompanyId(value);
                      setHistoricalAssignmentNotice(null);
                    }}
                    disabled={controlsDisabled || !purchasingCompanyCatalogAvailable || purchasingCompanyOptions.length === 0}
                    placeholder="Seleccione una razón social activa"
                    options={purchasingCompanyOptions.map((company) => ({ value: company.id, label: company.label }))}
                    className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-60"
                  />
                  <p className="mt-1 text-xs text-amber-300">Asignación histórica. Una vez asignada no podrá modificarse desde esta opción.</p>
                  {!purchasingCompanyCatalogAvailable && (
                    <p className="mt-1 text-xs text-amber-300">El catálogo de razones sociales no está disponible; no se puede realizar la asignación.</p>
                  )}
                  {purchasingCompanyCatalogAvailable && purchasingCompanyOptions.length === 0 && (
                    <p className="mt-1 text-xs text-amber-300">No hay razones sociales activas disponibles.</p>
                  )}
                  <button
                    type="button"
                    onClick={() => void assignHistoricalPurchasingCompany()}
                    disabled={controlsDisabled || !purchasingCompanyCatalogAvailable || purchasingCompanyOptions.length === 0 || !historicalPurchasingCompanyId}
                    className="mt-3 min-h-11 rounded-xl border border-[#971d75] px-4 text-xs font-bold text-[#f2a9d8] hover:bg-[#971d75]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {controlsDisabled ? "Asignando…" : "Asignar razón social"}
                  </button>
                </div>
              )}
              <div>
                <label
                  htmlFor="purchase-order-supplier"
                  className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-400"
                >
                  Proveedor
                </label>
                <SearchableSelect
                  id="purchase-order-supplier"
                  value={draft.supplierId}
                  onChange={(value) => {
                    setLocalSubmitError(null);
                    const previousSupplierId = draft.supplierId;
                    setDraft((current) => ({
                      ...current,
                      supplierId: value,
                    }));
                    setErrors((current) => ({
                      ...current,
                      supplierId: undefined,
                      form: undefined,
                    }));
                    // 4D: the supplier changed, so every line's price
                    // reference is tied to the wrong supplier now - recompute
                    // each line that already has a product selected against
                    // the new supplier.
                    if (value !== previousSupplierId) {
                      for (const line of draft.items) {
                        if (line.productId) {
                          refreshLinePriceReference(
                            line.draftKey,
                            value,
                            line.productId,
                          );
                        }
                      }
                    }
                  }}
                  disabled={
                    controlsDisabled ||
                    !supplierCatalogAvailable ||
                    supplierOptions.length === 0
                  }
                  aria-describedby={fieldErrorId(
                    errors.supplierId,
                    "purchase-order-supplier-error",
                  )}
                  placeholder="Seleccione un proveedor"
                  options={supplierOptions.map((supplier) => ({
                    value: supplier.id,
                    label: supplier.label,
                  }))}
                  className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-60"
                />
                {selectableSuppliers.length === 0 && (
                  <p className="mt-1 text-xs text-amber-300">
                    No hay proveedores activos disponibles.
                  </p>
                )}
                {errors.supplierId && (
                  <p
                    id="purchase-order-supplier-error"
                    className="mt-1 text-xs text-rose-300"
                  >
                    {errors.supplierId}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="purchase-order-dispatch-date"
                  className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-400"
                >
                  Fecha de despacho
                </label>
                <input
                  id="purchase-order-dispatch-date"
                  type="date"
                  value={draft.dispatchDate}
                  onChange={(event) => {
                    setLocalSubmitError(null);
                    setDraft((current) => ({
                      ...current,
                      dispatchDate: event.target.value,
                    }));
                    setErrors((current) => ({
                      ...current,
                      dispatchDate: undefined,
                      form: undefined,
                    }));
                  }}
                  disabled={controlsDisabled}
                  aria-invalid={Boolean(errors.dispatchDate)}
                  aria-describedby={fieldErrorId(
                    errors.dispatchDate,
                    "purchase-order-dispatch-date-error",
                  )}
                  className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-60"
                />
                {errors.dispatchDate && (
                  <p
                    id="purchase-order-dispatch-date-error"
                    className="mt-1 text-xs text-rose-300"
                  >
                    {errors.dispatchDate}
                  </p>
                )}
              </div>
            </div>

            <section aria-labelledby="purchase-order-items-title">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3
                    id="purchase-order-items-title"
                    className="text-sm font-bold text-slate-200"
                  >
                    Productos del pedido
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    El orden visible será el orden comercial enviado.
                  </p>
                </div>
                <button
                  ref={addLineButtonRef}
                  type="button"
                  onClick={addLine}
                  disabled={controlsDisabled}
                  className="flex min-h-11 items-center gap-2 rounded-xl border border-[#971d75] px-4 text-xs font-bold text-[#e772bb] transition-colors hover:bg-[#971d75]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Añadir línea
                </button>
              </div>

              {errors.items && (
                <p className="mt-2 text-xs text-rose-300" role="alert">
                  {errors.items}
                </p>
              )}
              {selectableProducts.length === 0 && (
                <p className="mt-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300">
                  No hay productos activos disponibles.
                </p>
              )}

              <div className="mt-4 space-y-4">
                {visibleItems.map((line, index) => {
                  const lineErrors = errors.lines[line.draftKey] ?? {};
                  const historicalItem = getPurchaseOrderHistoricalItem(
                    line,
                    editBase,
                  );
                  const productContext = resolvePurchaseOrderProductContext(
                    line,
        { suppliers: props.suppliers, products: props.products, purchasingCompanies: props.purchasingCompanies },
                    editBase,
                  );
                  const linePreview = calculatePurchaseOrderLinePreview(line);
                  const selectedElsewhere = new Set(
                    draft.items
                      .filter((candidate) => candidate.draftKey !== line.draftKey)
                      .map((candidate) => candidate.productId)
                      .filter(Boolean),
                  );
                  const prefix = `purchase-order-${line.draftKey}`;
                  const isPriceLoading = Boolean(
                    priceLoadingLines[line.draftKey],
                  );
                  const hasPriceReferenceInfo =
                    line.draftKey in priceReferences;
                  const priceReference = priceReferences[line.draftKey];

                  return (
                    <fieldset
                      key={line.draftKey}
                      disabled={controlsDisabled}
                      className="min-w-0 rounded-2xl border border-slate-800 bg-slate-950/40 p-4"
                    >
                      <legend className="px-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                        Línea {index + 1}
                      </legend>
                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                        <div className="lg:col-span-5">
                          <label
                            htmlFor={`${prefix}-productId`}
                            className="mb-1 block text-xs font-semibold text-slate-300"
                          >
                            Producto
                          </label>
                          <SearchableSelect
                            ref={(element) => {
                              if (element) {
                                lineProductRefsRef.current.set(
                                  line.draftKey,
                                  element,
                                );
                              } else {
                                lineProductRefsRef.current.delete(line.draftKey);
                              }
                            }}
                            id={`${prefix}-productId`}
                            value={line.productId}
                            onChange={(value) =>
                              selectProduct(line.draftKey, value)
                            }
                            aria-describedby={fieldErrorId(
                              lineErrors.productId,
                              errorDescriptionId(line.draftKey, "productId"),
                            )}
                            disabled={
                              controlsDisabled || !productCatalogAvailable
                            }
                            placeholder="Seleccione un producto"
                            options={[
                              ...prioritizedSelectableProducts.map((product) => ({
                                value: product.supabaseId,
                                label: `${product.id_producto} — ${product.producto}`,
                                searchText: product.id_producto,
                                disabled: selectedElsewhere.has(product.supabaseId),
                              })),
                              ...(historicalItem &&
                              !selectableProducts.some(
                                (product) =>
                                  product.supabaseId === historicalItem.productId,
                              )
                                ? [
                                    {
                                      value: historicalItem.productId,
                                      label: `${historicalItem.productName} — relación actual inactiva`,
                                      disabled: selectedElsewhere.has(
                                        historicalItem.productId,
                                      ),
                                    },
                                  ]
                                : []),
                            ]}
                            className="min-h-11 w-full min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-60"
                          />
                          {lineErrors.productId && (
                            <p
                              id={errorDescriptionId(line.draftKey, "productId")}
                              className="mt-1 text-xs text-rose-300"
                            >
                              {lineErrors.productId}
                            </p>
                          )}
                          {productContext && (
                            <p className="mt-1 text-xs text-slate-500">
                              {productContext.source === "historical"
                                ? "Rango configurado del pedido"
                                : "Rango actual del producto"}
                              : {productContext.minWeight}–
                              {productContext.maxWeight} kg
                            </p>
                          )}
                        </div>

                        <DraftNumberField
                          prefix={prefix}
                          field="crates"
                          label="Jabas"
                          value={line.crates}
                          inputMode="numeric"
                          error={lineErrors.crates}
                          draftKey={line.draftKey}
                          onChange={updateLineField}
                        />
                        <DraftNumberField
                          prefix={prefix}
                          field="birdsPerCrate"
                          label="Aves/jaba"
                          value={line.birdsPerCrate}
                          inputMode="numeric"
                          error={lineErrors.birdsPerCrate}
                          draftKey={line.draftKey}
                          onChange={updateLineField}
                        />
                        <DraftNumberField
                          prefix={prefix}
                          field="requestedMinWeight"
                          label="Peso mín. kg"
                          value={line.requestedMinWeight}
                          inputMode="decimal"
                          error={lineErrors.requestedMinWeight}
                          draftKey={line.draftKey}
                          onChange={updateLineField}
                        />
                        <DraftNumberField
                          prefix={prefix}
                          field="requestedMaxWeight"
                          label="Peso máx. kg"
                          value={line.requestedMaxWeight}
                          inputMode="decimal"
                          error={lineErrors.requestedMaxWeight}
                          draftKey={line.draftKey}
                          onChange={updateLineField}
                        />
                        <DraftNumberField
                          prefix={prefix}
                          field="pricePerKg"
                          label="Precio/kg"
                          value={line.pricePerKg}
                          inputMode="decimal"
                          error={lineErrors.pricePerKg}
                          draftKey={line.draftKey}
                          onChange={updateLineField}
                          helper={
                            isPriceLoading ? (
                              <p className="mt-1 text-[11px] text-slate-500">
                                Buscando referencia…
                              </p>
                            ) : hasPriceReferenceInfo ? (
                              priceReference ? (
                                <p className="mt-1 text-[11px] text-slate-500">
                                  Último precio con este proveedor:{" "}
                                  {formatPen(priceReference.lastPricePerKg)}
                                </p>
                              ) : (
                                <p className="mt-1 text-[11px] text-slate-500">
                                  Sin precio anterior registrado.
                                </p>
                              )
                            ) : null
                          }
                        />
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
                        <p className="text-xs text-slate-400">
                          Estimado de línea: {linePreview === null ? "—" : formatPen(linePreview)}
                        </p>
                        <button
                          type="button"
                          onClick={() => removeLine(line.draftKey)}
                          className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-xs font-semibold text-rose-300 hover:bg-rose-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                          aria-label={`Retirar línea ${index + 1}`}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          Retirar
                        </button>
                      </div>
                    </fieldset>
                  );
                })}
              </div>
            </section>

            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-right">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-950">
                Total estimado
              </p>
              <p className="mt-1 text-xl font-bold text-emerald-950">
                {formatPen(totalPreview)}
              </p>
              <p className="mt-1 text-xs text-emerald-950">
                Estimado; el sistema confirmará el importe.
              </p>
            </div>
          </div>

          <footer className="flex shrink-0 flex-col-reverse gap-3 border-t border-slate-800 bg-slate-950 px-4 py-4 sm:flex-row sm:justify-end sm:px-6">
            <button
              type="button"
              onClick={props.onCancel}
              disabled={controlsDisabled}
              className="min-h-11 rounded-xl border border-slate-700 px-5 text-sm font-semibold text-slate-300 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={controlsDisabled || props.submitBlocked}
              className="min-h-11 rounded-xl bg-[#971d75] px-6 text-sm font-bold text-white shadow-lg shadow-[#971d75]/20 transition-colors hover:bg-[#b1288d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {controlsDisabled
                ? "Guardando…"
                : props.mode === "edit"
                  ? "Guardar cambios"
                  : "Crear pedido"}
            </button>
          </footer>
        </form>
      </section>
      </div>
    </div>,
    document.body,
  );
}

interface DraftNumberFieldProps {
  prefix: string;
  field: Exclude<DraftLineField, "productId">;
  label: string;
  value: string;
  inputMode: "numeric" | "decimal";
  error?: string;
  draftKey: string;
  onChange: (draftKey: string, field: DraftLineField, value: string) => void;
  /** Discrete, non-blocking reference info rendered below the input (e.g. last price). Never a validation message. */
  helper?: ReactNode;
}

function DraftNumberField({
  prefix,
  field,
  label,
  value,
  inputMode,
  error,
  draftKey,
  onChange,
  helper,
}: DraftNumberFieldProps) {
  const inputId = `${prefix}-${field}`;
  const descriptionId = errorDescriptionId(draftKey, field);
  return (
    <div className="lg:col-span-1">
      <label
        htmlFor={inputId}
        className="mb-1 block text-xs font-semibold text-slate-300 lg:flex lg:min-h-10 lg:items-end"
      >
        {label}
      </label>
      <input
        id={inputId}
        type="text"
        inputMode={inputMode}
        value={value}
        onChange={(event) => onChange(draftKey, field, event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={fieldErrorId(error, descriptionId)}
        className="min-h-11 w-full min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-3 text-right font-mono text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
      />
      {helper}
      {error && (
        <p id={descriptionId} className="mt-1 text-xs text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}
