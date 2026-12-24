// AVZ 24/12 (JSDOM): precarga desde el origen T1, selección libre, origen y destino a la vez, listas estables y pedido adicional
// desde el camión. Datos sintéticos; no usa servidor.
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost/'});
for(const key of ['window','document','navigator','localStorage','HTMLElement','Element','Node','Event','MouseEvent','HTMLInputElement','HTMLSelectElement'])Object.defineProperty(globalThis,key,{value:dom.window[key],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'),{createRoot}=await import('react-dom/client'),{act}=React;
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
try{
 const {originFacts,originKind,originMismatches,allowedBirds,crateMixOf}=await server.ssrLoadModule('/src/f2Live/originPrefill.ts');
 const {linkableCrates}=await server.ssrLoadModule('/src/f2Live/planOrigins.ts');
 const {fillSlots,placeInSlot}=await server.ssrLoadModule('/src/f2Live/listSlots.ts');
 const {loadingRank}=await server.ssrLoadModule('/src/f2Live/StationContext.tsx');
 const {WeighingBoard,birds}=await server.ssrLoadModule('/src/f2Live/WeighingBoard.tsx');
 const crates=['M','JC','JR','C','JA','CI','JM'];

 // Qué se deduce del origen y qué no.
 assert.equal(originKind('P-1 · Pollo Macho'),'M');assert.equal(originKind('Gallina Roja'),'R');assert.equal(originKind('Pollo Brasa'),'','sin equivalencias inventadas');assert.equal(originKind('Macho y Hembra'),'');
 const full=originFacts({product:'Pollo Macho',density:7,mix:[{type:'JC',crates:null}]},birds,crates);
 assert.deepEqual([full.bird,full.crate,full.density],['M7','JC',7]);assert.deepEqual(allowedBirds(full,birds),['M7']);
 const noSex=originFacts({product:'Pollo Brasa',density:8,mix:[]},birds,crates);
 assert.deepEqual([noSex.bird,noSex.crate,noSex.density],['','',8]);assert.equal(allowedBirds(noSex,birds).length,birds.length,'sin sexo informado no se bloquea ningún botón');
 const two=originFacts({product:'Pollo Hembra',density:null,mix:[{type:'JA',crates:3},{type:'JR',crates:2},{type:'XX',crates:1},{type:'M',crates:0}]},birds,crates);
 assert.deepEqual([two.bird,two.crate,two.crateOptions],['','',['JA','JR']]);assert.deepEqual(allowedBirds(two,birds),['H9','H8','H6','H10']);
 assert.deepEqual(originMismatches(full,{male:0,female:4,crates:4,perCrate:8,crate:'JA'}),['El pedido pide hembra y el origen es macho.','El pedido pide 8 aves por jaba y el origen registra 7.','La asignación indica jaba JA y la recepción registra JC.']);
 assert.deepEqual(originMismatches(full,{male:2,female:2,crates:4,perCrate:null,crate:''}),[]);
 const row={id:'r1',routeId:'route-1',product:'Pollo Macho',crates:10};
 assert.deepEqual(crateMixOf(row,[{type:'mix',routeId:'route-1',route:'R',at:'x',product:'Pollo Macho',mix:[{type:'JC',crates:10}]}],[]),[{type:'JC',crates:10}]);
 assert.deepEqual(crateMixOf(row,[],[]),[]);
 assert.equal(linkableCrates({id:'a',crates:6},row,[{assignmentId:'a',rowId:'other',product:'x',crates:2},{assignmentId:'b',rowId:'r1',product:'Pollo Macho',crates:7}]),3);

 // Las listas no se corren solas.
 assert.deepEqual(fillSlots([],['a','b'],3),['a','b',null]);
 assert.deepEqual(fillSlots(['a','b',null],['b','c'],3),['c','b',null],'una asignación quitada libera su lista; las demás no se mueven');
 assert.deepEqual(placeInSlot(['a','b',null],0,'b'),['b','a',null]);

 const plan=(id,customer,over={})=>({id,trailer:'T-1',customer,orderId:'o-'+id,order:'QA-'+id,product:'Pollo Macho',crates:4,male:4,female:0,crate:'',supplier:'Proveedor QA',departure:1,delivery:1,...over});
 const plans=[plan('a','Norte',{delivery:1}),plan('b','Centro',{delivery:2,male:2,female:2}),plan('c','Sur',{trailer:'T-2',male:0,female:4,delivery:1})];
 assert.deepEqual([...loadingRank(plans,'T-1')],[['b',1],['a',2]],'se carga primero lo que se entrega al final');
 const supply=[{id:'r1',routeId:'route-1',plate:'ABC-123',trailer:null,supplier:'Proveedor QA',product:'Pollo Macho',crates:10,density:7,mix:[{type:'JC',crates:10}]},{id:'r2',routeId:'route-2',plate:'DEF-456',trailer:null,supplier:'Otro QA',product:'Pollo Brasa',crates:5,density:null,mix:[]}];
 const origins=[{id:'g1',assignmentId:'a',rowId:'r1',product:'Pollo Macho',crates:4,label:'Proveedor QA · Pollo Macho'}];
 const captured=[],asked=[],linked=[],nothing=()=>{};
 const reading={scaleId:'BAL-01',weightKg:120,online:true,stable:true,receivedAt:'2026-12-01T00:00:00Z'};
 const props=over=>({day:'2026-12-01',slotScope:'qa|2026-12-01',plans,captures:[],annulled:new Set(),listed:new Set(),lists:[],readings:[reading],simulatorOn:true,onToggleSimulator:nothing,onCapture:(...a)=>{captured.push(a);return null;},canAnnul:false,onAnnul:nothing,onCloseList:nothing,supply,origins,originId:'',onOrigin:id=>asked.push(id),selectedPlan:null,onSelectPlan:nothing,onExit:nothing,ranges:{},
  onAdditionalOrder:t=>asked.push('extra:'+t),onLinkOrigin:async(...a)=>{linked.push(a);return null;},driverOf:t=>({drivers:[{id:'d1',name:'Chofer QA'}],selected:'',onSelect:id=>asked.push('driver:'+t+':'+id),closedName:null,plate:'T2-001',suggested:'d1',error:''}),...over});
 const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],button=text=>all('button').find(b=>b.textContent.trim()===text),click=el=>act(async()=>el.click());
 const root=createRoot(document.getElementById('root'));
 const render=over=>act(async()=>root.render(React.createElement(WeighingBoard,props(over))));
 await render({});

 // Precarga: ave, densidad y envase del origen; lo demás queda bloqueado y marcado.
 assert.equal(q('[data-f2-origin-facts]').getAttribute('data-f2-origin-facts'),'auto');
 assert.equal(button('M 7').getAttribute('aria-pressed'),'true');assert.ok(button('M 8').disabled);assert.ok(button('H 9').disabled);
 assert.equal(q('[aria-label="Jaba JC"]').getAttribute('aria-pressed'),'true');assert.ok(q('[aria-label="Jaba JA"]').disabled);
 // Origen y destino a la vez, sin pestañas.
 assert.ok(q('[data-f2-origin]'));assert.ok(q('[data-f2-destination]'));assert.equal(all('[role="tab"]').length,0);
 assert.match(q('[data-f2-origin]').textContent,/ABC-123.*Proveedor QA.*DEF-456/s);
 assert.match(q('[data-f2-truck-orders]').textContent,/Carga 1ºEntrega 2ºCentro.*Carga 2ºEntrega 1ºNorte/s);
 assert.match(q('[data-f2-destination]').textContent,/T2-001.*falta el chofer/s);
 assert.match(q('[aria-label="Chofer asociado a T-1"]').textContent,/asignado al vehículo/);

 // La captura lleva el ave y el envase del origen, en la lista de su pedido.
 await click(q('[aria-label="Captura balanza 1"]'));await click(button('2'));await click(button('AGREGAR A LISTA 1'));
 assert.equal(captured[0][0],'a');assert.equal(captured[0][4].crate,'JC');assert.equal(captured[0][4].bird,'M7');assert.equal(captured[0][4].units,14);

 // Selección libre desbloquea sin tocar el origen.
 await click(button('Selección libre'));
 assert.equal(q('[data-f2-origin-facts]').getAttribute('data-f2-origin-facts'),'libre');assert.equal(button('M 8').disabled,false);assert.equal(q('[aria-label="Jaba JA"]').disabled,false);
 assert.equal(q('[aria-label="Jaba JC"]').getAttribute('aria-pressed'),'true','conserva lo que estaba hasta que se cambie');

 // Origen incompleto: sin sexo ni envase informado, todo queda habilitado.
 await render({origins:[{id:'g2',assignmentId:'a',rowId:'r2',product:'Pollo Brasa',crates:4,label:'Otro QA · Pollo Brasa'}]});
 assert.equal(button('M 8').disabled,false);assert.equal(q('[aria-label="Jaba JA"]').disabled,false);assert.match(q('[data-f2-origin-facts]').textContent,/sexo sin informar.*densidad sin informar.*envase sin informar/s);

 // Origen que no corresponde a lo pedido: se informa.
 await render({origins:[{id:'g3',assignmentId:'a',rowId:'r1',product:'Pollo Macho',crates:2,label:'x'}],plans:[plan('a','Norte',{male:0,female:4,crate:'JA'}),plans[1],plans[2]]});
 assert.match(all('[data-f2-origin-mismatch]').map(e=>e.textContent).join(' '),/pide hembra.*jaba JA/s);

 // Sin vínculo: la línea tocada se puede usar como origen del pedido.
 await render({origins:[]});
 assert.match(q('[data-f2-origin-facts]').textContent,/Sin origen vinculado/);
 await click(q('[data-f2-origin-row="r2"]'));
 await click(all('button').find(b=>/^Usar como origen de/.test(b.textContent)));
 assert.equal(linked[0][0],'a');assert.equal(linked[0][1].id,'r2');assert.equal(linked[0][2],4);

 // Cambiar de destino no mueve las pesadas; elegir un pedido lleva a su lista.
 const captures=[{id:'k1',assignmentId:'a',trailer:'T-1',crates:2,net:100,gross:112,crate:'JC',originId:'g1'}];
 await render({captures});
 const truck=q('[aria-label="Camión confirmado"]');
 await act(async()=>{Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set.call(truck,'T-2');truck.dispatchEvent(new window.Event('change',{bubbles:true}));});
 assert.match(q('[data-f2-truck-orders]').textContent,/Sur/);assert.match(q('[data-f2-other-truck]').textContent,/Norte en T-1/);
 await click(button('PEDIDO ADICIONAL'));assert.equal(asked.at(-1),'extra:T-2','el pedido adicional se abre para el camión mostrado');
 await click(q('[data-f2-truck-orders] button'));
 assert.equal(q('[aria-label="Lista 3"] [aria-pressed="true"]')?.textContent.includes('Sur'),true);assert.match(q('[aria-label="Lista 1"]').textContent,/Norte.*100\.0/s);
 // Elegir en la lista 3 a quien está en la 1 intercambia posiciones y las pesadas siguen con su pedido.
 await click(button('CLIENTES'));await click(all('[aria-label="Clientes de la jornada"] button').find(b=>/^Norte/.test(b.textContent)));
 assert.match(q('[aria-label="Lista 3"]').textContent,/Norte.*100\.0/s);assert.match(q('[aria-label="Lista 1"]').textContent,/Sur/);assert.match(q('[aria-label="Lista 2"]').textContent,/Centro/,'las demás no se corren');
 // El orden de las listas se conserva al volver a abrir la estación.
 await act(async()=>root.unmount());
 const again=createRoot(document.getElementById('root'));
 await act(async()=>again.render(React.createElement(WeighingBoard,props({captures}))));
 assert.match(q('[aria-label="Lista 3"]').textContent,/Norte/);
 await act(async()=>again.unmount());
 console.log('F2_STATION_ORIGIN_PASS: origin preload, free selection, incomplete and mismatching origins, side by side origin and destination, stable lists, additional order from truck');
}finally{await server.close();}
