import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {readFileSync} from 'node:fs';
import net from 'node:net';
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import dgram from 'node:dgram';
import {syncBuiltinESMExports} from 'node:module';
const dom = new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
const w=dom.window;
const attempts=[];
const block=name=>()=>{ attempts.push(name); throw Error('blocked '+name); };
globalThis.fetch=w.fetch=block('fetch');
net.Socket.prototype.connect=block('socket');
http.request=http.get=block('http');
https.request=https.get=block('https');
dns.lookup=block('dns');
dgram.Socket.prototype.send=block('udp');
syncBuiltinESMExports();
for (const key of ['XMLHttpRequest','WebSocket','EventSource']) globalThis[key]=w[key]=class { constructor(){block(key)()} };
for (const key of ['localStorage','sessionStorage','indexedDB']) Object.defineProperty(w,key,{get:block(key),configurable:true});
Object.defineProperty(w.navigator,'serviceWorker',{get:block('serviceWorker'),configurable:true});

for (const k of ['window','document','navigator','HTMLElement','Element','Node']) Object.defineProperty(globalThis,k,{value:dom.window[k],configurable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'); const {act}=React; const {createRoot}=await import('react-dom/client');
const {WarehouseT2ScheduledPurchasesQa}=await import('./WarehouseT2ScheduledPurchasesQa.tsx');
const {BALANCE_RECORDS}=await import('./warehouseT2BalanceFixtures.qa.ts');
const {QaBuildBanner,WarehouseT2StandaloneQaApp}=await import('../../qaDemo/WarehouseT2StandaloneQaApp.tsx');
const root=createRoot(document.getElementById('root'));

const byLabel = label => [...document.querySelectorAll('[aria-label]')].find(el => el.getAttribute('aria-label') === label) ?? null;
const form = () => document.querySelector('form[aria-labelledby="purchase-reception-title"]');
const row = id => [...document.querySelectorAll('[aria-label="Compras programadas QA"] tbody tr')].find(tr => tr.cells[0].textContent === id);
const named = (text, scope = document) => [...scope.querySelectorAll('button')].find(button => button.textContent.trim() === text);
const click = async el => { assert(el); await act(async()=>el.click()); };
const field = async (label,value) => {
 const el=byLabel(label); assert(el,label);
 const select=el.tagName==='SELECT';
 const prototype=select?w.HTMLSelectElement.prototype:w.HTMLInputElement.prototype;
 await act(async()=>{
  Object.getOwnPropertyDescriptor(prototype,'value').set.call(el,value);
  el.dispatchEvent(new w.Event(select?'change':'input',{bubbles:true}));
 });
};
try {
 const metadata=process.argv.includes('--artifact') ? JSON.parse(readFileSync('dist-qa-standalone/build-info.json','utf8')) : {commit:'123456789abc',builtAt:'2026-11-17T12:00:00.000Z',buildId:'test-build-id',dirty:false};
 if(process.argv.includes('--artifact')) assert.equal(metadata.dirty,false);
 await act(async()=>root.render(React.createElement(QaBuildBanner,{metadata})));
 for(const s of ['Aveliza · Fase 2 · R7 QA','DATOS SINTÉTICOS',metadata.commit,metadata.builtAt,metadata.buildId,'RELEASE QA']) assert(document.body.textContent.includes(s));
 assert(!document.body.textContent.includes('CAMBIOS LOCALES'));
 await act(async()=>root.render(React.createElement(QaBuildBanner,{metadata:{...metadata,dirty:true}})));
 assert.match(document.body.textContent,/DEV \/ CAMBIOS LOCALES/);
 await act(async()=>root.render(React.createElement(QaBuildBanner)));
 assert.match(document.body.textContent,/procedencia no compilada/);
 await act(async()=>root.render(React.createElement(WarehouseT2ScheduledPurchasesQa)));
 const rows=[...document.querySelectorAll('tbody tr')]; const expected=BALANCE_RECORDS.filter(x=>x.kind==='programado');
 assert.deepEqual(rows.map(r=>r.cells[0].textContent),expected.map(x=>x.id));
 const {BALANCE_MAPPINGS}=await import('./warehouseT2BalanceFixtures.qa.ts');
 for(const [i,record] of expected.entries()){const cells=rows[i].cells;assert.equal(cells[1].textContent,BALANCE_MAPPINGS.find(x=>x.ref===record.supplierRef).label);assert.equal(cells[2].textContent,`${record.branch} / ${record.module}`);assert.equal(cells[3].textContent,record.product);assert.equal(cells[4].textContent,record.sex);assert.equal(cells[5].textContent,String(record.quantity));assert.equal(cells[6].textContent,record.unit);assert.equal(cells[8].textContent,record.provenance)}
 assert(!document.querySelector('table').textContent.match(/camión|placa|chofer|ingreso confirmado/i));
 for(const record of BALANCE_RECORDS.filter(x=>x.kind!=='programado')) assert(!rows.some(row=>row.cells[0].textContent===record.id));
 const base=expected[0]; const cases=[{...base,id:'zero',quantity:0},{...base,id:'null',quantity:null},{...base,id:'missing',quantity:undefined,unit:undefined},{...base,id:'invalid',quantity:NaN},{...base,id:'birds',quantity:13,unit:'UND'}];
 await act(async()=>root.render(React.createElement(WarehouseT2ScheduledPurchasesQa,{records:cases})));
 const byId=Object.fromEntries([...document.querySelectorAll('tbody tr')].map(r=>[r.cells[0].textContent,r]));
 assert.equal(byId.zero.cells[5].textContent,'0'); for(const id of ['null','missing','invalid']) assert.equal(byId[id].cells[5].textContent,'No acreditado');
 assert.match(byId.missing.textContent,/Unidad no acreditada/); assert.match(byId.invalid.textContent,/Cantidad ausente o inválida/);
 assert.equal(byId.birds.cells[5].textContent,'13');assert.equal(byId.birds.cells[6].textContent,'UND');assert.equal(byId.birds.cells[7].textContent,'No acreditada');
 assert(!document.querySelector('table').textContent.match(/total|suma/i));
 console.log('CV-01, CV-08, CV-09 mounted cases PASS');
 const reset = await import('./warehouseT2PurchaseReceptionQa.ts');
 const draft = reset.createPurchaseReceptionDraft(base);
 const products = reset.purchaseReceptionProducts(BALANCE_RECORDS);
 for(const value of ['NaN','Infinity','9007199254740992','-1','1.5','2.0']) {
  assert.equal(reset.validatePurchaseReceptionDraft(base,{...draft,crates:value},products).ok,false,value);
 }
 assert.equal(reset.validatePurchaseReceptionDraft(base,{...draft,crates:'9007199254740991'},products).ok,true);
 assert.equal(reset.validatePurchaseReceptionDraft(base,{...draft,product:'Producto supuesto'},products).ok,false);
 assert.equal(reset.validatePurchaseReceptionDraft(base,{...draft,sex:'Dimensión supuesta'},products).ok,false);
 for(const value of ['NaN','Infinity','0','-1','0xF']) {
  assert.equal(reset.validatePurchaseReceptionDraft(base,{...draft,density:value},products).ok,false,value);
 }
 assert.equal(reset.validatePurchaseReceptionDraft(cases[4],{...draft,crates:'13'},products).ok,false);
 const original = structuredClone(BALANCE_RECORDS);
 let saved;
 function FixturePurchases() {
  const [corrections, setCorrections] = React.useState(new Map());
  saved = corrections;
  return React.createElement(WarehouseT2ScheduledPurchasesQa,{
   records:cases,corrections,onCorrection:(id,correction)=>setCorrections(current=>reset.updatePurchaseReceptionCorrection(current,id,correction)),
  });
 }
 await act(async()=>root.render(React.createElement(FixturePurchases)));
 await click(byLabel('Editar compra birds'));
 assert.match(form().textContent,/13 UND/);
 assert.match(form().textContent,/Cantidad en UND de solo lectura/);
 assert.equal(byLabel('Cantidad de jabas'),null);
 await field('Producto','Pollo Hembra');
 await click(named('Guardar',form()));
 assert.equal(saved.get('birds').crates,null);
 assert.match(row('birds').cells[5].textContent,/13/);
 assert.equal(row('birds').cells[6].textContent,'UND');
 await click(byLabel('Editar compra missing'));
 assert.equal(byLabel('Cantidad de jabas'),null);
 assert.match(form().textContent,/Falta acreditar la unidad/i);
 await click(named('Cancelar',form()));
 console.log('RECEPTION-QA: validated safe numeric input and protected UND/unknown units PASS');

 await act(async()=>root.render(React.createElement(WarehouseT2StandaloneQaApp)));
 await click(named('Compras y Balance QA'));
 const sections = [...document.querySelector('#warehouse-t2-demo-sources-view').firstElementChild.children];
 assert.equal(sections[0].getAttribute('aria-label'),'Rutas sintéticas QA');
 assert.equal(sections[1].querySelector('summary').textContent,'Agrupaciones sintéticas anteriores');
 assert.equal(sections[2].querySelector('summary').textContent,'Editor de recepción QA anterior');
 assert.equal(sections[3].getAttribute('aria-label'),'Registro multijaba QA');
 assert.deepEqual(sections.slice(4).map(el=>el.querySelector('summary').textContent),['Balance Ventas-Compras QA','Pedidos de Venta QA']);
 assert(sections.filter(el=>el.tagName==='DETAILS').every(el=>!el.open));
 await click(sections[2].querySelector('summary'));assert(sections[2].open);
 await click(sections[4].querySelector('summary'));assert(sections[4].open);
 const balanceText=()=>document.querySelector('[aria-label^="Balance Ventas"]').textContent;
 const before=balanceText();
 assert.match(before,/Pedidos: 15 · Compra programada: 18 · Ingreso físico confirmado: 14 · Stock anterior: 2/);
 assert.equal(row('a3').cells[7].textContent,'No acreditada');
 await click(byLabel('Editar compra a3'));
 assert.equal(byLabel('Densidad observada (aves por jaba)').value,'');
 assert.match(form().textContent,/Programado · Pollo QA/);
 assert.match(form().textContent,/Programado · 18/);
 assert([...byLabel('Producto').options].some(x=>x.value==='Pollo Macho'));
 await field('Producto','Pollo Hembra');
 assert.equal(byLabel('Dimensión').value,'Macho');
 await field('Dimensión','Hembra');
 await field('Cantidad de jabas','21');
 await field('Densidad observada (aves por jaba)','10,5');
 await click(named('Guardar',form()));
 assert.equal(form(),null);
 assert.equal(document.activeElement,byLabel('Editar compra a3'));
 assert.match(row('a3').cells[3].textContent,/Pollo QA.*Recepción QA · Pollo Hembra/);
 assert.match(row('a3').cells[4].textContent,/Macho.*Recepción QA · Hembra/);
 assert.match(row('a3').cells[5].textContent,/18.*Recepción QA · 21 jabas/);
 assert.match(row('a3').cells[7].textContent,/No acreditada.*Recepción QA · 10.5 aves\/jaba/);
 assert.equal(balanceText(),before);
 assert.deepEqual(BALANCE_RECORDS,original);
 console.log('RECEPTION-QA: 4 editable fields, original records and balance separation PASS');

 await click(byLabel('Editar compra a3'));
 for(const value of ['2.5','-1','9007199254740992']) {
  await field('Cantidad de jabas',value);
  await click(named('Guardar',form()));
  assert.match(form().querySelector('[role=alert]').textContent,/número entero/);
  assert.match(row('a3').cells[5].textContent,/21 jabas/);
 }
 await click(named('Cancelar',form()));
 assert.equal(form(),null);
 assert.match(row('a3').cells[5].textContent,/21 jabas/);
 await click(byLabel('Editar compra a3'));
 await field('Cantidad de jabas','0');
 await click(named('Guardar',form()));
 assert.match(row('a3').cells[5].textContent,/18.*Recepción QA · 0 jabas/);
 await click(named('Hoja de despacho QA'));
 await click(named('Compras y Balance QA'));
 assert.match(row('a3').textContent,/Corregida QA/);
 assert.match(row('a3').cells[5].textContent,/0 jabas/);
 await click(byLabel('Editar compra a3'));
 await click(named('Restaurar original',form()));
 assert.equal(form(),null);
 assert.equal(row('a3').cells[5].textContent,'18');
 assert.equal(row('a3').cells[7].textContent,'No acreditada');
 assert.doesNotMatch(row('a3').textContent,/Corregida QA/);
 await click(document.querySelector('[aria-label^="Balance Ventas"]').closest('details').querySelector('summary'));
 await field('Sucursal balance QA','BAMBUES');
 assert.match(balanceText(),/Pedidos: 4/);
 await click(byLabel('Editar compra a3'));
 await field('Cantidad de jabas','2');
 await click(named('Guardar',form()));
 await act(async()=>root.render(null));
 await act(async()=>root.render(React.createElement(WarehouseT2StandaloneQaApp)));
 await click(named('Compras y Balance QA'));
 assert.equal(row('a3').cells[5].textContent,'18');
 assert.deepEqual(BALANCE_RECORDS,original);
 assert.deepEqual(attempts,[]);
 console.log('RECEPTION-QA: rejection, cancellation, zero, tab navigation, restoration, fresh mount and isolation PASS');

} finally {await act(async()=>root.unmount());w.close()}
