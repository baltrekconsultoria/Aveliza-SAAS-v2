import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";

export interface MobileFilterDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  activeFilterCount?: number;
  onClearFilters?: () => void;
}

export const MobileFilterDrawer: React.FC<MobileFilterDrawerProps> = ({
  isOpen,
  onClose,
  title = "Filtros",
  children,
  activeFilterCount = 0,
  onClearFilters,
}) => {
  const firstFocusRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = "hidden";
    firstFocusRef.current?.focus();
    return () => { document.body.style.overflow = ""; };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-[45] bg-slate-950/60"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-label={title}
        aria-modal="true"
        className="fixed inset-x-0 bottom-0 z-[46] bg-slate-900 border-t border-slate-800 rounded-t-2xl shadow-2xl p-5 flex flex-col gap-4 max-h-[80vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-200 flex items-center gap-2">
            {title}
            {activeFilterCount > 0 && (
              <span
                className="px-1.5 py-0.5 bg-blue-600 text-white text-[10px] rounded-full font-extrabold"
                aria-label={`${activeFilterCount} filtros activos`}
              >
                {activeFilterCount}
              </span>
            )}
          </h2>
          <button
            ref={firstFocusRef}
            onClick={onClose}
            className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-slate-200 rounded-lg transition-colors"
            aria-label="Cerrar filtros"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter controls */}
        <div className="flex flex-col gap-4">{children}</div>

        {/* Footer actions */}
        <div className="flex gap-3 pt-2 border-t border-slate-800">
          {onClearFilters && activeFilterCount > 0 && (
            <button
              onClick={onClearFilters}
              className="flex-1 py-3 rounded-xl border border-slate-700 text-xs font-bold text-slate-400 hover:text-slate-200 hover:border-slate-600 transition-all min-h-[44px]"
            >
              Limpiar filtros
            </button>
          )}
          <button
            onClick={onClose}
            className="flex-1 py-3 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-600/90 transition-all min-h-[44px]"
          >
            Aplicar
          </button>
        </div>
      </div>
    </>
  );
};
