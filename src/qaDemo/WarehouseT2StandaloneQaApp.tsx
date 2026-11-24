declare const __QA_BUILD__: {commit:string; builtAt:string; buildId:string; dirty:boolean};
declare const __QA_DISPATCH_EXPERIMENT__: boolean;
import { useState } from 'react';
import { WarehouseT2ConnectedTraining, trainingEnabled } from 'virtual:qa-connected-training';
import { WarehouseT2StandalonePreview } from '../features/warehouseT2/WarehouseT2StandalonePreview';
import { DriverRepartoT2Page } from '../features/driverRepartoT2/DriverRepartoT2Page';
import { WarehouseT2DispatchExperiment } from './WarehouseT2DispatchExperiment';
import { WarehouseT2B3BExperiment } from 'virtual:qa-dispatch-b3b';
export function WarehouseT2StandaloneQaApp(){
 const [view,setView]=useState<'warehouse'|'driver'|'training'>('warehouse');
 const experimentEnabled = typeof __QA_DISPATCH_EXPERIMENT__ !== 'undefined' && __QA_DISPATCH_EXPERIMENT__;
 const dispatchExperiment = experimentEnabled ? <><WarehouseT2DispatchExperiment /><WarehouseT2B3BExperiment /></> : undefined;
 return <div className="warehouse-t2-qa min-h-screen"><QaBuildBanner metadata={typeof __QA_BUILD__ !== 'undefined' ? __QA_BUILD__ : undefined}/><nav aria-label="Módulos QA" className="flex gap-2 p-3"><button type="button" aria-pressed={view==='warehouse'} onClick={()=>setView('warehouse')} className="rounded border border-cyan-800 bg-white px-3 py-2 text-slate-900 focus-visible:ring-2 focus-visible:ring-cyan-700">Almacén / Pesadas T2</button><button type="button" aria-pressed={view==='driver'} onClick={()=>setView('driver')} className="rounded border border-cyan-800 bg-white px-3 py-2 text-slate-900 focus-visible:ring-2 focus-visible:ring-cyan-700">Mi reparto T2</button>{trainingEnabled && <button type="button" aria-pressed={view==='training'} onClick={()=>setView('training')} className="rounded border border-cyan-800 bg-white px-3 py-2 text-slate-900">Entrenamiento conectado A3</button>}</nav><main className="p-3 sm:p-4 md:p-6">{view==='warehouse'?<WarehouseT2StandalonePreview dispatchExperiment={dispatchExperiment}/>:view==='driver'?<DriverRepartoT2Page/>:<WarehouseT2ConnectedTraining/>}</main></div>;
}
export function QaBuildBanner({metadata}:{metadata?: {commit:string;builtAt:string;buildId:string;dirty:boolean}}){return <header className="hmi-standalone-banner bg-amber-100 px-3 py-1 text-xs text-amber-950"><strong>Aveliza · Fase 2 · R7 QA</strong> · <span>DATOS SINTÉTICOS / QA</span> · {metadata ? <span>Commit {metadata.commit} · Compilación {metadata.builtAt} · Build {metadata.buildId} · {metadata.dirty ? 'DEV / CAMBIOS LOCALES' : 'RELEASE QA'}</span> : <span>DEV / CAMBIOS LOCALES · procedencia no compilada</span>}<p>{trainingEnabled ? 'Vistas de demostración: cambios locales. Entrenamiento A3: conexión sintética independiente, sujeta a habilitación TI.' : 'Demostración sin conexión a sistemas operativos · Los cambios no se guardan'}</p></header>}
