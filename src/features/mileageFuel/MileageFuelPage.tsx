import { AlertTriangle } from "lucide-react";
import type { AuthUser } from "../../types";
import { isAdmin, isDriver, isProgrammer } from "../../config/roles";
import { AdminMileageFuelReportPage } from "./AdminMileageFuelReportPage";
import { DriverMileageFuelPage } from "./DriverMileageFuelPage";

interface MileageFuelPageProps {
  currentUser: AuthUser | null;
}

// Same module, different view per role - mirrors this app's existing
// architecture (one moduleId/path, role-dependent content), exactly like
// Mi Carga.
export function MileageFuelPage({ currentUser }: MileageFuelPageProps) {
  if (isDriver(currentUser?.role)) return <DriverMileageFuelPage />;
  if (isAdmin(currentUser?.role) || isProgrammer(currentUser?.role)) {
    return <AdminMileageFuelReportPage viewerRole={currentUser?.role} />;
  }

  return (
    <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center">
      <div>
        <AlertTriangle className="mx-auto h-8 w-8 text-amber-400" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-bold text-slate-100">Kilometraje y combustible no disponible</h1>
        <p className="mt-2 text-sm text-slate-400">Su rol no tiene acceso a este módulo.</p>
      </div>
    </div>
  );
}
