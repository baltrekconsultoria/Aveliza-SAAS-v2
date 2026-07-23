import React, { useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { cn } from "../../utils/cn";
import { MobileFilterDrawer } from "./MobileFilterDrawer";

export interface FilterBarProps {
  /**
   * Render prop called once for the desktop bar and once for the mobile drawer.
   * Because it's called twice in separate React trees, controlled inputs work
   * correctly — both instances share the same state via their props.
   */
  renderFilters: () => React.ReactNode;
  activeFilterCount?: number;
  onClearFilters?: () => void;
  /** Label shown on the mobile trigger button and used as the drawer title */
  drawerTitle?: string;
  className?: string;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  renderFilters,
  activeFilterCount = 0,
  onClearFilters,
  drawerTitle = "Filtros",
  className,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className={cn("bg-slate-900 border border-slate-800 rounded-2xl shadow-sm", className)}>
      {/* Desktop bar (lg+) */}
      <div className="hidden lg:flex items-center gap-4 px-5 py-3">
        {renderFilters()}
        {onClearFilters && activeFilterCount > 0 && (
          <button
            onClick={onClearFilters}
            className="ml-auto flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-all"
          >
            <X className="w-3.5 h-3.5" />
            Limpiar ({activeFilterCount})
          </button>
        )}
      </div>

      {/* Mobile trigger row */}
      <div className="flex items-center gap-3 px-4 py-3 lg:hidden">
        <button
          onClick={() => setDrawerOpen(true)}
          className="relative flex items-center gap-2 px-4 min-h-[44px] rounded-xl border border-slate-700 text-xs font-bold text-slate-400 hover:text-slate-200 hover:border-slate-600 transition-all"
          aria-label={
            activeFilterCount > 0
              ? `${drawerTitle} — ${activeFilterCount} activos`
              : `Abrir ${drawerTitle.toLowerCase()}`
          }
          aria-expanded={drawerOpen}
          aria-haspopup="dialog"
        >
          <SlidersHorizontal className="w-4 h-4" />
          {drawerTitle}
          {activeFilterCount > 0 && (
            <span
              className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-blue-600 text-white text-[9px] font-extrabold rounded-full flex items-center justify-center"
              aria-hidden="true"
            >
              {activeFilterCount}
            </span>
          )}
        </button>

        {onClearFilters && activeFilterCount > 0 && (
          <button
            onClick={onClearFilters}
            className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300 transition-colors min-h-[44px] px-2"
          >
            <X className="w-3.5 h-3.5" />
            Limpiar
          </button>
        )}
      </div>

      <MobileFilterDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={drawerTitle}
        activeFilterCount={activeFilterCount}
        onClearFilters={onClearFilters}
      >
        {renderFilters()}
      </MobileFilterDrawer>
    </div>
  );
};
