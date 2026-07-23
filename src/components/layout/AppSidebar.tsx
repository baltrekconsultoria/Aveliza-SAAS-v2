import React from "react";
import { AppUser } from "../../types";
import { NavItem } from "../../config/navigation";
import { Plus, HelpCircle } from "lucide-react";

export interface AppSidebarProps {
  currentUser: AppUser;
  currentTab: string;
  navItems: NavItem[];
  canAccessTab: (tabId: string) => boolean;
  onSelectTab: (tabId: string) => void;
  onOpenNewOrderModal?: () => void;
  /** Controlled by AppShell — whether the drawer is open on mobile */
  isOpen?: boolean;
  /** Called by AppShell to close the drawer */
  onClose?: () => void;
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
  currentUser,
  currentTab,
  navItems,
  canAccessTab,
  onSelectTab,
  onOpenNewOrderModal,
  isOpen = false,
  onClose,
}) => {
  const handleSelectTab = (tabId: string) => {
    onSelectTab(tabId);
    onClose?.();
  };

  return (
    <aside
      className={[
        // Mobile: fixed drawer sliding in from the left, starts below the header
        "fixed top-14 bottom-0 left-0 z-40 w-64",
        // Desktop: static flex item back in normal document flow
        "lg:relative lg:top-auto lg:bottom-auto lg:left-auto lg:translate-x-0 lg:flex-shrink-0",
        // Slide transform — hidden off-screen when closed, visible when open
        isOpen ? "translate-x-0" : "-translate-x-full",
        // Appearance
        "border-r border-slate-800 bg-slate-900 flex flex-col justify-between py-6 shadow-sm",
        "transition-transform duration-300 ease-in-out",
      ].join(" ")}
    >
      <div className="space-y-6">
        {currentUser &&
          (currentUser.role === "Administrador" || currentUser.role === "Usuario Comprador") &&
          onOpenNewOrderModal && (
            <div className="px-6">
              <button
                onClick={onOpenNewOrderModal}
                className="w-full bg-blue-600 hover:bg-blue-600/90 text-white py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 text-xs font-bold transition-all shadow-md active:scale-[0.98]"
              >
                <Plus className="w-4 h-4" />
                Nueva Solicitud
              </button>
            </div>
          )}

        <div className="space-y-1">
          {navItems
            .filter((item) => canAccessTab(item.id))
            .map((item) => {
              const Icon = item.icon;
              const active = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelectTab(item.id)}
                  className={`w-full flex items-center gap-3 px-6 py-3 text-xs font-semibold transition-all relative ${
                    active
                      ? "text-blue-600 bg-blue-600/5 border-l-4 border-blue-600 font-bold"
                      : "text-slate-400 hover:text-blue-600 hover:bg-slate-850"
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? "text-blue-600" : "text-slate-500"}`} />
                  {item.label}
                </button>
              );
            })}
        </div>
      </div>

      <div className="px-6 space-y-4">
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
