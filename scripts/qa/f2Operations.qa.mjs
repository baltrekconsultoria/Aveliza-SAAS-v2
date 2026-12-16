import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';import {createServer} from 'vite';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});for(const name of ['window','document','navigator','HTMLElement','Element','Node','Event','HTMLInputElement','HTMLSelectElement'])Object.defineProperty(globalThis,name,{value:name==='window'?dom.window:dom.window[name],configurable:true});globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
let root;
try{
 const React=await import('react'),{createRoot}=await import('react-dom/client'),{act}=React;
 const model=await server.ssrLoadModule('/src/f2Live/operationRecords.ts'),{Reception,EvaluationStock}=await server.ssrLoadModule('/src/f2Live/Reception.tsx'),{LoadClosurePanel}=await server.ssrLoadModule('/src/f2Live/LoadClosure.tsx');
 let records=model.emptyOperations();
 const rows=[{id:'row-1',routeId:'route-1',route:'R-QA',supplier:'PROV',product:'POLLO',crates:10,density:8}],cross=[{routeId:'route-1',rowId:'row-1',crates:1,net:20}];
 const captures=[{id:'c1',assignmentId:'a',trailer:'CAMION',customer:'CLIENTE',assignmentLabel:'PED · POLLO',crate:'JA',crates:3,tarePerCrate:6.2,gross:80,net:61.4}];
 root=createRoot(document.getElementById('root'));
 const render=async()=>act(async()=>root.render(React.createElement('div',null,
  React.createElement(Reception,{rows,records,cross,onChange:next=>{records=next;}}),
  React.createElement(EvaluationStock,{records,onChange:next=>{records=next;}}),
  React.createElement(LoadClosurePanel,{day:'2026-12-01',trailers:['CAMION'],captures,pending:()=>2,supplyOf:()=>({supplier:'PROV',product:'POLLO'}),records,onChange:next=>{records=next;}}))));
 const text=()=>document.body.textContent;
 const set=async(label,value)=>{const el=document.querySelector('[aria-label="'+label+'"]');assert.ok(el,label);await act(async()=>{Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,value);el.dispatchEvent(new window.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));});};
 const click=async label=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent===label);assert.ok(b,label);await act(async()=>b.click());await render();};
 await render();
 // Recepcion: el peso no se acepta sin cantidad; la tara sale del catalogo.
 await set('Línea recibida','row-1');await set('Jaba de recepción','JA');await set('Jabas recibidas','4');await set('Peso bruto recibido','100');await click('Registrar recepción');assert.equal(records.receptions.length,0);
 await set('Aves recibidas','30');await set('Aves muertas','2');await click('Registrar recepción');assert.match(text(),/con su cantidad y su peso/);
 await set('Peso de aves muertas','4');await click('Registrar recepción');assert.equal(records.receptions[0].net,75.2);assert.match(text(),/recibido 5 jabas · 95\.20 kg/);assert.match(text(),/mortandad 2 aves \(6\.25 %\)/);
 await set('Kg de guía de R-QA','100');await click('Cerrar recepción de R-QA');assert.match(text(),/merma -4\.80 kg \(-4\.80 %\)/);assert.match(text(),/anularla requiere Supervisor Logístico/);assert.doesNotMatch(text(),/Pesadas posteriores al cierre/);
 cross.push({routeId:'route-1',rowId:'row-1',crates:1,net:5});await render();assert.match(text(),/Pesadas posteriores al cierre: ahora suman 100\.20 kg/);cross.pop();await render();
 // Stock como suma de registros y merma de almacen al contar.
 await set('Existencia contada','temporal | PROV | POLLO');await set('Jabas contadas','4');await set('Aves contadas','30');await set('Kilos contados','74');await click('Registrar conteo');
 assert.deepEqual(model.stockLines(records).map(l=>[l.destination,l.kg,Number(l.shrinkKg.toFixed(2))]),[['temporal',74,-1.2]]);
 // Cierre de carga y devolucion con su propia pesada.
 await click('Cerrar carga de CAMION');assert.equal(records.loadClosures.length,0);await click('Confirmar cierre de CAMION');assert.equal(records.loadClosures[0].code,'CARGA-20261201-01');assert.match(text(),/Hoja de carga provisional/);
 await set('Pesada entregada','c1');await set('Jabas devueltas','4');await set('Aves devueltas','8');await set('Peso bruto devuelto','40');await set('Motivo de la devolución','cliente rechazó');await click('Registrar devolución');assert.match(text(),/Solo quedan 3 jabas/);
 await set('Jabas devueltas','1');await click('Registrar devolución');assert.equal(records.returns[0].net,33.8);assert.equal(model.stockLines(records).length,1);
 await click('Ingresar a Fijo');assert.deepEqual(model.stockLines(records).map(l=>l.destination).sort(),['fijo','temporal']);
 // Persistencia: estricta, sin claves vacias.
 assert.deepEqual(model.parseOperations(JSON.parse(JSON.stringify(model.operationPayload(records)))),records);assert.deepEqual(model.operationPayload(model.emptyOperations()),{});
 assert.equal(model.parseOperations({returns:[{id:'x'}]}),null);assert.deepEqual(model.parseOperations({}),model.emptyOperations());
 console.log('F2_OPERATIONS_PASS: reception, cross-dock, transfer and warehouse shrinkage, stock, load sheet, returns and strict restore');
}finally{if(root){const React=await import('react');await React.act(async()=>root.unmount());}await server.close();dom.window.close()}
