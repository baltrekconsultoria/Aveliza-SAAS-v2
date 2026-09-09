import React from "react";
import { AuthUser } from "../../types";
import { isAdmin, isBuyer } from "../../config";
import { NavItem } from "../../config/navigation";
import { Plus, HelpCircle, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";

export interface AppSidebarProps {
  currentUser: AuthUser;
  currentTab: string;
  navItems: NavItem[];
  canAccessTab: (tabId: string) => boolean;
  onSelectTab: (tabId: string) => void;
  onOpenNewOrderModal?: () => void;
  onCloseMobileMenu?: () => void;
  // Desktop-only collapse (icons-only rail). Every style hook below that
  // reacts to this is "md:"-prefixed on top of the same base/mobile
  // classes used when expanded, so mobile rendering never changes
  // regardless of this value - there is no "icons only" mode on mobile.
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
  currentUser,
  currentTab,
  navItems,
  canAccessTab,
  onSelectTab,
  onOpenNewOrderModal,
  onCloseMobileMenu,
  isCollapsed = false,
  onToggleCollapse,
}) => {
  return (
    <aside id="app-navigation" className="h-full w-full border-r border-slate-800 bg-slate-900 flex flex-col py-4 md:py-6 overflow-y-auto shadow-sm">
      <div className="flex-1 space-y-6">
        <div className="flex justify-end px-4 md:hidden">
          <button
            type="button"
            aria-label="Cerrar menú"
            onClick={onCloseMobileMenu}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {/* Desktop-only collapse toggle. `hidden md:flex` mirrors (inverted)
            the mobile close button above - never reachable/visible on
            mobile, exactly per requirement. */}
        <div className={`hidden md:flex ${isCollapsed ? "md:justify-center md:px-2" : "md:justify-end md:px-4"}`}>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={isCollapsed ? "Expandir menú lateral" : "Contraer menú lateral"}
            aria-expanded={!isCollapsed}
            aria-controls="app-navigation"
            title={isCollapsed ? "Expandir menú lateral" : "Contraer menú lateral"}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-slate-800 hover:text-[#e772bb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb]"
          >
            {isCollapsed ? (
              <PanelLeftOpen className="h-5 w-5" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
        {currentUser &&
          (isAdmin(currentUser.role) || isBuyer(currentUser.role)) &&
          onOpenNewOrderModal && (
            <div className={`px-4 md:px-6 ${isCollapsed ? "md:hidden" : ""}`}>
              <button
                onClick={onOpenNewOrderModal}
                className="w-full min-h-11 bg-blue-600 hover:bg-blue-600/90 text-white py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 text-xs font-bold transition-all shadow-md active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
              >
                <Plus className="w-4 h-4" />
                Nueva Solicitud
              </button>
            </div>
          )}

        <nav className="space-y-1 px-2 md:px-0" aria-label="Navegación principal">
          {navItems
            .filter((item) => canAccessTab(item.id))
            .map((item) => {
              const Icon = item.icon;
              const active = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectTab(item.id)}
                  title={isCollapsed ? item.label : undefined}
                  aria-label={isCollapsed ? item.label : undefined}
                  className={`w-full min-h-11 flex items-center gap-3 px-4 py-3 text-xs font-semibold transition-all relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400 ${
                    isCollapsed ? "md:justify-center md:gap-0 md:px-0" : "md:px-6"
                  } ${
                    active
                      ? "text-blue-600 bg-blue-600/5 border-l-4 border-blue-600 font-bold"
                      : "text-slate-400 hover:text-blue-600 hover:bg-slate-850"
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? "text-blue-600" : "text-slate-500"}`} />
                  <span className={isCollapsed ? "md:hidden" : undefined}>{item.label}</span>
                </button>
              );
            })}
        </nav>
      </div>

      <div className={`mt-6 px-4 md:px-6 space-y-4 flex-shrink-0 ${isCollapsed ? "md:hidden" : ""}`}>
        <div className="bg-slate-850 border border-slate-800 p-4 rounded-xl text-center shadow-inner">
          <HelpCircle className="w-5 h-5 text-slate-500 mx-auto mb-2" />
          <p className="text-[11px] font-bold text-slate-200">Sistemas Online</p>
          <p className="text-[9px] text-slate-500 mt-1">Monitoreo activo de GPS & Cargas en vivo.</p>
        </div>
        <div className="flex items-center gap-2 text-[10px] text-slate-500 font-medium justify-center">
          <span>V2.4.1-STABLE</span>
          <span>•</span>
          <span>AVELIZA S.A.</span>
        </div>
      </div>
    </aside>
  );
};
