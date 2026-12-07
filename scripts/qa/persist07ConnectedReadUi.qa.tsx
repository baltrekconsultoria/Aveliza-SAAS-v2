import assert from "node:assert/strict";
import {JSDOM} from "jsdom";
import type {P07ReadAccess} from "../../src/features/warehouseT2/P07ReadWorkspace";
import type {P07ContextPage,P07Module} from "../../src/features/warehouseT2/persist07ContextCatalog";
import {createP07RpcTransport,P07_PROJECT} from "../../src/features/warehouseT2/persist07RpcTransport";
const dom=new JSDOM("<div id='root'></div>",{url:"http://localhost/"});
for(const name of ["window","document","navigator","HTMLElement","Element","Node","Event","MouseEvent"] as const)Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
(globalThis as Record<string,unknown>).IS_REACT_ACT_ENVIRONMENT=true;
const React=await import("react"),{createRoot}=await import("react-dom/client"),{P07ReadWorkspace}=await import("../../src/features/warehouseT2/P07ReadWorkspace");
const {act}=React;
const id=(n:number)=>"b0723000-0000-4000-8000-"+String(n).padStart(12,"0");
const actor=id(1),context=id(2),key=id(3);
const raw={ok:true,operation:"SNAPSHOT",request_key:key,load_id:context,version:0,capacity_revision:"CAP-1",capacity:10,used:0,state:"PLANNING",can_assign:false,can_cancel:false,offers:[],assignments:[]};
let response:unknown=raw;
const send=createP07RpcTransport({enabled:true,projectUrl:P07_PROJECT,publishableKey:"sb_publishable_fixture",actor,module:"DISPATCH",context,expectedScope:"PRODUCTIVE",session:async()=>({actor,token:"fixture.jwt.signature"}),fetcher:async()=>new Response(JSON.stringify(response),{status:200})});
const wire={module:"DISPATCH" as const,operation:"SNAPSHOT" as const,request_key:key,payload:{load_id:context}};
assert.equal((await send(wire)).status,503);
response={...raw,scope:"SYNTHETIC_QA"};assert.equal((await send(wire)).status,503);
response={...raw,scope:"PRODUCTIVE"};assert.equal((await send(wire)).status,200);
let mode:"productive"|"qa"|"denied"="productive",calls=0,reads=0,delayed:((page:P07ContextPage)=>void)|null=null;
const page=(module:P07Module,scope:"PRODUCTIVE"|"SYNTHETIC_QA"="PRODUCTIVE"):P07ContextPage=>({module,scope,items:[{id:context,label:"Carga autorizada 01",scope}],next_cursor:null});
const access:P07ReadAccess={
 catalog:async(module)=>{calls++;if(mode==="denied")throw Error("denied");return page(module,mode==="qa"?"SYNTHETIC_QA":"PRODUCTIVE");},
 snapshot:async(module,selected)=>{reads++;assert.equal(module,"DISPATCH");assert.equal(selected,context);return {...raw,load_id:context,state:"PLANNING" as const};}
};
const root=createRoot(document.getElementById("root")!);
const click=async(label:string)=>{const b=[...document.querySelectorAll("button")].find(x=>x.textContent===label);assert.ok(b,label);assert.equal(b.disabled,false);await act(async()=>{b.click();});};
const txt=()=>document.body.textContent??"";
try{
 await act(async()=>{root.render(<P07ReadWorkspace access={access} modules={["DISPATCH","RECEPTION","REPARTO"]}/>);});
 assert.equal(calls,0);assert.equal(reads,0);
 await click("Actualizar catálogo");assert.match(txt(),/Carga autorizada 01/);
 await click("Carga autorizada 01");assert.match(txt(),/0 \/ 10 jabas asignadas/);assert.equal(reads,1);
 assert.ok(![...document.querySelectorAll("button")].some(b=>/Asignar|Registrar pesada|Registrar entrega|Guardar/.test(b.textContent??"")));
 mode="qa";await click("Actualizar catálogo");assert.doesNotMatch(txt(),/Carga autorizada 01|jabas asignadas/);assert.match(txt(),/No se pudo consultar/);
 mode="denied";await click("Actualizar catálogo");assert.doesNotMatch(txt(),/Carga autorizada 01/);
 const stale:P07ReadAccess={...access,catalog:module=>new Promise(resolve=>{delayed=resolve;assert.equal(module,"DISPATCH");})};
 await act(async()=>{root.render(<P07ReadWorkspace sessionKey="new-session" access={stale} modules={["DISPATCH","REPARTO"]}/>);});
 await click("Actualizar catálogo");assert.ok(delayed);
 await click("Mi reparto T2");
 await act(async()=>{delayed?.(page("DISPATCH"));});
 assert.doesNotMatch(txt(),/Carga autorizada 01/);
 assert.equal(document.querySelector('button[aria-pressed="true"]')?.textContent,"Mi reparto T2");
 console.log("P07_CONNECTED_READ_UI_PASS: explicit productive scope, mounted catalog/snapshot, no mutations, denial clears data and late response discarded");
}finally{await act(async()=>root.unmount());dom.window.close();}
