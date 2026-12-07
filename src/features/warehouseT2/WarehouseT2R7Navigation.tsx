export const R7_WAREHOUSE_VIEWS = [
  { id: "demo-sources", label: "Compras y Balance QA" },
  { id: "sheet", label: "Hoja de despacho QA" },
  { id: "dispatch", label: "Tablero de despacho" },
  { id: "weighing", label: "Pesaje HMI" },
] as const;
export type R7WarehouseView = typeof R7_WAREHOUSE_VIEWS[number]["id"];
export function WarehouseT2R7Navigation({activeView,onSelect,available,idPrefix="warehouse-t2"}:{
  activeView:string;onSelect:(view:R7WarehouseView)=>void;available?:readonly R7WarehouseView[];idPrefix?:string;
}){
  return <nav aria-label="Vistas de Warehouse T2" className="flex shrink-0 gap-1 overflow-x-auto rounded-xl border border-slate-300 bg-white p-1.5 shadow-sm">
    {R7_WAREHOUSE_VIEWS.map(({id,label})=><button key={id} type="button" role="tab" aria-selected={activeView===id}
      aria-controls={idPrefix+"-"+id+"-view"} disabled={available!==undefined&&!available.includes(id)}
      onClick={()=>onSelect(id)}
      className={"min-h-10 shrink-0 flex-1 rounded-lg border px-3 text-xs font-bold outline-none focus-visible:ring-2 focus-visible:ring-cyan-700 focus-visible:ring-offset-2 "+(activeView===id?"border-cyan-800 bg-cyan-800 text-white":"border-slate-300 bg-white text-slate-800 hover:bg-slate-100")}>{label}</button>)}
  </nav>;
}
