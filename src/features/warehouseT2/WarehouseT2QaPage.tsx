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

  const qaBuild = __AVELIZA_QA_BUILD__;
  const qaBuildSummary = qaBuild && `SHA ${qaBuild.sha} · ${qaBuild.worktree} · ${qaBuild.id.slice(0, 8)} · ${qaBuild.builtAtUtc} UTC`;

  return <div className="warehouse-t2-qa min-h-screen bg-slate-100 text-slate-900">
    <header className="sticky top-0 z-20 flex min-h-12 items-center justify-between gap-3 border-b border-amber-400 bg-amber-100 px-4 py-1.5 text-amber-950">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <ShieldCheck className="size-5 shrink-0" />
        <span className="truncate text-sm font-bold">QA — Fase 2 <span className="hidden lg:inline">— Entorno de pruebas · lectura acotada por RPC</span></span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {qaBuild && <span title={qaBuildSummary ?? undefined} className="hidden max-w-72 truncate font-mono text-[10px] font-semibold md:inline" aria-label={`Metadatos de compilación QA: ${qaBuildSummary}`}>
          {qaBuild.sha} · {qaBuild.worktree} · {qaBuild.id.slice(0, 8)} · {qaBuild.builtAtUtc.replace('T', ' ').replace('.000Z', 'Z')}
        </span>}
        <button type="button" onClick={() => void handleSignOut()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-amber-800 bg-amber-200 px-3 text-xs font-bold text-amber-950 hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-950 focus-visible:ring-offset-2 focus-visible:ring-offset-amber-100">
          <LogOut className="size-4" /><span className="hidden sm:inline">Cerrar sesión</span><span className="sr-only">Cerrar sesión</span>
        </button>
      </div>
    </header>
    <main className="p-3 sm:p-4 md:p-6"><WarehouseT2PreviewPage /></main>
  </div>;
}
