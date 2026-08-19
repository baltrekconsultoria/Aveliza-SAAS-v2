import { WifiOff } from "lucide-react";
import { useConnectivity } from "./useConnectivity";

// Non-invasive: renders nothing while online (section 12).
export function OfflineStatus() {
  const isOnline = useConnectivity();
  if (isOnline) return null;
  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Sin conexión. Puedes continuar trabajando — los cambios se guardarán en este dispositivo.</span>
    </div>
  );
}
