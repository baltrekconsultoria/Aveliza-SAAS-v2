import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {readFileSync} from 'node:fs';
const dom = new JSDOM('<div id="root"></div>');
for (const k of ['window','document','navigator','HTMLElement','Element','Node']) Object.defineProperty(globalThis,k,{value:dom.window[k],configurable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'); const {act}=React; const {createRoot}=await import('react-dom/client');
const {WarehouseT2ScheduledPurchasesQa}=await import('./WarehouseT2ScheduledPurchasesQa.tsx');
const {BALANCE_RECORDS}=await import('./warehouseT2BalanceFixtures.qa.ts');
const {QaBuildBanner}=await import('../../qaDemo/WarehouseT2StandaloneQaApp.tsx');
const root=createRoot(document.getElementById('root'));
try {
 const metadata=process.argv.includes('--artifact') ? JSON.parse(readFileSync('dist-qa-standalone/build-info.json','utf8')) : {commit:'123456789abc',builtAt:'2026-11-17T12:00:00.000Z',buildId:'test-build-id',dirty:false};
 if(process.argv.includes('--artifact')) assert.equal(metadata.dirty,false);
 await act(async()=>root.render(React.createElement(QaBuildBanner,{metadata})));
 for(const s of ['Aveliza · Fase 2 · R3 QA','DATOS SINTÉTICOS',metadata.commit,metadata.builtAt,metadata.buildId,'RELEASE QA']) assert(document.body.textContent.includes(s));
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
} finally {await act(async()=>root.unmount())}
