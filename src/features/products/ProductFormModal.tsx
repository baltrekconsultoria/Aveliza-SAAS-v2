import React from "react";
import { ProductMaster, AuthUser } from "../../types";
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
  isSaving: boolean;
  isSupabaseMode: boolean;
  currentUser: AuthUser | null;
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
  isSaving,
  isSupabaseMode,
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
  if (!isOpen) return null;

  const isAdmin = isProductAdmin(currentUser?.role);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3 sm:p-4 animate-fadeIn">
      <div className="bg-slate-900 border border-slate-800 w-full max-w-lg max-h-[calc(100vh-1.5rem)] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-scaleUp">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 bg-slate-900 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-200">
              {!isAdmin ? "Detalle del Producto" : editingProduct ? "Editar Producto" : "Agregar Producto"}
            </h3>
            <p className="text-xs text-slate-500">
              {!isAdmin ? "Visualice los detalles del producto avícola." : "Configure los detalles del producto avícola."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Cerrar"
            className="min-h-11 min-w-11 p-1 hover:bg-slate-850 rounded-full text-slate-400 hover:text-slate-200 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto">
          {isAdmin && productFormError && (
            <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl flex gap-2 items-center text-xs text-red-400 font-semibold animate-pulse">
              <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0" />
              <span>{productFormError}</span>
            </div>
          )}

          {/* ID Producto (Read-only) */}
          <div className="space-y-1">
            <label htmlFor="product-code" className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
              ID Producto {!editingProduct && "(Generado automáticamente)"}
            </label>
            <input
              type="text"
              id="product-code"
              disabled
              value={productFormId || (isSupabaseMode && !editingProduct ? "Se asignará automáticamente" : "")}
              className="w-full min-h-11 bg-slate-950/55 border border-slate-850 text-slate-500 rounded-xl py-2 px-3 text-xs focus:outline-none font-mono font-bold"
            />
          </div>

          {/* Nombre (Producto) */}
          <div className="space-y-1">
            <label htmlFor="product-name" className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
              Nombre del Producto / Ave {isAdmin && <span className="text-red-500 font-bold">*</span>}
            </label>
            <input
              type="text"
              id="product-name"
              disabled={!isAdmin || isSaving}
              value={productFormName}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="Ej. Pollo Macho, Brasa..."
              className="w-full min-h-11 bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75] focus:ring-2 focus:ring-[#971d75]/30 placeholder-slate-600 font-semibold disabled:opacity-65"
            />
          </div>

          {/* Descripción */}
          <div className="space-y-1">
            <label htmlFor="product-description" className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
              Descripción {isAdmin && <span className="text-red-500 font-bold">*</span>}
            </label>
            <textarea
              id="product-description"
              disabled={!isAdmin || isSaving}
              value={productFormDescription}
              onChange={(e) => onDescriptionChange(e.target.value)}
              placeholder="Escriba una descripción de la categoría comercial o destino del producto..."
              rows={3}
              className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75] focus:ring-2 focus:ring-[#971d75]/30 placeholder-slate-600 resize-none font-medium disabled:opacity-65"
            />
          </div>

          {/* Rango de Peso */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label htmlFor="product-min-weight" className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                Peso mínimo (kg) {isAdmin && <span className="text-red-500 font-bold">*</span>}
              </label>
              <input
                type="number"
                id="product-min-weight"
                disabled={!isAdmin || isSaving}
                min="0.01"
                step="0.01"
                value={productFormPesoMin}
                onChange={(e) => onPesoMinChange(e.target.value)}
                placeholder="Ej. 2.60"
                className="w-full min-h-11 bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75] focus:ring-2 focus:ring-[#971d75]/30 placeholder-slate-600 font-semibold disabled:opacity-65"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="product-max-weight" className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                Peso máximo (kg) {isAdmin && <span className="text-red-500 font-bold">*</span>}
              </label>
              <input
                type="number"
                id="product-max-weight"
                disabled={!isAdmin || isSaving}
                min="0.01"
                step="0.01"
                value={productFormPesoMax}
                onChange={(e) => onPesoMaxChange(e.target.value)}
                placeholder="Ej. 3.00"
                className="w-full min-h-11 bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75] focus:ring-2 focus:ring-[#971d75]/30 placeholder-slate-600 font-semibold disabled:opacity-65"
              />
            </div>
          </div>

          {/* Estado Activo */}
          <div className="bg-slate-950/40 p-4 rounded-xl border border-slate-800/80 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <label htmlFor="product-active" className="text-xs font-bold text-slate-300 block">Producto Activo</label>
                <p className="text-[10px] text-slate-500">
                  Los productos inactivos no aparecerán en las nuevas solicitudes o pedidos.
                </p>
              </div>
              <input
                type="checkbox"
                id="product-active"
                disabled={!isAdmin || isSaving}
                checked={productFormActive}
                onChange={(e) => onActiveChange(e.target.checked)}
                className="w-4.5 h-4.5 rounded text-[#971d75] focus:ring-[#971d75] bg-slate-950 border-slate-800 cursor-pointer disabled:opacity-50"
              />
            </div>
            {editingProduct && isProductUsed(editingProduct.id_producto) && (
              <div className="pt-2 border-t border-slate-850/80 text-[10px] text-slate-500 font-medium">
                * Nota: Este producto está en uso en pedidos o rutas históricas. {isAdmin && "Si decide desactivarlo, se mantendrá en dichos registros pero no estará seleccionable para futuros pedidos."}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="min-h-11 px-4 py-2 border border-slate-800 hover:bg-slate-850 text-slate-400 hover:text-slate-200 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {isAdmin ? "Cancelar" : "Cerrar"}
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={onSave}
              disabled={isSaving}
              className="min-h-11 px-6 py-2 bg-[#971d75] hover:bg-[#76005a] text-white rounded-xl text-xs font-bold uppercase transition-all shadow-sm cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSaving ? "Guardando…" : editingProduct ? "Guardar Cambios" : "Guardar Producto"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
