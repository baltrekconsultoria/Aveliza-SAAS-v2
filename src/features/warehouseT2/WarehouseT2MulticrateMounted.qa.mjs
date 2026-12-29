import assert from "node:assert/strict";
import net from "node:net";import http from "node:http";import https from "node:https";import dns from "node:dns";import dgram from "node:dgram";import {syncBuiltinESMExports} from "node:module";import {JSDOM} from "jsdom";
const dom=new JSDOM("<div id='root'></div>",{url:"http://localhost/"});
for(const k of ["window","document","navigator","HTMLElement","Element","Node","Event","MouseEvent"])Object.defineProperty(globalThis,k,{value:dom.window[k],configurable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;const attempts=[];const block=n=>()=>{attempts.push(n);throw Error("blocked")};
globalThis.fetch=dom.window.fetch=block("fetch");net.Socket.prototype.connect=block("socket");http.request=block("http");http.get=block("http");https.request=block("https");https.get=block("https");dns.lookup=block("dns");dgram.Socket.prototype.send=block("udp");syncBuiltinESMExports();
for(const k of ["XMLHttpRequest","WebSocket","EventSource"])globalThis[k]=dom.window[k]=class{constructor(){block(k)()}};
for(const k of ["localStorage","sessionStorage","indexedDB"])Object.defineProperty(dom.window,k,{get:block(k),configurable:true});
const React=await import("react");const {act}=React;const {createRoot}=await import("react-dom/client");const {WarehouseT2DemoSourcesView}=await import("./WarehouseT2DemoSourcesView.tsx");const {AuthContext}=await import("../auth/AuthContext.ts");const {DEMO_PURCHASES}=await import("./warehouseT2DemoSourcesFixtures.qa.ts");
const root=createRoot(document.getElementById("root"));const before=JSON.stringify(DEMO_PURCHASES);
const click=async text=>{const x=[...document.querySelectorAll("button")].find(x=>x.textContent.trim()===text);assert(x,text);await act(async()=>x.dispatchEvent(new MouseEvent("click",{bubbles:true})))};
const change=async (label,value)=>{const x=document.querySelector('[aria-label="'+label+'"]');assert(x,label);const setter=Object.getOwnPropertyDescriptor(x.tagName==="SELECT"?dom.window.HTMLSelectElement.prototype:dom.window.HTMLInputElement.prototype,"value").set;await act(async()=>{setter.call(x,value);x.dispatchEvent(new Event(x.tagName==="SELECT"?"change":"input",{bubbles:true}))})};
let listCalls=0;const repo={list:async()=>{listCalls++;return DEMO_PURCHASES},detail:async()=>DEMO_PURCHASES[0]};
const auth={loading:false,status:"authenticated",mode:"supabase",session:{},profile:{isActive:true},user:{id:"qa",role:"administrator"}};
try{
 await act(async()=>root.render(React.createElement(AuthContext.Provider,{value:auth},React.createElement(WarehouseT2DemoSourcesView,{purchaseT1Repository:repo}))));
 const scope=()=>document.querySelector('[aria-label="Registro multijaba QA"]');assert(scope());assert.match(scope().textContent,/Total definitivo: Pendiente/);assert.match(scope().textContent,/Cantidad ausente/);
 await click('Añadir tipo');await change('Tipo nuevo-1','Tipo QA distinto');await change('Cantidad nuevo-1','5');await change('Cantidad a','41');await change('Cantidad b','0');assert.match(scope().textContent,/Total definitivo: 46/);assert.match(scope().textContent,/Cero explícito/);
 await change('Vehículo y viaje QA','viaje-qa-2');assert.equal(document.querySelector('[aria-label="Cantidad a"]').value,'');await change('Cantidad a','7');assert.match(scope().textContent,/Total definitivo: 7/);
 await change('Vehículo y viaje QA','viaje-qa-1');assert.equal(document.querySelector('[aria-label="Cantidad a"]').value,'41');assert.equal(document.querySelector('[aria-label="Cantidad nuevo-1"]').value,'5');assert.match(scope().textContent,/Total definitivo: 46/);
 await click('Guardar borrador QA');await change('Cantidad a','42');await change('Motivo de corrección','Recuento QA');await click('Guardar borrador QA');assert.match(scope().textContent,/Versión 2 · Reemplaza 1/);assert.equal([...scope().querySelectorAll('button')].find(x=>x.textContent.includes('Cerrar recepción')).disabled,true);
 const added=document.querySelector('[aria-label="Tipo nuevo-1"]').closest('div');await act(async()=>[...added.querySelectorAll('button')].find(x=>x.textContent==='Retirar').click());assert(!document.querySelector('[aria-label="Cantidad nuevo-1"]'));assert.equal(JSON.stringify(DEMO_PURCHASES),before);
 assert.equal(listCalls,0);assert.deepEqual(attempts,[]);await click('Consultar Compras T1');assert.equal(listCalls,1);assert(!scope());assert.match(document.body.textContent,/Simulación multijaba QA deshabilitada/);assert.equal(JSON.stringify(DEMO_PURCHASES),before);assert.deepEqual(attempts,[]);console.log('MJ-12: multijaba por viaje y separación de fuentes PASS');
} finally {await act(async()=>root.unmount());dom.window.close()}
