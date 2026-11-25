import {useState} from "react";
import {WarehouseT2R7Navigation,type R7WarehouseView} from "../features/warehouseT2/WarehouseT2R7Navigation";
import {DispatchPersistencePanel} from "./DispatchPersistencePanel";
import {OperationsPersistencePanel} from "./OperationsPersistencePanel";
import type {createDispatchController} from "./dispatchController";
import type {createOperationsController} from "./operationsController";

type Binding =
 | {module:"DISPATCH";controller:ReturnType<typeof createDispatchController>}
 | {module:"RECEPTION"|"REPARTO";controller:ReturnType<typeof createOperationsController>};

/** Separate connected R7 navigation. The authenticated fixture session supplies
 * exactly one module/context; this component cannot choose or forge either.
 * No synthetic R7 reducer, fixtures, or fallback are imported here. */
export function R7ConnectedSurface({binding,mode="local"}:{binding:Binding;mode?:"local"|"cloud-ro"}){
 const [warehouse,setWarehouse]=useState<R7WarehouseView>(binding.module==="DISPATCH"?"dispatch":"demo-sources");
 const [reparto,setReparto]=useState<"reparto"|"acceptance">("reparto");
 return <div className="r7-connected">
 <header><strong>{mode==="cloud-ro"?"Aveliza · Fase 2 · R7 Cloud QA RO":"Aveliza · Fase 2 · R7 conectado local QA"}</strong><p>{mode==="cloud-ro"?"DATOS SINTÉTICOS / Supabase Cloud. Solo lectura autorizada.":"DATOS SINTÉTICOS / PostgreSQL descartable. Sin producción ni balanza física."}</p></header>
 {binding.module==="REPARTO"?<>
 <nav aria-label="Vistas de reparto T2">
 <button type="button" aria-pressed={reparto==="reparto"} onClick={()=>setReparto("reparto")}>Mi reparto T2</button>
 <button type="button" aria-pressed={reparto==="acceptance"} onClick={()=>setReparto("acceptance")}>Aceptación física en almacén</button>
 </nav>
 <OperationsPersistencePanel module="REPARTO" controller={binding.controller} surface={reparto} mode={mode}/>
 </>:<>
 <WarehouseT2R7Navigation activeView={warehouse} onSelect={setWarehouse}
 available={binding.module==="DISPATCH"?["dispatch"]:["demo-sources","weighing"]} idPrefix="r7-connected"/>
 <p>Las vistas sin contrato conectado están bloqueadas; no existe retorno automático a simulación.</p>
 <div id={"r7-connected-"+warehouse+"-view"} role="tabpanel">
 {binding.module==="DISPATCH"?<DispatchPersistencePanel controller={binding.controller}/>:
 <OperationsPersistencePanel module="RECEPTION" controller={binding.controller} surface={warehouse==="weighing"?"weighing":"balance"} mode={mode}/>}
 </div>
 </>}
 </div>;
}
