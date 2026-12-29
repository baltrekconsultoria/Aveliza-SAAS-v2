import type { ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { canAccessModule } from "../../config/roles";
import { navItems } from "../../config/navigation";
import { useAuth } from "../auth";
import { allowedRequestedRouteForRole, defaultRouteForRole, isQaMode } from "./moduleRoutes";

function LoadingPage() {
  return <main className="min-h-screen grid place-items-center bg-slate-50 text-slate-600">Cargando sesión…</main>;
}

function requestedPath(location: ReturnType<typeof useLocation>) {
  return `${location.pathname}${location.search}${location.hash}`;
}

export function AuthenticatedRoute() {
  const { loading, signedOut, status } = useAuth();
  const location = useLocation();

  if (loading) return <LoadingPage />;
  if (status === "anonymous") {
    if (signedOut) return <Navigate to="/login" replace />;
    return <Navigate to="/login" replace state={{ from: requestedPath(location) }} />;
  }

  return <Outlet />;
}

export function ActiveUserRoute() {
  const { loading, status } = useAuth();

  if (loading) return <LoadingPage />;
  if (status === "inactive") return <Navigate to="/inactive" replace />;
  if (status === "password_recovery") return <Navigate to="/reset-password" replace />;
  if (status === "anonymous") return <Navigate to="/login" replace />;

  return <Outlet />;
}

export function ProvisionedUserRoute() {
  const { loading, role, status, user } = useAuth();

  if (loading) return <LoadingPage />;
  if (status === "provisioning_error" || status === "provisioning_pending") {
    return <Navigate to="/provisioning" replace />;
  }
  if (status !== "authenticated" || !user || !role) {
    return <Navigate to="/provisioning" replace />;
  }

  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { loading, status, role } = useAuth();
  const location = useLocation();

  if (loading) return <LoadingPage />;
  if (status === "inactive") return <Navigate to="/inactive" replace />;
  if (status === "provisioning_error" || status === "provisioning_pending") {
    return <Navigate to="/provisioning" replace />;
  }
  if (status === "password_recovery") return <Navigate to="/reset-password" replace />;
  if (status === "authenticated") {
    const destination = allowedRequestedRouteForRole(role, location.state?.from)
      ?? defaultRouteForRole(role);
    return <Navigate to={destination} replace />;
  }

  return <Outlet />;
}

export function RoleGuard({ moduleId, children }: { moduleId: string; children: ReactNode }) {
  const { role } = useAuth();
  const location = useLocation();
  const navItem = navItems.find((item) => item.id === moduleId);

  if (!navItem || !canAccessModule(role, navItem.roles) || (isQaMode && moduleId !== "almacen-t2-preview")) {
    return <Navigate to="/unauthorized" replace state={{ from: requestedPath(location) }} />;
  }

  return <>{children}</>;
}
