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
 assert.match(document.body.textContent,/Registro de ingreso de demostración. Los cambios no se guardan/);assert.match(document.body.textContent,/Suma ilustrativa QA: 75 jabas/);
 await click("Añadir otro tipo");assert(document.querySelector('[aria-label="Tipo nuevo-qa-1"]'));await change("Tipo nuevo-qa-1","Tipo QA distinto");await change("Cantidad nuevo-qa-1","5");assert.match(document.body.textContent,/Suma ilustrativa QA: 80 jabas/);
 await change("Cantidad registro-a","41");assert.equal(document.querySelector('[aria-label="Cantidad registro-b"]').value,"25");assert.match(document.body.textContent,/Original QA: 40/);
 await change("Ingreso QA","ingreso-qa-002");assert.match(document.body.textContent,/Tipo de jaba duplicado/);assert.equal(document.querySelector('[aria-label="Cantidad registro-a"]').value,"0");await change("Ingreso QA","ingreso-qa-001");assert.equal(document.querySelector('[aria-label="Cantidad registro-a"]').value,"41");assert.equal(document.querySelector('[aria-label="Cantidad nuevo-qa-1"]').value,"5");
 await click("purchase-line-01");await click("purchase-line-02");assert.equal(document.querySelector('[aria-label="Cantidad registro-a"]').value,"41");await click("Retirar nuevo-qa-1");assert(!document.querySelector('[aria-label="Cantidad nuevo-qa-1"]'));assert.equal(JSON.stringify(DEMO_PURCHASES),before);
 assert.equal(listCalls,0);assert.deepEqual(attempts,[]);
 await click("Consultar Compras T1");assert.equal(listCalls,1);assert(!document.querySelector('[aria-label="Registro multijaba QA"]'));assert.match(document.body.textContent,/Simulación multijaba QA deshabilitada/);assert.deepEqual(attempts,[]);console.log("MJ-12 PASS");
} finally {await act(async()=>root.unmount())}
