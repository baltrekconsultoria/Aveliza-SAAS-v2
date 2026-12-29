import { canAccessModule } from "../../config/roles";
import { navItems } from "../../config/navigation";
import type { AppRole } from "../../types";

export const isQaMode = import.meta.env.VITE_QA_MODE === "true";

export const moduleRoutes = [
  { path: "/dashboard", moduleId: "dashboard" },
  { path: "/compras", moduleId: "compras" },
  { path: "/traslado", moduleId: "traslado" },
  { path: "/programacion", moduleId: "programacion" },
  { path: "/flota", moduleId: "administracion" },
  { path: "/choferes", moduleId: "choferes" },
  { path: "/unidades", moduleId: "unidades" },
  { path: "/transportistas", moduleId: "transportistas" },
  { path: "/destinos", moduleId: "destinos" },
  { path: "/origenes", moduleId: "origenes" },
  { path: "/proveedores", moduleId: "proveedores" },
  { path: "/productos", moduleId: "productos" },
  { path: "/mi-carga", moduleId: "chofer-carga" },
  { path: "/kilometraje-combustible", moduleId: "kilometraje-combustible" },
  { path: "/power-bi", moduleId: "powerbi" },
  { path: "/users", moduleId: "users" },
  ...(import.meta.env.VITE_ENABLE_T2_PRODUCTIVE_RPC === "true" && import.meta.env.VITE_AUTH_MODE === "supabase" && import.meta.env.VITE_QA_MODE !== "true"
    ? [{ path: "/operacion-t2", moduleId: "operacion-t2" }]
    : []),
  ...(import.meta.env.VITE_ENABLE_WAREHOUSE_T2_PREVIEW === "true"
    ? [{ path: "/almacen-t2-preview", moduleId: "almacen-t2-preview" }]
    : []),
] as const;

export type ModuleId = (typeof moduleRoutes)[number]["moduleId"];

const routeByPath = new Map<string, ModuleId>(moduleRoutes.map((route) => [route.path, route.moduleId]));
const pathByModuleId = new Map<ModuleId, string>(moduleRoutes.map((route) => [route.moduleId, route.path]));

export function moduleIdFromPath(pathname: string): ModuleId | null {
  return routeByPath.get(pathname) ?? null;
}

export function pathForModule(moduleId: string): string | null {
  return pathByModuleId.get(moduleId as ModuleId) ?? null;
}

export function defaultRouteForRole(role: AppRole | null): string {
  if (isQaMode) return "/almacen-t2-preview";
  const firstAllowed = navItems.find((item) => canAccessModule(role, item.roles));
  return firstAllowed ? pathForModule(firstAllowed.id) ?? "/unauthorized" : "/unauthorized";
}

/** Returns a requested route only when the current role can open that module. */
export function allowedRequestedRouteForRole(role: AppRole | null, requested: unknown): string | null {
  if (typeof requested !== "string" || !requested.startsWith("/") || requested.startsWith("//")) {
    return null;
  }

  const pathname = requested.split(/[?#]/, 1)[0];
  const moduleId = moduleIdFromPath(pathname);
  const navItem = moduleId ? navItems.find((item) => item.id === moduleId) : undefined;

  return navItem && canAccessModule(role, navItem.roles) && (!isQaMode || moduleId === "almacen-t2-preview") ? requested : null;
}
