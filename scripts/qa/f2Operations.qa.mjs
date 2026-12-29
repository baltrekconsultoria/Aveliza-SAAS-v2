import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';import {createServer} from 'vite';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});for(const name of ['window','document','navigator','HTMLElement','Element','Node','Event','HTMLInputElement','HTMLSelectElement'])Object.defineProperty(globalThis,name,{value:name==='window'?dom.window:dom.window[name],configurable:true});globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
let root;
try{
 const React=await import('react'),{createRoot}=await import('react-dom/client'),{act}=React;
 const model=await server.ssrLoadModule('/src/f2Live/operationRecords.ts'),{Reception,EvaluationStock}=await server.ssrLoadModule('/src/f2Live/Reception.tsx'),{LoadClosurePanel}=await server.ssrLoadModule('/src/f2Live/LoadClosure.tsx');
 const association={version:1,driverId:'d',driverName:'Chofer',vehicleId:'t2:v',plate:'P',siteId:'s',siteCode:'QA',actorId:'u',associatedAt:'2026-12-01T00:00:00Z'};
 const persisted={loadClosures:[{code:'L',trailer:'T',captureIds:['c'],at:'2026-12-01',association,lines:[{assignmentId:'a',orderId:'o',lineId:'l',assigned:3,loaded:1,difference:-2,pending:2,reason:'faltante'}]}],issuedTickets:[{ticketId:'t',identifier:'QA-M1-1',listCode:'L1',captureIds:['c'],trailer:'T',moduleCode:'M1',siteId:'s',siteCode:'QA',actorId:'u',at:'2026-12-01'}],exitAuthorizations:[{closureCode:'L',trailer:'T',siteId:'s',actorId:'u',at:'2026-12-01'}]};
 assert.deepEqual(model.operationPayload(model.parseOperations(persisted)),persisted,'preserves historical closure, tickets and exit on reload and save');
 assert.equal(model.parseOperations({...persisted,loadClosures:[{...persisted.loadClosures[0],lines:[{...persisted.loadClosures[0].lines[0],pending:0}]}]}),null,'reject incoherent shortfall');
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
 // Traileres programados: programado y declarado vienen de T1; recepcion, jabas, guia y cierre se agregan aqui.
 const {TrailerSchedule}=await server.ssrLoadModule('/src/f2Live/TrailerSchedule.tsx');
 const T=await server.ssrLoadModule('/src/f2Live/trailerRecords.ts');
 const henP='PROD-006 · Pollo Hembra',cockP='PROD-005 · Pollo Macho';
 let supply=[{id:'l-h',routeId:'rt',route:'RT-1',supplier:'PROV',product:henP,crates:100,storedActualCrates:96,density:8,plate:'ABC-123',trailer:null},
  {id:'l-m',routeId:'rt',route:'RT-1',supplier:'PROV',product:cockP,crates:40,storedActualCrates:0,density:7,plate:'ABC-123',trailer:null},
  {id:'x',routeId:'rt2',route:'RT-2',supplier:'OTRO',product:cockP,crates:5,density:7,plate:'ZZZ-999',trailer:null},
  {id:'c',routeId:'rt3',route:'RT-3',supplier:'ANULADO',product:cockP,crates:5,density:7,plate:'NNN-000',routeStatus:'cancelled',trailer:null}];
 let events=[],cwr=false;const paint=async()=>act(async()=>root.render(React.createElement(TrailerSchedule,{rows:supply,events,actor:'u-1',closeWithoutReception:cwr,onChange:n=>{events=n;},used:(id,p)=>id==='l-h'&&p===henP?60:0})));
 const tap=async label=>{const b=[...document.querySelectorAll('button')].find(x=>(x.getAttribute('aria-label')??x.textContent)===label);assert.ok(b,label);assert.ok(!b.disabled,label);await act(async()=>b.click());await paint();};
 const trailer=route=>document.querySelector('article[aria-label^="Tráiler '+route+' "]');
 const row=(route,product)=>[...trailer(route).querySelectorAll('tbody tr')].find(tr=>tr.children[2].textContent===product);
 const cols=(route,product)=>[...row(route,product).children].slice(4,8).map(td=>td.textContent);
 await paint();
 assert.equal(trailer('RT-3'),null);assert.deepEqual(cols('RT-1','Hembra'),['100','96','—','—']);assert.deepEqual(cols('RT-1','Macho'),['40','0','—','—']);
 // Sin registro del chofer el declarado es cero, no lo programado.
 assert.deepEqual(cols('RT-2','Macho'),['5','0','—','—']);
 await tap('Registrar recepción RT-1');await set('Jabas recibidas 1','50');await set('Jabas recibidas 2','38');await tap('Guardar recepción');assert.match(text(),/ya hay 60 jabas vinculadas/);assert.equal(events.length,0);
 await set('Jabas recibidas 1','96');await set('Jabas recibidas 2','');await tap('Guardar recepción');assert.match(text(),/escriba 0 si no llegó/);
 await set('Jabas recibidas 2','38');await tap('Guardar recepción');
 assert.deepEqual(cols('RT-1','Hembra'),['100','96','96','0']);assert.deepEqual(cols('RT-1','Macho'),['40','0','38','+38']);
 await tap('Registrar recepción RT-1');await set('Jabas recibidas 1','90');await tap('Guardar recepción');assert.match(text(),/motivo de la corrección/);
 await set('Motivo de la corrección','recuento');await tap('Guardar recepción');assert.deepEqual(cols('RT-1','Hembra'),['100','96','90','−6']);assert.equal(events.length,2);
 assert.deepEqual(T.applyReceived(supply,events).filter(r=>r.routeId==='rt').map(r=>r.crates),[90,38]);
 await tap('Configurar jabas RT-1 Hembra');await set('Tipo de jaba 1','JC');await set('Cantidad del tipo 1','150');await tap('Guardar jabas');assert.match(text(),/superan las 100 jabas/);
 await set('Cantidad del tipo 1','50');await tap('+ Agregar tipo');await set('Tipo de jaba 2','M');await tap('Guardar jabas');assert.match(row('RT-1','Hembra').textContent,/JC: 50 · M: por determinar/);
 await tap('Guía RT-1');await set('Peso bruto de guía','abc');await tap('Guardar guía');assert.match(text(),/hasta tres decimales/);
 await set('Peso bruto de guía','');await set('Número de guía','G-001');await tap('Guardar guía');assert.match(trailer('RT-1').textContent,/Guía G-001 · bruto — kg · neto — kg/);
 await tap('Guía RT-1');await set('Peso bruto de guía','5200,5');await set('Peso neto de guía','4100');await tap('Guardar guía');assert.match(trailer('RT-1').textContent,/bruto 5200\.5 kg · neto 4100 kg/);
 await tap('Cerrar tráiler RT-2');assert.ok([...document.querySelectorAll('button')].find(x=>x.textContent==='Confirmar cierre').disabled);await tap('Cerrar tráiler RT-2');
 // Decisión funcional 17/12: con el indicador, se cierra sin recepción tras una advertencia; no se copia lo programado.
 cwr=true;await paint();await tap('Cerrar tráiler RT-2');assert.match(text(),/ADVERTENCIA: este tráiler no tiene recepción registrada/);
 const noReception=[...document.querySelectorAll('button')].find(x=>x.textContent==='Cerrar sin recepción');assert.ok(noReception&&!noReception.disabled);await tap('Cerrar sin recepción');
 const rt2=events.find(e=>e.type==='close'&&e.route==='RT-2');assert.ok(rt2&&rt2.lines.every(l=>l.received===null),'cierre sin recepción');assert.match(trailer('RT-2').textContent,/Cerrado/);cwr=false;await paint();
 await tap('Cerrar tráiler RT-1');await tap('Confirmar cierre');
 assert.match(trailer('RT-1').textContent,/Cerrado/);assert.equal(trailer('RT-1').querySelector('button[aria-label^="Registrar recepción"]'),null);assert.equal(trailer('RT-1').querySelector('button[aria-label^="Configurar jabas"]'),null);assert.equal(trailer('RT-1').querySelector('button[aria-label^="Guía"]'),null);
 // Cerrado: una consulta posterior de T1 no cambia lo conservado, ni aunque la ruta deje de venir.
 const stored=JSON.parse(JSON.stringify(events));
 supply=supply.map(r=>({...r,crates:1,storedActualCrates:1,supplier:'CAMBIADO'}));await paint();assert.deepEqual(cols('RT-1','Hembra'),['100','96','90','−6']);assert.match(trailer('RT-1').textContent,/PROV/);
 supply=[];await paint();assert.deepEqual(cols('RT-1','Macho'),['40','0','38','+38']);
 const late=[...stored,{type:'received',routeId:'rt',route:'RT-1',at:'z',reason:'tarde',lines:[{product:henP,crates:1}]}];
 assert.equal(T.trailerState(late,'rt').closed.lines[0].received,90);assert.equal(T.trailerState(late,'rt').received[0].crates,90);
 assert.deepEqual(T.parseTrailerEvents(stored),stored);assert.deepEqual(T.parseTrailerEvents(undefined),[]);
 for(const bad of [[{type:'received'}],[{...stored[0],lines:[{product:henP,crates:-1}]}],[{...stored[0],type:'reopen'}],{}])assert.equal(T.parseTrailerEvents(bad),null);
 await set('Estado del tráiler','open');await paint();assert.equal(trailer('RT-1'),null);await set('Estado del tráiler','closed');await paint();assert.ok(trailer('RT-1'));
 await set('Buscar placa, ruta o proveedor','zzz');assert.equal(trailer('RT-1'),null);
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
 await hit('H 8');await hit('AGREGAR A LISTA 1');assert.deepEqual(calls[0],['A1',96.8,5,6.9,{crate:'JC',bird:'H8',units:40,unitsSource:'calculated'}]);
 assert.match(document.querySelector('[aria-label="Totales lista 1"]').textContent,/96\.862\.35/);
 await act(async()=>document.querySelector('[aria-label="Lista 1"] tbody tr').click());await show();await hit('QUITAR PESADA');await set('Motivo para quitar la pesada','jaba mal contada');await hit('Confirmar');assert.deepEqual([...annulled],['c0']);
 await hit('GRABAR REGISTRO');assert.equal(closed.length,0);assert.match(text(),/No hay pesadas abiertas/);
 await hit('Captura balanza 1');await hit('4');await set('Unidades','29');await hit('AGREGAR A LISTA 1');assert.equal(calls[1][4].unitsSource,'registered');assert.equal(calls[1][4].units,29);await hit('GRABAR REGISTRO');assert.deepEqual(closed[0].captureIds,['c1']);assert.equal(closed[0].code,'TKT-20261201-01');
 console.log('F2_OPERATIONS_PASS: reception, cross-dock, transfer and warehouse shrinkage, stock, load sheet, returns and strict restore');
}finally{if(root){const React=await import('react');await React.act(async()=>root.unmount());}await server.close();dom.window.close()}
