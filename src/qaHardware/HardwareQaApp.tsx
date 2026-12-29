import { useMemo } from "react";
import { WarehouseT2StandalonePreview } from "../features/warehouseT2/WarehouseT2StandalonePreview";
import { LocalTcpReadonlyScaleProvider } from "../features/warehouseT2/LocalTcpReadonlyScaleProvider";

export function HardwareQaApp() {
  const provider = useMemo(() => new LocalTcpReadonlyScaleProvider(), []);
  return <div className="warehouse-t2-qa min-h-screen">
    <header className="hmi-standalone-banner border-b-2 border-cyan-700 bg-cyan-950 p-3 text-sm text-white" role="status">
      <strong>Aveliza · Fase 2 · R7 QA · HW01 · SOLO LECTURA</strong>
      <p className="mt-1 text-xs">Tres balanzas reales desde conector local 127.0.0.1:18768. Sin estabilidad verificada; ninguna pesada física puede capturarse ni guardarse. Entorno independiente de QA sintético y producción.</p>
    </header>
    <main className="p-3 sm:p-4 md:p-6">
      <WarehouseT2StandalonePreview scaleProvider={provider} hardwareReadOnly />
    </main>
  </div>;
}
