import React, { useState } from "react";
import { PUBLIC_POWER_BI_URL } from "../../config/powerBi";
import { RefreshCw, Info, AlertTriangle } from "lucide-react";

export interface PowerBIDashboardProps {
  onRefresh?: () => void;
}

export const PowerBIDashboard: React.FC<PowerBIDashboardProps> = ({ onRefresh }) => {
  const [pbiRefreshKey, setPbiRefreshKey] = useState<number>(0);
  const [showPbiFallback, setShowPbiFallback] = useState<boolean>(false);
  const [pbiLoading, setPbiLoading] = useState<boolean>(false);

  const handleRefresh = () => {
    setPbiLoading(true);
    if (onRefresh) {
      onRefresh();
    }
    setTimeout(() => {
      setPbiRefreshKey((prev) => prev + 1);
      setPbiLoading(false);
    }, 800);
  };

  return (
    <div className="flex flex-col gap-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-200">Dashboard Power BI</h1>
          <p className="text-slate-400 text-sm mt-1">
            Indicadores operativos de Aveliza integrados desde Power BI.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Refresh Button */}
          <button
            disabled={pbiLoading}
            onClick={handleRefresh}
            className="px-4 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs font-bold uppercase tracking-wider text-slate-300 hover:text-slate-100 hover:bg-slate-850 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${pbiLoading ? "animate-spin text-[#971d75]" : ""}`} />
            {pbiLoading ? "Actualizando..." : "Actualizar"}
          </button>
        </div>
      </div>

      {/* Main Embed Card - Blanca con borde suave */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-lg w-full flex flex-col gap-4">
        <div className="relative w-full overflow-hidden rounded-xl bg-slate-100 border border-slate-200">
          {pbiLoading && (
            <div className="absolute inset-0 bg-white/80 backdrop-blur-sm flex items-center justify-center z-20 transition-all">
              <div className="flex flex-col items-center gap-3">
                <RefreshCw className="w-10 h-10 text-[#971d75] animate-spin" />
                <span className="text-sm font-semibold text-slate-600">Actualizando visor de reporte...</span>
              </div>
            </div>
          )}

          <iframe
            key={pbiRefreshKey}
            title="PROYECTADO - V1"
            width="100%"
            height="720"
            src={PUBLIC_POWER_BI_URL}
            frameBorder="0"
            allowFullScreen
            className="w-full min-h-[720px] border-0 rounded-xl"
          />
        </div>

        {/* Estado informativo debajo */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-50 border border-slate-100 p-4 rounded-xl text-xs text-slate-600">
          <div className="flex items-center gap-2.5">
            <Info className="w-4.5 h-4.5 text-[#971d75] flex-shrink-0" />
            <p className="font-medium">
              Este reporte utiliza publicación pública de Power BI y no requiere inicio de sesión.
            </p>
          </div>

          <button
            onClick={() => setShowPbiFallback(!showPbiFallback)}
            className="text-xs font-bold text-[#971d75] hover:text-[#b60056] flex items-center gap-1 cursor-pointer transition-colors"
          >
            {showPbiFallback ? "Ocultar diagnóstico" : "¿No carga el reporte visualmente?"}
          </button>
        </div>
      </div>

      {/* Fallback Visual Card (Secondary Card) */}
      {(showPbiFallback || pbiLoading) && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col gap-4 animate-slideIn">
          <div className="flex items-start gap-3.5">
            <div className="p-2 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-500">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-slate-200 text-sm">No se pudo cargar el reporte embebido</h4>
              <p className="text-xs text-slate-400 mt-1">
                Es posible que las políticas de seguridad de su navegador o bloqueadores de anuncios impidan el despliegue del elemento integrado en el marco seguro (iframe).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-slate-800/60 pt-4 mt-2">
            <button
              onClick={() => setShowPbiFallback(false)}
              className="px-4 py-2.5 border border-slate-800 text-slate-400 hover:text-slate-300 hover:bg-slate-850 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default PowerBIDashboard;
