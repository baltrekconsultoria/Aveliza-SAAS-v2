import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppRole, AuthUser, getRoleLabel } from "../../types";
import {
  Layers,
  Search,
  Bell,
  CheckCheck,
  ChevronDown,
  LogOut,
  Menu,
} from "lucide-react";
import { useNotifications } from "../../features/notifications/useNotifications";
import type { AppNotification } from "../../types/notificationsCloud";

function notificationTimeLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("es-PE", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export interface AppHeaderProps {
  currentUser: AuthUser;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  showUserDropdown: boolean;
  onToggleUserDropdown: () => void;
  onCloseUserDropdown: () => void;
  onLogout: () => void;
  isMobileMenuOpen?: boolean;
  onToggleMobileMenu?: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  currentUser,
  searchQuery,
  onSearchChange,
  showUserDropdown,
  onToggleUserDropdown,
  onCloseUserDropdown,
  onLogout,
  isMobileMenuOpen = false,
  onToggleMobileMenu,
}) => {
  const navigate = useNavigate();
  const [showNotifications, setShowNotifications] = useState(false);
  const notificationsHook = useNotifications(currentUser.id);

  const handleNotificationClick = (notification: AppNotification) => {
    notificationsHook.markAsRead(notification.supabaseId);
    if (!notification.routeId) return;
    setShowNotifications(false);
    // Notifications only ever go to a Driver (route_updated/route_assigned/
    // route_unassigned/route_cancelled/route_annulled) or to a T1/
    // administrator (route_completed/route_actuals_updated) - never both for
    // the same notification - so routing by the *viewer's* role is
    // equivalent to routing by the notification's intended audience.
    const destination =
      currentUser.role === "driver"
        ? `/mi-carga?route_id=${notification.routeId}`
        : `/programacion?route_id=${notification.routeId}`;
    navigate(destination);
  };

  const searchPlaceholders: Record<AppRole, string> = {
    administrator: "Buscar pedido, chofer, ruta o unidad…",
    buyer: "Buscar pedido o proveedor…",
    t1_programmer: "Buscar ruta, chofer o unidad…",
    driver: "Buscar en mi carga…",
    qa_viewer: "Consulta de QA Warehouse T2…",
    net09_viewer: "Consulta T1…",
  };
  const roleBadgeClasses: Record<AppRole, string> = {
    administrator: "bg-pink-950/80 text-pink-300 border border-pink-700/50",
    buyer: "bg-emerald-950 text-emerald-400 border border-emerald-800/60",
    t1_programmer: "bg-fuchsia-950/45 text-fuchsia-300 border border-fuchsia-800/30",
    driver: "bg-orange-950/40 text-orange-300 border border-orange-900/30",
    qa_viewer: "bg-amber-950/50 text-amber-300 border border-amber-800/50",
    net09_viewer: "bg-slate-950/50 text-slate-300 border border-slate-700",
  };

  return (
    <nav className="h-16 min-w-0 border-b border-slate-800 bg-slate-900 flex items-center justify-between gap-1 px-3 sm:gap-2 sm:px-6 md:px-8 flex-shrink-0 z-40 shadow-sm">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <button
          type="button"
          aria-label={isMobileMenuOpen ? "Cerrar menú de navegación" : "Abrir menú de navegación"}
          aria-controls="app-navigation"
          aria-expanded={isMobileMenuOpen}
          onClick={onToggleMobileMenu}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 md:hidden"
        >
          <Menu className="w-[22px] h-[22px]" />
        </button>
        <div className="hidden sm:flex w-8 h-8 bg-blue-600 rounded-lg items-center justify-center shadow-sm">
          <Layers className="w-5 h-5 text-white" />
        </div>
        <span className="whitespace-nowrap text-sm sm:text-xl font-bold tracking-tight text-slate-200">
          AVELIZA<span className="text-blue-600">CORE</span>
        </span>
        <span className="hidden sm:inline px-2 py-0.5 text-[10px] bg-slate-850 text-slate-400 rounded-full font-semibold border border-slate-800">
          Logística & Abastecimiento
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-6">
        <div className="relative w-72 hidden md:block">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={searchPlaceholders[currentUser.role]}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full bg-slate-850 border border-slate-800 rounded-full py-1.5 pl-9 pr-4 text-xs text-slate-200 focus:outline-none focus:border-blue-600/50 focus:ring-1 focus:ring-blue-600/20 transition-all placeholder:text-slate-500"
          />
        </div>

        <div className="flex items-center gap-1 sm:gap-4">
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowNotifications((current) => !current)}
              aria-label="Notificaciones"
              aria-expanded={showNotifications}
              className="relative inline-flex min-h-11 min-w-11 items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-slate-850 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <Bell className="w-5 h-5" />
              {notificationsHook.unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-blue-500 rounded-full"></span>
              )}
            </button>

            {showNotifications && (
              <>
                <div
                  className="fixed inset-0 z-50 cursor-default"
                  onClick={() => setShowNotifications(false)}
                ></div>

                <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-slate-900 border border-slate-800 rounded-2xl shadow-xl flex flex-col z-55 animate-fadeIn max-h-[70vh] overflow-hidden">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      Notificaciones
                    </h3>
                    {notificationsHook.unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => notificationsHook.markAllAsRead()}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-400 hover:text-blue-300"
                      >
                        <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Marcar todas
                      </button>
                    )}
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto">
                    {notificationsHook.isLoading && !notificationsHook.hasLoaded && (
                      <p className="px-4 py-6 text-center text-xs text-slate-500">
                        Cargando…
                      </p>
                    )}
                    {notificationsHook.hasLoaded &&
                      notificationsHook.notifications.length === 0 && (
                        <p className="px-4 py-6 text-center text-xs text-slate-500">
                          Sin notificaciones.
                        </p>
                      )}
                    {notificationsHook.notifications.map((notification) => (
                      <button
                        key={notification.supabaseId}
                        type="button"
                        onClick={() => handleNotificationClick(notification)}
                        className={`flex w-full flex-col gap-1 border-b border-slate-800/60 px-4 py-3 text-left transition-colors last:border-0 hover:bg-slate-850 ${
                          notification.readAt === null ? "bg-blue-500/5" : ""
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold text-slate-200">
                            {notification.title}
                          </p>
                          {notification.readAt === null && (
                            <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500"></span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400">{notification.body}</p>
                        <p className="text-[10px] text-slate-600">
                          {notificationTimeLabel(notification.createdAt)}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="hidden sm:block h-8 w-[1px] bg-slate-800"></div>

          <div className="relative">
            <button
              onClick={onToggleUserDropdown}
              className="flex items-center gap-3 p-1 px-2 hover:bg-slate-850 rounded-xl transition-all cursor-pointer text-left border border-transparent hover:border-slate-800"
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
                <span className={`px-2 py-0.5 rounded-full text-[8px] font-extrabold uppercase ${roleBadgeClasses[currentUser.role]}`}>
                  {getRoleLabel(currentUser.role)}
                </span>
              </div>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${showUserDropdown ? "rotate-180" : ""}`} />
            </button>

            {showUserDropdown && (
              <>
                {/* Backdrop to close dropdown */}
                <div
                  className="fixed inset-0 z-50 cursor-default"
                  onClick={onCloseUserDropdown}
                ></div>

                {/* Dropdown Container */}
                <div className="absolute right-0 mt-2 w-64 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl p-4 flex flex-col gap-3.5 z-55 animate-fadeIn">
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
                      <p className="text-[10px] text-slate-500 truncate">{currentUser.email || "usuario@aveliza.com"}</p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <div className="flex justify-between items-center text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                      <span>Rol de Acceso</span>
                      <span className={`px-2 py-0.5 rounded-full text-[8px] font-extrabold uppercase ${roleBadgeClasses[currentUser.role]}`}>
                        {getRoleLabel(currentUser.role)}
                      </span>
                    </div>
                  </div>

                  <div className="border-t border-slate-800/60"></div>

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
      </div>
    </nav>
  );
};
