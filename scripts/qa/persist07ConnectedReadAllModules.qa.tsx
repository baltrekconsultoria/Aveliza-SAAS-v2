import assert from "node:assert/strict";
import {JSDOM} from "jsdom";
import type {Snapshot as Dispatch} from "../../src/qaPersistence/dispatchContract";
import type {Reception,Route} from "../../src/qaPersistence/operationsContract";
import type {P07ReadAccess} from "../../src/features/warehouseT2/P07ReadWorkspace";
import type {P07ContextPage,P07ContextItem,P07Module} from "../../src/features/warehouseT2/persist07ContextCatalog";
import {p07ModulesForRole} from "../../src/features/warehouseT2/persist07AccessPolicy";
const dom=new JSDOM("<div id='root'></div>",{url:"http://localhost/"});
for(const name of ["window","document","navigator","HTMLElement","Element","Node","Event","MouseEvent"] as const)Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
(globalThis as Record<string,unknown>).IS_REACT_ACT_ENVIRONMENT=true;
const React=await import("react"),{createRoot}=await import("react-dom/client"),{P07ReadWorkspace}=await import("../../src/features/warehouseT2/P07ReadWorkspace");
const {act}=React;
const id=(n:number)=>"b0724000-0000-4000-8000-"+String(n).padStart(12,"0");
const load=id(1),lot=id(2),routeId=id(3),bucket=id(4),demand=id(5),ticket=id(6),container=id(7),stop=id(8),line=id(9),weighing=id(10);
const dispatch:Dispatch={load_id:load,version:2,capacity_revision:"CAP-2",capacity:20,used:10,state:"PLANNING",can_assign:false,can_cancel:false,
 offers:[{bucket_id:bucket,demand_id:demand,product_ref:"PROD-1",order_ref:"PED-100",line_ref:"L-1",source_revision:"SRC-2",available:5,pending:7,bucket_version:3,demand_version:4}],assignments:[]};
const reception:Reception={lot_id:lot,purchase_order_id:id(11),purchase_order_item_id:id(12),source_revision:"PO-R2",product_ref:"PROD-1",lot_version:2,ticket_id:ticket,ticket_version:3,ticket_status:"CLOSED",day_closed:true,container_id:container,bucket_id:bucket,bucket_version:4,physical:2,arrival_ref:"ARR-2",
 permissions:{correct:false,record:false,close:false,receive:false},products:["PROD-1"],corrections:[],evidence:[],weighings:[{id:weighing,net_weight_kg:12.5,actual_birds:10,crates:2,received:true}]};
const reparto:Route={route_id:routeId,version:5,permissions:{arrive:false,deliver:false,return:false,handoff:false,relocate:false,accept:false},
 stops:[{id:stop,order_ref:"PED-200",customer_ref:"CLI-200",planned_sequence:1,actual_sequence:1}],evidence:[],
 lines:[{id:line,stop_id:stop,version:2,product_ref:"PROD-1",loaded:4,available:3,delivery_key:null,delivered:1,returned:0}],recipients:[],handoffs:[]};
const items:Record<P07Module,P07ContextItem>={DISPATCH:{id:load,label:"Carga autorizada",scope:"PRODUCTIVE"},RECEPTION:{id:lot,label:"Lote autorizado",scope:"PRODUCTIVE"},REPARTO:{id:routeId,label:"Ruta autorizada",scope:"PRODUCTIVE"}};
const projections={DISPATCH:dispatch,RECEPTION:reception,REPARTO:reparto};
let mode:"productive"|"qa"|"denied"|"mismatch"="productive",calls=0,reads=0;
const access:P07ReadAccess={
 catalog:async(module,after,limit)=>{calls++;assert.equal(after,null);assert.equal(limit,50);if(mode==="denied")throw Error("revoked");const item=items[module];return {module,scope:mode==="qa"?"SYNTHETIC_QA":"PRODUCTIVE",items:[item],next_cursor:null};},
 snapshot:async(module,selected)=>{reads++;if(mode==="mismatch")return {...reparto,route_id:id(99)};assert.equal(selected,items[module].id);return projections[module];}
};
const root=createRoot(document.getElementById("root")!);
const text=()=>document.body.textContent??"";
const click=async(label:string)=>{const b=[...document.querySelectorAll("button")].find(x=>x.textContent===label);assert.ok(b,"missing button "+label);assert.equal(b.disabled,false);await act(async()=>{b.click();});};
const nav=()=>[...document.querySelectorAll("nav[aria-label='Módulos T2'] button")].map(x=>x.textContent);
try{
 assert.deepEqual(p07ModulesForRole("administrator"),["DISPATCH","RECEPTION","REPARTO"]);
 assert.deepEqual(p07ModulesForRole("driver"),["REPARTO"]);
 assert.deepEqual(p07ModulesForRole("qa_viewer"),[]);
 assert.deepEqual(p07ModulesForRole("buyer"),[]);
 await act(async()=>{root.render(<P07ReadWorkspace sessionKey="admin-session-1" access={access} modules={p07ModulesForRole("administrator")}/>);});
 assert.deepEqual(nav(),["Despacho","Compras y pesadas","Mi reparto T2"]);assert.equal(calls,0);assert.equal(reads,0);
 await click("Actualizar catálogo");await click("Carga autorizada");
 assert.match(text(),/10 \/ 20 jabas asignadas/);assert.match(text(),/PED-100 \/ L-1/);assert.match(text(),/PROD-1/);
 await click("Compras y pesadas");assert.doesNotMatch(text(),/10 \/ 20 jabas asignadas/);
 await click("Actualizar catálogo");await click("Lote autorizado");
 assert.match(text(),/Inventario temporal: 2 jabas/);assert.match(text(),/Ticket: CLOSED/);assert.match(text(),/12.5 kg · 2 jabas · Ingresada/);
 await click("Mi reparto T2");assert.doesNotMatch(text(),/Inventario temporal/);
 await click("Actualizar catálogo");await click("Ruta autorizada");
 assert.match(text(),/1\. CLI-200 \/ PED-200/);assert.match(text(),/PROD-1: 3 disponibles · 1 entregadas · 0 devueltas/);
 assert.ok(![...document.querySelectorAll("button")].some(b=>/Asignar|Registrar pesada|Registrar entrega|Guardar|Aceptar recepción/.test(b.textContent??"")));
 assert.equal(document.querySelector("input[type=file]"),null);assert.equal(document.querySelectorAll("input").length,0);
 mode="qa";await click("Despacho");await click("Actualizar catálogo");
 assert.match(text(),/No se pudo consultar el catálogo autorizado/);assert.doesNotMatch(text(),/Carga autorizada|PED-100/);
 mode="productive";await click("Actualizar catálogo");await click("Carga autorizada");assert.match(text(),/10 \/ 20 jabas asignadas/);
 mode="denied";await click("Actualizar catálogo");assert.doesNotMatch(text(),/Carga autorizada|10 \/ 20 jabas asignadas/);
 mode="mismatch";await click("Actualizar catálogo");await click("Carga autorizada");assert.doesNotMatch(text(),/10 \/ 20 jabas asignadas/);assert.match(text(),/Acceso o consulta no confirmados/);
 mode="productive";
 await act(async()=>{root.render(<P07ReadWorkspace sessionKey="driver-session-1" access={access} modules={p07ModulesForRole("driver")}/>);});
 assert.deepEqual(nav(),["Mi reparto T2"]);assert.doesNotMatch(text(),/Despacho|Compras y pesadas/);
 await click("Actualizar catálogo");await click("Ruta autorizada");assert.match(text(),/Paradas autorizadas/);
 await act(async()=>{root.render(<P07ReadWorkspace sessionKey="qa-viewer-session" access={access} modules={p07ModulesForRole("qa_viewer")}/>);});
 assert.deepEqual(nav(),[]);assert.doesNotMatch(text(),/Carga autorizada|Lote autorizado|Ruta autorizada/);
 console.log("P07_CONNECTED_READ_ALL_MODULES_PASS: dispatch, reception, reparto, role visibility, explicit productive scope, no writes/evidence input, denial and context mismatch fail closed");
}finally{await act(async()=>root.unmount());dom.window.close();}
