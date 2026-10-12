import { LogOut, ShieldCheck } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { WarehouseT2PreviewPage } from "./WarehouseT2PreviewPage";

/** Isolated QA shell: does not mount App or any Phase 1 listeners/workers. */
export function WarehouseT2QaPage() {
  const { signOut } = useAuth();
  const navigate = useNavigate();

  async function handleSignOut() {
    await signOut();
    navigate("/login", { replace: true });
  }

  return <div className="min-h-screen bg-slate-950 text-slate-200">
    <header className="sticky top-0 z-20 flex min-h-14 items-center justify-between gap-4 border-b border-amber-400 bg-amber-100 px-4 py-2 text-amber-950">
      <span className="flex items-center gap-2 text-sm font-bold"><ShieldCheck className="size-5" /> QA — Fase 2 — Entorno de pruebas · lectura acotada por RPC</span>
      <button type="button" onClick={() => void handleSignOut()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-amber-800 bg-amber-200 px-3 text-xs font-bold text-amber-950 hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-950 focus-visible:ring-offset-2 focus-visible:ring-offset-amber-100">
        <LogOut className="size-4" /> Cerrar sesión
      </button>
    </header>
    <main className="mx-auto max-w-7xl p-4 sm:p-6 md:p-8"><WarehouseT2PreviewPage /></main>
  </div>;
}
