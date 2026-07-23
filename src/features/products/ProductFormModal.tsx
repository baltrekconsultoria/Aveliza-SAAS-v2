import React, { useEffect, useRef } from "react";
import { ProductMaster, AppUser } from "../../types";
import { isProductAdmin } from "./productPermissions";
import { X, AlertTriangle } from "lucide-react";

export interface ProductFormModalProps {
  isOpen: boolean;
  editingProduct: ProductMaster | null;
  productFormId: string;
  productFormName: string;
  productFormDescription: string;
  productFormPesoMin: string;
  productFormPesoMax: string;
  productFormActive: boolean;
  productFormError: string | null;
  currentUser: AppUser | null;
  isProductUsed: (id: string) => boolean;
  onNameChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onPesoMinChange: (value: string) => void;
  onPesoMaxChange: (value: string) => void;
  onActiveChange: (value: boolean) => void;
  onSave: () => void;
  onClose: () => void;
}

export const ProductFormModal: React.FC<ProductFormModalProps> = ({
  isOpen,
  editingProduct,
  productFormId,
  productFormName,
  productFormDescription,
  productFormPesoMin,
  productFormPesoMax,
  productFormActive,
  productFormError,
  currentUser,
  isProductUsed,
  onNameChange,
  onDescriptionChange,
  onPesoMinChange,
  onPesoMaxChange,
  onActiveChange,
  onSave,
  onClose,
}) => {
  const titleId = "product-form-title";
  const firstInputRef = useRef<HTMLInputElement>(null);

  // Move focus inside the dialog when it opens
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => firstInputRef.current?.focus(), 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isAdmin = isProductAdmin(currentUser?.role);
  const modalTitle = !isAdmin
    ? "Detalle del Producto"
    : editingProduct
    ? "Editar Producto"
    : "Agregar Producto";

  const inputBase =
    "w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2.5 px-3 text-sm focus:outline-none focus:border-blue-600/50 focus:ring-1 focus:ring-blue-600/20 placeholder-slate-600 font-medium transition-all min-h-[44px] disabled:opacity-65";

  return (
    /*
     * Mobile  (< lg): full-screen, bg-slate-900 solid, flex-col
     * Desktop (lg+):  semi-transparent overlay, centered card, max-w-lg
     */
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex flex-col bg-slate-900 lg:bg-slate-950/85 lg:backdrop-blur-sm lg:items-center lg:justify-center lg:p-4 animate-fadeIn"
    >
      {/* Tap-outside to close on desktop */}
      <div
        className="hidden lg:block absolute inset-0"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Dialog panel */}
      <div className="relative flex flex-col flex-1 min-h-0 w-full lg:flex-none lg:max-w-lg lg:rounded-2xl lg:border lg:border-slate-800 lg:bg-slate-900 lg:shadow-2xl lg:max-h-[90vh] overflow-hidden">

        {/* ── Header ─────────────────────────────────────────────────────── */}
        <div className="flex-shrink-0 px-6 py-4 border-b border-slate-800 bg-slate-900 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 id={titleId} className="text-base font-bold text-slate-200 truncate">
              {modalTitle}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {!isAdmin
                ? "Visualice los detalles del producto avícola."
                : "Configure los detalles del producto avícola."}
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex-shrink-0 p-2 min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-slate-800 rounded-xl text-slate-400 hover:text-slate-200 transition-all"
            aria-label="Cerrar formulario"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ── Scrollable body ────────────────────────────────────────────── */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5">

          {/* Validation error */}
          {isAdmin && productFormError && (
            <div
              role="alert"
              className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl flex gap-2 items-center text-xs text-red-400 font-semibold"
            >
              <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0" aria-hidden="true" />
              <span>{productFormError}</span>
            </div>
          )}

          {/* ID Producto — read-only */}
          <div className="space-y-1.5">
            <label
              htmlFor="field-id"
              className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block"
            >
              ID Producto {!editingProduct && "(Generado automáticamente)"}
            </label>
            <input
              id="field-id"
              ref={firstInputRef}
              type="text"
              disabled
              value={productFormId}
              className="w-full bg-slate-950/55 border border-slate-800 text-slate-500 rounded-xl py-2.5 px-3 text-sm focus:outline-none font-mono font-bold min-h-[44px]"
            />
          </div>

          {/* Nombre del Producto */}
          <div className="space-y-1.5">
            <label
              htmlFor="field-name"
              className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block"
            >
              Nombre del Producto / Ave{" "}
              {isAdmin && <span className="text-red-500 font-bold" aria-hidden="true">*</span>}
              {isAdmin && <span className="sr-only">(requerido)</span>}
            </label>
            <input
              id="field-name"
              type="text"
              disabled={!isAdmin}
              value={productFormName}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="Ej. Pollo Macho, Brasa..."
              className={inputBase}
              aria-required={isAdmin}
            />
          </div>

          {/* Descripción */}
          <div className="space-y-1.5">
            <label
              htmlFor="field-desc"
              className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block"
            >
              Descripción{" "}
              {isAdmin && <span className="text-red-500 font-bold" aria-hidden="true">*</span>}
              {isAdmin && <span className="sr-only">(requerido)</span>}
            </label>
            <textarea
              id="field-desc"
              disabled={!isAdmin}
              value={productFormDescription}
              onChange={(e) => onDescriptionChange(e.target.value)}
              placeholder="Escriba una descripción de la categoría comercial o destino del producto..."
              rows={3}
              className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2.5 px-3 text-sm focus:outline-none focus:border-blue-600/50 focus:ring-1 focus:ring-blue-600/20 placeholder-slate-600 resize-none font-medium transition-all disabled:opacity-65"
              aria-required={isAdmin}
            />
          </div>

          {/* Rango de Peso */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="field-peso-min"
                className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block"
              >
                Peso mínimo (kg){" "}
                {isAdmin && <span className="text-red-500 font-bold" aria-hidden="true">*</span>}
                {isAdmin && <span className="sr-only">(requerido)</span>}
              </label>
              <input
                id="field-peso-min"
                type="number"
                disabled={!isAdmin}
                min="0.01"
                step="0.01"
                value={productFormPesoMin}
                onChange={(e) => onPesoMinChange(e.target.value)}
                placeholder="Ej. 2.60"
                className={inputBase}
                aria-required={isAdmin}
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="field-peso-max"
                className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block"
              >
                Peso máximo (kg){" "}
                {isAdmin && <span className="text-red-500 font-bold" aria-hidden="true">*</span>}
                {isAdmin && <span className="sr-only">(requerido)</span>}
              </label>
              <input
                id="field-peso-max"
                type="number"
                disabled={!isAdmin}
                min="0.01"
                step="0.01"
                value={productFormPesoMax}
                onChange={(e) => onPesoMaxChange(e.target.value)}
                placeholder="Ej. 3.00"
                className={inputBase}
                aria-required={isAdmin}
              />
            </div>
          </div>

          {/* Estado Activo */}
          <div className="bg-slate-950/40 rounded-xl border border-slate-800/80">
            <label
              htmlFor="field-active"
              className="flex items-center justify-between gap-4 p-4 cursor-pointer min-h-[56px]"
            >
              <div className="min-w-0">
                <span className="text-xs font-bold text-slate-300 block">Producto Activo</span>
                <span className="text-[10px] text-slate-500 leading-relaxed block mt-0.5">
                  Los productos inactivos no aparecerán en nuevas solicitudes o pedidos.
                </span>
              </div>
              {/* Visible toggle switch */}
              <div
                className={`relative flex-shrink-0 w-11 h-6 rounded-full transition-colors duration-200 ${
                  productFormActive ? "bg-blue-600" : "bg-slate-700"
                } ${!isAdmin ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
                aria-hidden="true"
              >
                <div
                  className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform duration-200 ${
                    productFormActive ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </div>
              <input
                id="field-active"
                type="checkbox"
                disabled={!isAdmin}
                checked={productFormActive}
                onChange={(e) => onActiveChange(e.target.checked)}
                className="sr-only"
              />
            </label>

            {editingProduct && isProductUsed(editingProduct.id_producto) && (
              <div className="px-4 pb-4 pt-0 border-t border-slate-800/60 text-[10px] text-slate-500 font-medium leading-relaxed">
                * Este producto está en uso en pedidos o rutas históricas.
                {isAdmin &&
                  " Si decide desactivarlo, se mantendrá en dichos registros pero no estará seleccionable para futuros pedidos."}
              </div>
            )}
          </div>
        </div>

        {/* ── Footer — always visible ────────────────────────────────────── */}
        <div
          className="flex-shrink-0 px-6 py-4 border-t border-slate-800 bg-slate-950 flex justify-end gap-3"
          style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom, 0px))" }}
        >
          <button
            onClick={onClose}
            className="px-5 py-2.5 border border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-slate-200 rounded-xl text-xs font-bold uppercase tracking-wider transition-all min-h-[44px]"
          >
            {isAdmin ? "Cancelar" : "Cerrar"}
          </button>
          {isAdmin && (
            <button
              onClick={onSave}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-600/90 text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-all shadow-sm min-h-[44px]"
            >
              {editingProduct ? "Guardar Cambios" : "Guardar Producto"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
