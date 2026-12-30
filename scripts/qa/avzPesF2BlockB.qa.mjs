// PES-F2 bloque B: agrupación por camión y origen, captura manual, densidades, torres, sin jaba,
// maestro de jabas, opciones de la jornada y anulación supervisada. Datos sintéticos.
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';

const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
for(const name of ['window','document','navigator','HTMLElement','Element','Node','Event','HTMLInputElement','HTMLSelectElement'])Object.defineProperty(globalThis,name,{value:name==='window'?dom.window:dom.window[name],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
let root;
try{
 const load=path=>server.ssrLoadModule(path);
 const {manualReading,validCaptureSource}=await load('/src/f2Live/captureSource.ts');
 const {groupCaptures,parseListGroup}=await load('/src/f2Live/listGrouping.ts');
 const {parseDispatchLists}=await load('/src/f2Live/DispatchLists.tsx');
 const {parseAnnulments}=await load('/src/f2Live/CaptureAnnulments.tsx');
 const {localCatalog,parseCatalog,tareOf,offeredCrates}=await load('/src/f2Live/crateCatalog.ts');
 const {parseDayConfig,variantError,BASE_BIRDS,enabledBirds}=await load('/src/f2Live/dayConfig.ts');
 const {kgSourceLabel}=await load('/src/features/warehouseT2/WarehouseT2ConnectedSimulation.tsx');
 const {reconcileLoad}=await load('/src/f2Live/loadReconciliation.ts');

 // B2: el peso manual exige valor positivo, tope y motivo; restaurado, conserva autor y motivo.
 assert.equal(typeof manualReading('0','x'),'string');assert.equal(typeof manualReading('-3','x'),'string');assert.equal(typeof manualReading('501','x'),'string');
 assert.equal(typeof manualReading('50','  '),'string');assert.equal(manualReading('50,5',' fuera de estación ').weightKg,50.5);
 const typed={source:'manual',scaleId:'MANUAL',manual:{reason:'prueba'},capturedBy:'u',gross:50};
 assert.equal(validCaptureSource(typed),true);assert.equal(validCaptureSource({...typed,capturedBy:''}),false);assert.equal(validCaptureSource({...typed,manual:{reason:' '}}),false);
 assert.equal(validCaptureSource({...typed,source:'simulator'}),false,'un peso digitado no se puede presentar como simulado');
 assert.equal(kgSourceLabel([{source:'manual'}]),'kg manuales (digitados)');assert.equal(kgSourceLabel([{source:'hardware'},{source:'simulator'}]),'kg MIXTOS: físicos y simulados');
 assert.equal(kgSourceLabel([{source:'manual'},{source:'simulator'}]),'kg MIXTOS: simulados y manuales');

 // B1: dos camiones del mismo cliente, y dos orígenes del mismo camión, van en registros distintos.
 const cap=(id,over)=>({id,assignmentId:'a',orderId:'o1',lineId:'l1',customer:'CLIENTE',assignmentLabel:'PED-1 · Pollo',trailer:'T1',crates:5,...over});
 const groups=groupCaptures('2026-12-01',[cap('1'),cap('2',{trailer:'T2'}),cap('3',{originId:'og'}),cap('4')]);
 assert.deepEqual(groups.map(g=>g.items.map(c=>c.id)),[['1','4'],['2'],['3']]);
 const stored={code:'T',customer:'CLIENTE',captureIds:['1'],closedAt:'t',group:groups[0].group};
 assert.deepEqual(parseDispatchLists([stored],new Set(['1'])),[stored],'el registro se restaura idéntico: es inmutable en el servidor');
 const old={code:'T',customer:'CLIENTE',captureIds:['1'],closedAt:'t'};
 assert.deepEqual(parseDispatchLists([old],new Set(['1'])),[old],'los registros anteriores siguen legibles');
 assert.equal(parseListGroup({day:'d',orderId:''}),null);
 const annulment={captureId:'1',reason:'error',at:'t',by:'u'};
 assert.deepEqual(parseAnnulments([annulment],new Set(['1'])),[annulment]);
 // B4: una pesada sin jaba tiene 0 jabas; con envase, 0 se rechaza.
 const assigned=[{id:'a',orderId:'o1',lineId:'l1',trailer:'T1',crates:5}];
 assert.equal(reconcileLoad('T1',assigned,[cap('s',{crates:0,crate:'SE'})],new Set(),{a:'faltan'})[0].loaded,0);
 assert.throws(()=>reconcileLoad('T1',assigned,[cap('s',{crates:0,crate:'M'})],new Set(),{}),/LOAD_INVALID_CAPTURE/);

 // B5: códigos sin tara quedan pendientes; una jaba desactivada del maestro no pesa.
 assert.equal(tareOf(localCatalog,'JR'),undefined);assert.equal(tareOf(localCatalog,'CI'),undefined);assert.equal(tareOf(localCatalog,'SL'),6.8);assert.equal(tareOf(localCatalog,'JS'),6.8);
 assert.ok(!offeredCrates(localCatalog).some(t=>['JR','CI','SL','SE'].includes(t.code)));
 const served=parseCatalog({canEdit:true,types:[{code:'M',name:'',tareKg:7,active:false,id:'1'},{code:'ZZ',name:'Nueva',tareKg:4.2,active:true,id:'2'}]});
 assert.equal(tareOf(served,'M'),undefined);assert.equal(tareOf(served,'ZZ'),4.2);
 assert.equal(parseCatalog({canEdit:true,types:[{code:'M',name:'',tareKg:-1,active:true}]}),null);
 assert.equal(parseCatalog({canEdit:true,types:[{code:'M',name:'',tareKg:1,active:true},{code:'M',name:'',tareKg:2,active:true}]}),null);
 // B3: variantes nuevas sin duplicados ni incoherencias; PV2 no presupone sexo.
 assert.match(variantError({code:'H8',kind:'H',density:8},BASE_BIRDS),/ya existe/);
 assert.match(variantError({code:'H7',kind:'M',density:7},BASE_BIRDS),/corresponde a Hembra/);
 assert.match(variantError({code:'H7',kind:'H',density:8},BASE_BIRDS),/deben ser 7/);
 assert.equal(variantError({code:'PV2',kind:'',density:2},BASE_BIRDS),null);
 const day={offBirds:['M7'],added:[{code:'PV2',kind:'',density:2}]};
 assert.deepEqual(parseDayConfig(day),day);assert.ok(enabledBirds(day).some(v=>v.code==='PV2'));assert.ok(!enabledBirds(day).some(v=>v.code==='M7'));
 assert.equal(parseDayConfig({added:[{code:'H8',kind:'H',density:8}]}),null);

 // Tablero: 17 jabas en 5 + 5 + 5 + 2 con peso digitado, y el resto del flujo.
 const React=await import('react'),{createRoot}=await import('react-dom/client'),{act}=React;
 const {WeighingBoard}=await load('/src/f2Live/WeighingBoard.tsx');
 const plan=(id,trailer)=>({id,customer:'CLIENTE UNO',order:'P-1',orderId:'o1',product:'Pollo Hembra',crates:17,male:0,female:17,crate:'M',trailer,perCrate:8});
 const plans=[plan('A1','T1'),plan('A2','T2')];
 let caps=[],annulled=new Set(),closed=[],config={},selected='A1',supervisor=false,loose=false;
 root=createRoot(document.getElementById('root'));
 const show=async()=>act(async()=>root.render(React.createElement(WeighingBoard,{day:'2026-12-01',plans,captures:caps,annulled,listed:new Set(closed.flatMap(l=>l.captureIds)),lists:closed,readings:[],simulatorOn:false,onToggleSimulator(){},
  onCapture:(id,r,crates,tare,extra)=>{const own=plans.find(p=>p.id===id);caps=[...caps,{id:'c'+caps.length,assignmentId:id,orderId:'o1',lineId:'l1',assignmentLabel:'P-1 · Pollo Hembra',customer:own.customer,trailer:own.trailer,crates,tarePerCrate:tare,gross:r.weightKg,net:r.weightKg-crates*tare,scaleId:r.scaleId,source:r.source,...(r.source==='manual'?{manual:{reason:r.reason}}:{}),...extra}];return null;},
  canAnnul:true,supervisor,onAnnul:id=>{annulled=new Set([...annulled,id]);},onCloseList:l=>{closed=[...closed,l];},supply:[],origins:[],originId:'',onOrigin(){},selectedPlan:selected,onSelectPlan:id=>{selected=id;},onExit(){},ranges:{},
  manualCapture:true,looseCapture:loose,dayConfig:config,onDayConfig:next=>{config=next;void show();}})));
 const text=()=>document.body.textContent;
 const find=name=>[...document.querySelectorAll('button')].find(x=>(x.getAttribute('aria-label')??x.textContent)===name);
 const hit=async name=>{const b=find(name);assert.ok(b,name);assert.ok(!b.disabled,name+' deshabilitado');await act(async()=>b.click());await show();};
 const set=async(label,value)=>{const el=document.querySelector('[aria-label="'+label+'"]');assert.ok(el,label);await act(async()=>{Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,value);el.dispatchEvent(new window.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));});await show();};
 const weigh=async gross=>{await hit('Peso manual (evaluación)');await set('Peso bruto manual',gross);await set('Motivo de la captura manual','fuera de la estación');await hit('Usar peso manual');};
 await show();
 for(const [quantity,gross,tower] of [['5','50','1'],['5','51','2'],['5','52','3'],['2','21','']]){
  await weigh(gross);assert.equal(document.querySelector('[data-f2-pending-source]').dataset.f2PendingSource,'manual');
  await hit(quantity);if(tower)await set('Número de torre',tower);
  await hit('AGREGAR A LISTA 1');
  assert.equal(document.querySelector('[data-f2-pending-source]'),null,'el peso se consume: no se puede agregar dos veces');
 }
 assert.equal(caps.length,4);assert.equal(caps.reduce((n,c)=>n+c.crates,0),17);assert.deepEqual(caps.map(c=>c.crates),[5,5,5,2]);
 assert.deepEqual(caps.map(c=>c.tower),[1,2,3,undefined]);assert.ok(caps.every(c=>c.source==='manual'&&c.crate==='M'&&c.tarePerCrate===7&&c.bird==='H8'&&c.units===8*c.crates));
 assert.equal(caps[0].net,15);
 assert.match(text(),/17 \/ 17 Jabas/);assert.match(document.querySelector('[data-f2-last-weighing]').textContent,/Última: 2 M · 21\.0 − 14\.0 = 7\.0 kg manual/);
 assert.equal(document.querySelector('[data-f2-row-source]').textContent,'M');
 await hit('AGREGAR A LISTA 1');assert.match(text(),/Capture primero un peso/);

 // B3: cambiar la densidad sugerida exige motivo y conserva sugerida y usada.
 await hit('Seleccionar lista 2');await weigh('50');await hit('5');await hit('H 9');await hit('AGREGAR A LISTA 2');
 assert.match(text(),/motivo del cambio de densidad: se sugiere H8/);assert.equal(caps.length,4);
 await set('Motivo del cambio de densidad','llegaron más por jaba');await hit('AGREGAR A LISTA 2');
 assert.deepEqual([caps[4].bird,caps[4].birdSuggested,caps[4].birdReason,caps[4].units],['H9','H8','llegaron más por jaba',45]);
 assert.equal(plans[1].perCrate,8,'el pedido no se modifica');
 assert.equal(document.querySelector('[aria-label="Motivo del cambio de densidad"]').value,'llegaron más por jaba','la selección y su motivo se conservan para la siguiente pesada');

 // Pollo suelto apagado: la captura manual sola no lo ofrece, porque su despacho todavía exige jabas.
 assert.equal(find('Sin jaba · por unidades'),undefined);
 loose=true;await show();

 // B4: por unidades sin jaba, sin tara atribuida.
 await weigh('12');await hit('Sin jaba · por unidades');await hit('AGREGAR A LISTA 2');assert.match(text(),/indique las unidades/);
 await hit('6');await hit('AGREGAR A LISTA 2');
 assert.deepEqual([caps[5].crate,caps[5].crates,caps[5].tarePerCrate,caps[5].net,caps[5].units],['SE',0,0,12,6]);
 assert.match(document.querySelector('[aria-label="Lista 2"] [data-f2-last-weighing]').textContent,/Última: sin jaba · 6 und · 12\.0 kg manual/);
 assert.equal(find('Jaba M').getAttribute('aria-pressed'),'true','la jaba elegida vuelve después de pesar por unidades');

 // B5/B3: opciones del día.
 await hit('Opciones del día: jabas y densidades');await hit('Jaba JC habilitada hoy');await hit('Densidad H10 habilitada hoy');
 assert.ok(!config.crates.includes('JC'));assert.deepEqual(config.offBirds,['H10']);assert.ok(find('Jaba JC').disabled);
 await set('Código de la variante','PV2');await set('Aves por jaba de la variante','2');await hit('Agregar variante');
 assert.deepEqual(config.added,[{code:'PV2',kind:'',density:2}]);assert.ok(find('PV2'));
 await set('Código de la variante','PV2');await set('Aves por jaba de la variante','2');await hit('Agregar variante');assert.match(text(),/PV2 ya existe/);

 // B1: grabar en la lista 2 no arrastra las pesadas del otro camión del mismo cliente.
 await hit('GRABAR REGISTRO');assert.equal(closed.length,1);assert.deepEqual(closed[0].captureIds,['c4','c5']);assert.equal(closed[0].group.trailer,'T2');
 await hit('Seleccionar lista 1');await hit('GRABAR REGISTRO');assert.deepEqual(closed[1].captureIds,['c0','c1','c2','c3']);assert.equal(closed[1].code,'TKT-20261201-02');

 // B6: una pesada grabada solo la anula supervisión, con motivo; la original se conserva.
 const row=()=>document.querySelector('[aria-label="Lista 1"] tbody tr');
 await act(async()=>row().click());await show();assert.ok(find('QUITAR PESADA').disabled);assert.match(text(),/solo anula un Supervisor Logístico/);
 supervisor=true;await show();await hit('ANULAR (SUPERVISOR)');assert.ok(find('Confirmar').disabled,'sin motivo no se anula');
 await set('Motivo para quitar la pesada','jaba mal contada');await hit('Confirmar');
 assert.deepEqual([...annulled],['c0']);assert.equal(caps.length,6);assert.match(text(),/12 \/ 17 Jabas/);
 console.log('AVZ_PESF2_BLOCK_B_PASS: truck and origin grouping, manual capture, density change reason, towers 5+5+5+2, unit weighing, day options and supervised annulment');
}finally{if(root){const React=await import('react');await React.act(async()=>root.unmount());}await server.close();dom.window.close()}
