import { useState } from "react";
import { ChevronDown, ChevronUp, CloudOff, RefreshCw } from "lucide-react";
import { DRIVER_OFFLINE_OPERATION_LABELS, type DriverOfflineOperation } from "./driverOfflineTypes";

interface PendingSyncIndicatorProps {
  operations: DriverOfflineOperation[];
  isSyncing: boolean;
  onSyncNow: () => void;
}

function formatTime(epochMs: number): string {
  return new Date(epochMs).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" });
}

const STATUS_LABELS: Record<DriverOfflineOperation["status"], string> = {
  pending: "Pendiente de sincronización",
  syncing: "Sincronizando",
  failed: "Error de sincronización",
};

const STATUS_CLASSES: Record<DriverOfflineOperation["status"], string> = {
  pending: "bg-amber-500/15 text-amber-300",
  syncing: "bg-blue-500/15 text-blue-300",
  failed: "bg-red-500/15 text-red-300",
};

// "☁ N cambios pendientes" (section 45) with "Sincronizar ahora" (section
// 24) always visible alongside it - auto-sync is the default, this is just
// a manual nudge for unstable connections.
export function PendingSyncIndicator({ operations, isSyncing, onSyncNow }: PendingSyncIndicatorProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  if (operations.length === 0) return null;

  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsExpanded((current) => !current)}
          aria-expanded={isExpanded}
          className="flex min-h-9 items-center gap-2 text-xs font-bold text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
        >
          <CloudOff className="h-4 w-4 text-amber-400" aria-hidden="true" />
          {operations.length} {operations.length === 1 ? "cambio pendiente" : "cambios pendientes"}
          {isExpanded ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          onClick={onSyncNow}
          disabled={isSyncing}
          className="flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-700 px-3 text-[11px] font-bold text-slate-300 transition-colors hover:border-[#971d75]/40 hover:text-[#e17cbd] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`} aria-hidden="true" />
          Sincronizar ahora
        </button>
      </div>
      {isExpanded && (
        <ul className="mt-3 space-y-2">
          {operations.map((operation) => (
            <li key={operation.id} className="rounded-lg border border-slate-800 bg-slate-950/50 p-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-[#d455a9]">{operation.routeCode}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS_CLASSES[operation.status]}`}>
                  {STATUS_LABELS[operation.status]}
                </span>
              </div>
              <p className="mt-1 text-slate-300">{DRIVER_OFFLINE_OPERATION_LABELS[operation.operationType]}</p>
              <p className="mt-0.5 text-[10px] text-slate-500">Guardado {formatTime(operation.createdAt)}</p>
              {operation.status === "failed" && operation.lastError && (
                <p role="alert" className="mt-1 text-[11px] font-semibold text-red-300">
                  {operation.lastError}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
