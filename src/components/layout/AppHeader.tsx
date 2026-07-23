import React, { useState, useEffect, useRef } from "react";
import { AppUser } from "../../types";
import {
  Layers,
  Search,
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  X,
} from "lucide-react";

export interface AppHeaderProps {
  currentUser: AppUser;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  showUserDropdown: boolean;
  onToggleUserDropdown: () => void;
  onCloseUserDropdown: () => void;
  onLogout: () => void;
  /** Injected by AppShell — sidebar drawer state */
  sidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  /** Active module label shown on mobile between the logo and the right actions */
  activeModuleLabel?: string;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  currentUser,
  searchQuery,
  onSearchChange,
  showUserDropdown,
  onToggleUserDropdown,
  onCloseUserDropdown,
  onLogout,
  sidebarOpen = false,
  onToggleSidebar,
  activeModuleLabel,
}) => {
  const [searchExpanded, setSearchExpanded] = useState(false);
  const mobileSearchRef = useRef<HTMLInputElement>(null);

  // Auto-focus the mobile search input when it expands
  useEffect(() => {
    if (searchExpanded) {
      mobileSearchRef.current?.focus();
    }
  }, [searchExpanded]);

  // If the sidebar opens, collapse the mobile search to avoid overlap
  useEffect(() => {
    if (sidebarOpen) setSearchExpanded(false);
  }, [sidebarOpen]);

  const closeMobileSearch = () => {
    setSearchExpanded(false);
    onSearchChange("");
  };

  return (
    <>
      <nav className="h-14 lg:h-16 border-b border-slate-800 bg-slate-900 flex items-center justify-between px-4 sm:px-6 lg:px-8 flex-shrink-0 z-40 shadow-sm relative">

        {/* ── Left: hamburger · logo · active module label ── */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {/* Hamburger — only on mobile/tablet */}
          {onToggleSidebar && (
            <button
              onClick={onToggleSidebar}
              className="lg:hidden p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-slate-200 hover:bg-slate-850 rounded-lg transition-all -ml-1 flex-shrink-0"
              aria-label={sidebarOpen ? "Cerrar menú" : "Abrir menú"}
              aria-expanded={sidebarOpen}
              aria-controls="app-sidebar"
            >
              {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          )}

          {/* Logo */}
          <div className="flex items-center gap-2 lg:gap-3 flex-shrink-0">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center shadow-sm">
              <Layers className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-bold tracking-tight text-slate-200">
              AVELIZA<span className="text-blue-600">CORE</span>
            </span>
            <span className="hidden sm:inline px-2 py-0.5 text-[10px] bg-slate-850 text-slate-400 rounded-full font-semibold border border-slate-800">
              Logística & Abastecimiento
            </span>
          </div>

          {/* Active module name — mobile only, gives context when sidebar is hidden */}
          {activeModuleLabel && (
            <span className="ml-1 text-sm font-semibold text-slate-400 truncate max-w-[120px] lg:hidden">
              {activeModuleLabel}
            </span>
          )}
        </div>

        {/* ── Right: desktop search · search icon · notifications · user ── */}
        <div className="flex items-center gap-1 sm:gap-3 flex-shrink-0">

          {/* Desktop search — hidden on mobile */}
          <div className="relative w-72 hidden md:block">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder={
                currentUser?.role === "Administrador"
                  ? "Buscar pedido, chofer, ruta o unidad…"
                  : currentUser?.role === "Usuario Comprador"
                  ? "Buscar pedido o proveedor…"
                  : currentUser?.role === "Programador T1"
                  ? "Buscar ruta, chofer o unidad…"
                  : currentUser?.role === "Chofer"
                  ? "Buscar en mi carga…"
                  : "Buscar..."
              }
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full bg-slate-850 border border-slate-800 rounded-full py-1.5 pl-9 pr-4 text-xs text-slate-200 focus:outline-none focus:border-blue-600/50 focus:ring-1 focus:ring-blue-600/20 transition-all placeholder:text-slate-500"
            />
          </div>

          {/* Mobile search icon — opens the slide-down search overlay */}
          <button
            onClick={() => setSearchExpanded((prev) => !prev)}
            className="md:hidden p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-slate-200 hover:bg-slate-850 rounded-full transition-all"
            aria-label={searchExpanded ? "Cerrar búsqueda" : "Buscar"}
            aria-expanded={searchExpanded}
          >
            {searchExpanded ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
          </button>

          {/* Notifications — 44×44 touch target */}
          <button className="relative p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-slate-850 rounded-full transition-all">
            <Bell className="w-5 h-5" />
            <span className="absolute top-2 right-2 w-2 h-2 bg-blue-500 rounded-full pointer-events-none" />
          </button>

          <div className="h-8 w-[1px] bg-slate-800 hidden sm:block" />

          {/* User dropdown */}
          <div className="relative">
            <button
              onClick={onToggleUserDropdown}
              className="flex items-center gap-2 p-1 lg:px-2 hover:bg-slate-850 rounded-xl transition-all cursor-pointer text-left border border-transparent hover:border-slate-800 min-h-[44px]"
            >
              <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-800 shadow-inner flex-shrink-0 bg-slate-800 flex items-center justify-center text-[10px] font-bold text-slate-300">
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
              <div className="hidden lg:flex flex-col items-start gap-0.5 leading-none pr-1">
                <p className="text-xs font-bold text-slate-200">{currentUser.name}</p>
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
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${showUserDropdown ? "rotate-180" : ""}`}
              />
            </button>

            {showUserDropdown && (
              <>
                <div
                  className="fixed inset-0 z-50 cursor-default"
                  onClick={onCloseUserDropdown}
                />
                <div className="absolute right-0 mt-2 w-56 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl p-4 flex flex-col gap-3.5 z-[55] animate-fadeIn">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full overflow-hidden border border-slate-800 bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-300 flex-shrink-0">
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
                    <div className="overflow-hidden">
                      <h4 className="text-xs font-bold text-slate-200 truncate">{currentUser.name}</h4>
                      <p className="text-[10px] text-slate-500 truncate">{currentUser.email}</p>
                    </div>
                  </div>

                  <div className="flex justify-between items-center text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                    <span>Rol de Acceso</span>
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

                  <div className="border-t border-slate-800/60" />

                  <button
                    onClick={() => {
                      onCloseUserDropdown();
                      onLogout();
                    }}
                    className="w-full px-3 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 border border-red-500/20 hover:border-red-500/30 rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Cerrar sesión
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* ── Mobile search overlay ─────────────────────────────────────────
          Rendered outside the nav so it can overflow below it without
          being clipped by the root's overflow-hidden. Fixed positioning
          anchors it to the bottom of the header (top-14 = 56 px). */}
      {searchExpanded && (
        <div className="fixed top-14 inset-x-0 z-[38] bg-slate-900 border-b border-slate-800 px-4 py-3 md:hidden shadow-lg">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={mobileSearchRef}
              type="text"
              placeholder="Buscar…"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") closeMobileSearch();
              }}
              className="w-full bg-slate-850 border border-slate-800 rounded-full py-2.5 pl-9 pr-10 text-sm text-slate-200 focus:outline-none focus:border-blue-600/50 focus:ring-1 focus:ring-blue-600/20 placeholder:text-slate-500 transition-all"
            />
            {searchQuery && (
              <button
                onClick={closeMobileSearch}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-300 transition-colors"
                aria-label="Borrar búsqueda"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
};
