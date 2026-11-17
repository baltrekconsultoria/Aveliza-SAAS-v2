import { useState } from 'react';
import { WarehouseT2StandalonePreview } from '../features/warehouseT2/WarehouseT2StandalonePreview';
import { DriverRepartoT2Page } from '../features/driverRepartoT2/DriverRepartoT2Page';
export function WarehouseT2StandaloneQaApp(){
 const [view,setView]=useState<'warehouse'|'driver'>('warehouse');
 return <div className="warehouse-t2-qa min-h-screen"><header className="bg-amber-100 p-4 text-amber-950"><strong>DATOS SINTÉTICOS / QA</strong><p>Demostración sin conexión a sistemas operativos</p><p>Los cambios no se guardan</p></header><nav aria-label="Módulos QA" className="flex gap-2 p-3"><button type="button" aria-pressed={view==='warehouse'} onClick={()=>setView('warehouse')} className="rounded border border-cyan-800 bg-white px-3 py-2 text-slate-900 focus-visible:ring-2 focus-visible:ring-cyan-700">Almacén / Pesadas T2</button><button type="button" aria-pressed={view==='driver'} onClick={()=>setView('driver')} className="rounded border border-cyan-800 bg-white px-3 py-2 text-slate-900 focus-visible:ring-2 focus-visible:ring-cyan-700">Mi reparto T2</button></nav><main className="p-3 sm:p-4 md:p-6">{view==='warehouse'?<WarehouseT2StandalonePreview/>:<DriverRepartoT2Page/>}</main></div>;
}
