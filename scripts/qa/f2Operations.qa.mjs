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
 await set('Línea recibida','row-1|POLLO');await set('Jaba de recepción','JA');await set('Jabas recibidas','4');await set('Peso bruto recibido','100');await click('Registrar recepción');assert.equal(records.receptions.length,0);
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
 // Devolucion: saldo en el camion; la recolocacion lo descuenta; el retorno a planta se pesa e ingresa sin duplicar.
 assert.equal(model.mobileBalance(records,records.returns[0]).crates,1);
 await click('Retornar a planta');await set('Peso bruto del movimiento','40');await click('Ingresar a almacén');assert.equal(records.returnArrivals[0].net,33.8);assert.equal(model.mobileBalance(records,records.returns[0]).crates,0);
 assert.deepEqual(model.stockLines(records).map(l=>l.destination).sort(),['fijo','temporal']);
 {const base=model.emptyOperations(),back={id:'d',captureId:'c',customer:'C',supplier:'S',product:'P',crates:3,crateType:'JA',birds:24,tarePerCrate:6.2,gross:60,net:41.4,reason:'r',at:'t'};
  assert.deepEqual(model.mobileBalance({...base,returns:[back],relocations:[{id:'x',returnId:'d',customer:'Otro',crates:1,birds:8,gross:20,net:13.8,at:'t'}]},back),{crates:2,birds:16,net:27.6});
  const moved=model.stockLines({...base,returnArrivals:[],transfers:[{id:'t',supplier:'S',product:'P',crates:2,birds:10,kg:20,at:'2'}],stockCounts:[{id:'n',destination:'temporal',supplier:'S',product:'P',crates:2,birds:10,kg:20,at:'1'}]});
  assert.deepEqual(moved.map(l=>[l.destination,l.crates,l.kg]),[['temporal',0,0],['fijo',2,20]]);}
 // Persistencia: estricta, sin claves vacias.
 assert.deepEqual(model.parseOperations(JSON.parse(JSON.stringify(model.operationPayload(records)))),records);assert.deepEqual(model.operationPayload(model.emptyOperations()),{});
 assert.equal(model.parseOperations({returns:[{id:'x'}]}),null);assert.deepEqual(model.parseOperations({}),model.emptyOperations());
 // Aceptacion QA funcional: 100 jabas programadas de Hembra pasan a 80 Hembra + 20 Macho.
 const {TrailerSchedule,applyAdjustments}=await server.ssrLoadModule('/src/f2Live/LoadAdjustments.tsx');
 const supply=[{id:'l-h',routeId:'rt',route:'RT-1',supplier:'PROV',product:'PROD-006 · Pollo Hembra',crates:100,density:8,plate:'ABC-123',trailer:null},{id:'x',routeId:'rt2',route:'RT-2',supplier:'OTRO',product:'PROD-005 · Pollo Macho',crates:5,density:7,plate:'ZZZ-999',trailer:null}];
 let history=[];const paint=async()=>act(async()=>root.render(React.createElement(TrailerSchedule,{rows:supply,adjustments:history,onChange:n=>{history=n;},used:(id,p)=>id==='l-h'&&p.includes('Hembra')?60:0})));
 const tap=async label=>{const b=[...document.querySelectorAll('button')].find(x=>(x.getAttribute('aria-label')??x.textContent)===label);assert.ok(b,label);await act(async()=>b.click());await paint();};
 await paint();await tap('Ajustar carga RT-1');await set('Jabas declaradas 1','50');await set('Motivo del ajuste','en granja');await tap('Guardar ajuste');assert.match(text(),/ya hay 60 jabas vinculadas/);assert.equal(history.length,0);
 await set('Jabas declaradas 1','80');await tap('+ Agregar producto');await set('Producto declarado 2','PROD-005 · Pollo Macho');await set('Jabas declaradas 2','20');assert.match(text(),/Antes: Hembra 100 \| Ahora: Hembra 80 \+ Macho 20/);await tap('Guardar ajuste');
 assert.match(text(),/Total del tráiler: 100 programadas · 100 declaradas/);assert.match(text(),/−20/);assert.match(text(),/\+20/);
 assert.deepEqual(applyAdjustments(supply,history).filter(r=>r.id==='l-h').map(r=>[r.product.includes('Hembra'),r.crates]),[[true,80],[false,20]]);
 await tap('Configurar jabas RT-1 Hembra');await tap('+ Agregar tipo');await set('Tipo de jaba 1','JC');await set('Cantidad del tipo 1','50');await tap('+ Agregar tipo');await set('Tipo de jaba 2','M');await set('Cantidad del tipo 2','40');await tap('Guardar jabas');assert.match(text(),/superan las 80 jabas/);await set('Cantidad del tipo 2','30');await tap('Guardar jabas');assert.match(text(),/JC: 50 · M: 30/);
 await tap('Configurar jabas RT-1 Macho');await tap('+ Agregar tipo');await set('Tipo de jaba 1','JC');await tap('Guardar jabas');assert.match(text(),/JC: por determinar/);
 assert.equal(history.length,3);assert.equal(history[0].guideCrates,100);await tap('Historial RT-1');assert.match(text(),/80 Hembra/);
 await set('Buscar placa, ruta o proveedor','zzz');assert.doesNotMatch(document.querySelector('[aria-label="Tráilers programados"]').textContent,/ABC-123/);
 // Matriz: mover entre proveedores sin superar lo pedido ni cambiar el pedido.
 const {SalesDemandGrid,emptyGrid}=await server.ssrLoadModule('/src/f2Live/SalesDemandGrid.tsx');
 const line={id:'L1',product_name:'Pollo',supplier_name:'ALFA',unit:'JABAS',quantity:null,male_quantity:10,female_quantity:null,bird_type:'Pollo'};
 const orders=[{id:'o1',display_label:'P-1',customer_name:'CLIENTE UNO',sales_status:'Confirmado',lines:[line]}];
 let grid=emptyGrid();const draw=async()=>act(async()=>root.render(React.createElement(SalesDemandGrid,{orders,date:'2026-12-01',grid,onChange:n=>{grid=n;},supply:[{id:'r',route:'R',supplier:'BETA',product:'Pollo Macho',crates:6}]})));
 const put=async(label,value)=>{await set(label,value);await draw();};
 await draw();await put('CLIENTE UNO Pollo · BETA M','4');assert.match(text(),/Supera lo pedido/);assert.equal(grid.cells.length,0);
 await put('CLIENTE UNO Pollo · ALFA M','6');await put('CLIENTE UNO Pollo · BETA M','4');assert.deepEqual(grid.cells.map(c=>[c.supplier,c.amount]),[['ALFA',6],['BETA',4]]);assert.equal(line.male_quantity,10);
 assert.equal(document.querySelector('[aria-label="Diferencia BETA M"]').textContent,'2');
 await act(async()=>document.querySelector('[aria-label="Volver al pedido CLIENTE UNO"]').click());await draw();assert.equal(grid.cells.length,0);
 // Gallinas: tope en jabas sobre el total de la linea; dividir no duplica. Tarjeta por proveedor con gallinas al final.
 const {lineLimit,checkLineLimits}=await server.ssrLoadModule('/src/f2Live/lineLimits.ts');
 const {orderBreakdown}=await server.ssrLoadModule('/src/f2Live/OrderCard.tsx');
 const hen={id:'G',product_name:'Gallina Doble',supplier_name:'GAMA',unit:'UND',quantity:13,male_quantity:null,female_quantity:null,bird_type:'Gallina'};
 assert.equal(lineLimit(hen).total,3);
 // Cantidad general no se suma a M+H.
 assert.equal(lineLimit({id:'x',unit:'JABAS',quantity:5,male_quantity:3,female_quantity:2,product_name:'Pollo'}).total,5);
 const part=(id,crates)=>({id,orderId:'o',lineId:'G',crates,male:null,female:null});
 assert.equal(checkLineLimits([part('a',1),part('b',2)],()=>hen),null);assert.match(checkLineLimits([part('a',2),part('b',2)],()=>hen),/no puede superarlas/);
 const card=orderBreakdown({id:'o',lines:[hen,{id:'P',product_name:'Pollo',supplier_name:'ALFA',unit:'JABAS',quantity:null,male_quantity:4,female_quantity:6,bird_type:'Pollo'}]},emptyGrid());
 assert.equal(card.crates,13);assert.deepEqual(card.rows.map(r=>[r.name,r.values.join(' ')]),[['ALFA','M 4 H 6'],['GAMA','D 13 und']]);
 // Estacion de pesaje: capturar, agregar a lista, quitar con motivo y grabar registro.
 const {WeighingBoard}=await server.ssrLoadModule('/src/f2Live/WeighingBoard.tsx');
 const plans=[{id:'A1',customer:'CLIENTE UNO',order:'P-1',product:'Pollo Hembra',crates:20,male:0,female:20,crate:'JA',trailer:'T1'}];
 let caps=[],annulled=new Set(),closed=[],calls=[];
 const show=async()=>act(async()=>root.render(React.createElement(WeighingBoard,{day:'2026-12-01',plans,captures:caps,annulled,listed:new Set(closed.flatMap(l=>l.captureIds)),lists:closed,readings:[{scaleId:'BAL-01',weightKg:96.8,stable:true,online:true,source:'simulator',capturedAt:'x'},{scaleId:'BAL-02',weightKg:26.9,stable:false,online:true},{scaleId:'BAL-03',weightKg:0,stable:true,online:false}],simulatorOn:true,onToggleSimulator(){},
  onCapture:(id,r,crates,tare,extra)=>{calls.push([id,r.weightKg,crates,tare,extra]);caps=[...caps,{id:'c'+caps.length,assignmentId:id,customer:'CLIENTE UNO',crates,gross:r.weightKg,net:r.weightKg-crates*tare,tarePerCrate:tare,...extra}];return null;},
  canAnnul:true,onAnnul:id=>{annulled=new Set([...annulled,id]);},onCloseList:l=>{closed=[...closed,l];},supply:[{id:'r',route:'R',supplier:'ALFA',product:'Pollo Hembra',crates:20,density:8,plate:'ABC-123'}],adjustments:[],origins:[],originId:'',onOrigin(){},selectedPlan:'A1',onSelectPlan(){},onExit(){},ranges:{},onRanges(){}})));
 const hit=async name=>{const b=[...document.querySelectorAll('button')].find(x=>(x.getAttribute('aria-label')??x.textContent)===name);assert.ok(b,name);assert.ok(!b.disabled,name);await act(async()=>b.click());await show();};
 await show();assert.equal(document.querySelectorAll('[aria-label^="Lista "]').length,7);assert.equal(document.querySelectorAll('[aria-label^="Captura balanza"]').length,3);
 assert.ok(document.querySelector('[aria-label="Captura balanza 2"]').disabled);assert.ok(document.querySelector('[aria-label="Jaba JR"]').disabled);
 await hit('AGREGAR A LISTA 1');assert.match(text(),/Capture primero/);
 await hit('Captura balanza 1');await hit('5');await hit('Jaba JC');await hit('M 7');await hit('AGREGAR A LISTA 1');assert.match(text(),/no corresponde al sexo/);assert.equal(calls.length,0);
 await hit('H 8');await hit('AGREGAR A LISTA 1');assert.deepEqual(calls[0],['A1',96.8,5,6.9,{crate:'JC',bird:'H8',units:40}]);
 assert.match(document.querySelector('[aria-label="Totales lista 1"]').textContent,/96\.862\.35/);
 await act(async()=>document.querySelector('[aria-label="Lista 1"] tbody tr').click());await show();await hit('QUITAR PESADA');await set('Motivo para quitar la pesada','jaba mal contada');await hit('Confirmar');assert.deepEqual([...annulled],['c0']);
 await hit('GRABAR REGISTRO');assert.equal(closed.length,0);assert.match(text(),/No hay pesadas abiertas/);
 await hit('Captura balanza 1');await hit('4');await hit('AGREGAR A LISTA 1');await hit('GRABAR REGISTRO');assert.deepEqual(closed[0].captureIds,['c1']);assert.equal(closed[0].code,'TKT-20261201-01');
 console.log('F2_OPERATIONS_PASS: reception, cross-dock, transfer and warehouse shrinkage, stock, load sheet, returns and strict restore');
}finally{if(root){const React=await import('react');await React.act(async()=>root.unmount());}await server.close();dom.window.close()}
