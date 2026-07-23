import React, { useRef, useEffect } from "react";
import { AppUser } from "../../types";
import { NavItem } from "../../config/navigation";
import { Plus, HelpCircle, LogOut } from "lucide-react";

export interface AppSidebarProps {
  currentUser: AppUser;
  currentTab: string;
  navItems: NavItem[];
  canAccessTab: (tabId: string) => boolean;
  onSelectTab: (tabId: string) => void;
  onOpenNewOrderModal?: () => void;
  /** Triggered from inside the drawer on mobile so the session can be closed without opening the header dropdown */
  onLogout?: () => void;
  /** Controlled by AppShell */
  isOpen?: boolean;
  onClose?: () => void;
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
  currentUser,
  currentTab,
  navItems,
  canAccessTab,
  onSelectTab,
  onOpenNewOrderModal,
  onLogout,
  isOpen = false,
  onClose,
}) => {
  const sidebarRef = useRef<HTMLElement>(null);

  // Move focus to the first interactive element when the drawer opens
  useEffect(() => {
    if (!isOpen) return;
    // Small delay lets the translate transition start so focus event doesn't fire
    // before the element is visually on-screen
    const timer = setTimeout(() => {
      const el = sidebarRef.current?.querySelector<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      el?.focus();
    }, 50);
    return () => clearTimeout(timer);
  }, [isOpen]);

  // Focus trap — keep Tab/Shift+Tab cycling within the drawer on mobile
  useEffect(() => {
    if (!isOpen) return;
    const sidebar = sidebarRef.current;
    if (!sidebar) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      // Re-query on every press so conditional elements (logout, nueva solicitud) are included
      const focusable = Array.from(
        sidebar.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
      if (focusable.length < 2) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    sidebar.addEventListener("keydown", onKeyDown);
    return () => sidebar.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  const handleSelectTab = (tabId: string) => {
    onSelectTab(tabId);
    onClose?.();
  };

  return (
    <aside
      ref={sidebarRef}
      role={isOpen ? "dialog" : undefined}
      aria-label="Menú de navegación"
      aria-modal={isOpen ? "true" : undefined}
      className={[
        // Mobile: fixed drawer below the header (top-14 = 56 px = header height)
        "fixed top-14 bottom-0 left-0 z-40 w-64",
        // Desktop: regular flex item back in document flow
        "lg:relative lg:top-auto lg:bottom-auto lg:left-auto lg:translate-x-0 lg:flex-shrink-0",
        // Slide in/out
        isOpen ? "translate-x-0" : "-translate-x-full",
        // Appearance
        "border-r border-slate-800 bg-slate-900 flex flex-col",
        "transition-transform duration-300 ease-in-out",
        "shadow-xl lg:shadow-sm",
      ].join(" ")}
    >
      {/* ── Scrollable top section ─────────────────────────────────────── */}
      <div className="flex-1 min-h-0 overflow-y-auto">

        {/* User block — only on mobile; desktop uses the header dropdown */}
        <div className="px-4 pt-4 pb-3 border-b border-slate-800 lg:hidden">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-full bg-slate-800 border border-slate-700 flex-shrink-0 overflow-hidden flex items-center justify-center text-xs font-bold text-slate-300">
              {currentUser.avatar ? (
                <img
                  src={currentUser.avatar}
                  alt={currentUser.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                currentUser.name.substring(0, 2).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-200 truncate">{currentUser.name}</p>
              <p className="text-[10px] text-slate-500 truncate">{currentUser.email}</p>
              <div className="mt-1">
                {currentUser.role === "Administrador" && (
                  <span className="px-2 py-0.5 rounded-full text-[8px] font-extrabold uppercase bg-pink-950/80 text-pink-300 border border-pink-700/50">
                    Administrador
                  </span>
                )}
                {currentUser.role === "Usuario Comprador" && (
                  <span className="px-2 py-0.5 rounded-full text-[8px] font-extrabold uppercase bg-emerald-950 text-emerald-400 border border-emerald-800/60">
                    Comprador
                  </span>
                )}
                {currentUser.role === "Programador T1" && (
                  <span className="px-2 py-0.5 rounded-full text-[8px] font-extrabold uppercase bg-fuchsia-950/45 text-fuchsia-300 border border-fuchsia-800/30">
                    Programador T1
                  </span>
                )}
                {currentUser.role === "Chofer" && (
                  <span className="px-2 py-0.5 rounded-full text-[8px] font-extrabold uppercase bg-orange-950/40 text-orange-300 border border-orange-900/30">
                    Chofer
                  </span>
                )}
              </div>
            </div>
          </div>

          {onLogout && (
            <button
              onClick={() => {
                onLogout();
                onClose?.();
              }}
              className="w-full flex items-center gap-2 px-3 min-h-[44px] rounded-xl text-xs font-bold text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-all"
            >
              <LogOut className="w-4 h-4 flex-shrink-0" />
              Cerrar sesión
            </button>
          )}
        </div>

        {/* Nav items */}
        <div className="py-5 space-y-6">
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
                    <Icon className={`w-4 h-4 flex-shrink-0 ${active ? "text-blue-600" : "text-slate-500"}`} />
                    {item.label}
                  </button>
                );
              })}
          </div>
        </div>
      </div>

      {/* ── Fixed bottom section ──────────────────────────────────────── */}
      <div className="flex-shrink-0 px-6 py-5 space-y-4 border-t border-slate-800/60">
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
