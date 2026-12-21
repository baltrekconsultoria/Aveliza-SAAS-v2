// AVZ-DES-01: estado de despacho por camion derivado de pesadas, tickets y cierre de carga. La autorizacion de salida es solo una simulacion.
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost/'});
for(const key of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent'])Object.defineProperty(globalThis,key,{value:dom.window[key],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'),{createRoot}=await import('react-dom/client');
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
const {truckDeparture,departureQuestions}=await server.ssrLoadModule('/src/f2Live/departureModel.ts');
const {DepartureStatusPanel}=await server.ssrLoadModule('/src/f2Live/DepartureStatus.tsx');
const {act}=React,root=createRoot(document.getElementById('root'));
const cap=(id,customer,trailer,crates=5)=>({id,assignmentId:'p'+id,orderId:'o',lineId:'l',assignmentLabel:'Pedido · POLLO',customer,trailer,crate:'JA',crates,tarePerCrate:1.5,gross:50,net:42,scaleId:'B1',capturedAt:'2026-12-01T13:00:00.000Z',source:'simulator'});
const captures=[cap('c1','CLIENTE A','T1'),cap('c2','CLIENTE A','T1'),cap('c3','CLIENTE B','T1'),cap('c4','CLIENTE C','T2'),cap('c5','CLIENTE D','T3')];
const lists=[{code:'TKT-1',customer:'CLIENTE A',captureIds:['c1','c2'],closedAt:'2026-12-01T14:00:00.000Z'}];
// Modelo: cada acto es distinto y las condiciones salen de los datos.
let d=truckDeparture('T1',captures,lists,[],10);
assert.equal(d.stage,'pesando');assert.equal(d.ready,false);assert.deepEqual(d.tickets,['TKT-1']);assert.equal(d.openWeighings,1);
assert.deepEqual(d.customers.map(c=>[c.customer,c.tickets.length,c.openWeighings]),[['CLIENTE A',1,0],['CLIENTE B',0,1]]);
assert.ok(d.blockers.some(b=>/10 jabas por pesar/.test(b))&&d.blockers.some(b=>/sin ticket/.test(b))&&d.blockers.some(b=>/no está cerrada/.test(b)));
assert.equal(truckDeparture('T1',captures,lists,[],0).stage,'pesadas_sin_ticket');
const all=[...lists,{code:'TKT-2',customer:'CLIENTE B',captureIds:['c3'],closedAt:'2026-12-01T14:05:00.000Z'}];
d=truckDeparture('T1',captures,all,[],0);assert.equal(d.stage,'lista_para_cerrar_carga');assert.deepEqual(d.blockers,['La carga del camión no está cerrada.']);
d=truckDeparture('T1',captures,all,[{code:'CARGA-1',trailer:'T1',captureIds:['c1','c2','c3'],at:'2026-12-01T14:10:00.000Z'}],0);
assert.equal(d.stage,'carga_cerrada');assert.equal(d.ready,true);assert.deepEqual(d.blockers,[]);
// Cerrar la carga sin tickets o con jabas pendientes no habilita la autorización.
d=truckDeparture('T2',captures,lists,[{code:'CARGA-2',trailer:'T2',captureIds:['c4'],at:'x'}],0);assert.equal(d.stage,'carga_cerrada');assert.equal(d.ready,false);assert.match(d.blockers.join(' '),/sin ticket/);
assert.equal(truckDeparture('T9',captures,lists,[],0).stage,'sin_pesadas');
assert.ok(departureQuestions.length>=6);

// Vista: la acción real siempre deshabilitada; la simulación solo con condiciones cumplidas y sin guardar nada.
const loads=[{code:'CARGA-1',trailer:'T1',captureIds:['c1','c2','c3'],at:'2026-12-01T14:10:00.000Z'}];
const props={day:'2026-12-01',trailers:['T1','T2','T3','T9'],captures,lists:all,loads,pending:t=>t==='T3'?4:0};
await act(async()=>root.render(React.createElement(DepartureStatusPanel,props)));
const text=()=>document.body.textContent;
assert.match(text(),/Estado de despacho por camión · 3 camión\(es\) · 1 en condiciones de pedir autorización/);
assert.match(text(),/Cierre de lista por cliente[\s\S]*Cierre de carga por camión[\s\S]*Autorización de salida/);
assert.equal(document.querySelector('[data-f2-departure-truck="T9"]'),null);
const authorize=[...document.querySelectorAll('button')].filter(b=>b.textContent==='Autorizar salida');
assert.equal(authorize.length,3);assert.ok(authorize.every(b=>b.disabled&&b.getAttribute('aria-disabled')==='true'));
assert.match(document.querySelector('[data-f2-departure-truck="T3"]').textContent,/Quedan 4 jabas por pesar/);
const sims=[...document.querySelectorAll('button')].filter(b=>/simulación/.test(b.textContent));
assert.deepEqual(sims.map(b=>b.disabled),[false,true,true]);
assert.equal(document.querySelector('[data-f2-departure-preview]'),null);
await act(async()=>sims[0].click());
const preview=document.querySelector('[data-f2-departure-preview]');
assert.match(preview.textContent,/SIMULACIÓN · no se guarda/);assert.match(preview.textContent,/Pesador/);assert.match(preview.textContent,/CARGA-1/);
assert.match(text(),/Condiciones por confirmar con Roberto/);assert.match(text(),/T2_PESADOR/);assert.match(text(),/no se crean roles nuevos/);
assert.doesNotMatch(text(),/Supervisor Logístico autoriza/);
await act(async()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Ocultar simulación').click());
assert.equal(document.querySelector('[data-f2-departure-preview]'),null);
await server.close();
console.log('F2_DEPARTURE_STATUS_PASS: three distinct acts, per-truck status derived from records, authorization disabled, simulation only');
