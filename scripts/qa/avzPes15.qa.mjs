// AVZ-PES-15 y AVZ-PES-17 (JSDOM): tocar la línea T1 precarga la captura, y el exceso sin guardar se puede cancelar. Datos sintéticos.
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost/'});
for(const key of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent','HTMLInputElement','HTMLSelectElement','sessionStorage'])Object.defineProperty(globalThis,key,{value:dom.window[key],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'),{createRoot}=await import('react-dom/client'),{act}=React;
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
try{
 const {WeighingBoard}=await server.ssrLoadModule('/src/f2Live/WeighingBoard.tsx');
 const plan=(id,trailer,customer,over={})=>({id,trailer,customer,orderId:'o-'+id,order:'QA-'+id,product:'Pollo Brasa',crates:15,male:null,female:null,crate:'',departure:Number(trailer.slice(-1)),delivery:1,...over});
 const plans=[plan('a','T-1','Norte'),plan('b','T-1','Centro',{delivery:2}),plan('c','T-2','Sur')];
 // Un mismo camión T1 con dos productos, otra ruta sin tipo de jaba y otra con un envase que no está entre los botones.
 const row=(id,plate,product,density,mix,crates=40)=>({id,routeId:'route-'+id,route:'R-'+id,plate,trailer:null,supplier:'Proveedor '+id,product,crates,density,mix});
 const supply=[row('r1','ABC-123','Pollo Macho',7,[{type:'JA',crates:20}]),row('r2','ABC-123','Pollo Hembra',8,[{type:'CU',crates:20}]),row('r3','DEF-456','Pollo Carne',null,[])];
 const reading={scaleId:'BAL-01',weightKg:300,online:true,stable:true,observedAt:'2026-12-01T00:00:00Z'};
 const source={id:'s-1',originRef:'QA:R1',originId:null,available:9,version:1};
 const captured=[],linkCalls=[],nothing=()=>{};
 let origins=[],originId='',captures=[],closed={},fail='',slow=null,serial=0;
 const root=createRoot(document.getElementById('root'));
 const render=()=>act(async()=>root.render(React.createElement(WeighingBoard,{day:'2026-12-01',slotScope:'qa|pes15',plans,captures,annulled:new Set(),listed:new Set(),lists:[],readings:[reading],simulatorOn:true,onToggleSimulator:nothing,
  onCapture:(...a)=>{captured.push(a);return null;},canAnnul:false,onAnnul:nothing,onCloseList:nothing,supply,origins,originId,onOrigin:id=>{originId=id;void render();},selectedPlan:null,onSelectPlan:nothing,onExit:nothing,ranges:{},
  truckOf:t=>({closed:closed[t]??''}),
  onLinkOrigin:async(planId,found,crates,replace)=>{linkCalls.push([planId,found.id,crates,replace]);if(fail)return fail;const next={id:'g'+ ++serial,assignmentId:planId,rowId:found.id,product:found.product,crates,label:found.supplier+' · '+found.product};origins=[...origins.filter(o=>o.id!==replace),next];originId=next.id;await render();return null;},
  excessSources:async()=>[source],prepare:async(id,origin,receipt)=>{if(slow)await slow;return receipt===null?{options:[{receipt:'R1',product:'P',category:'C'}],source:null,message:'',missing:false}:{options:[],source,message:'Fuente preparada',missing:false};}})));
 const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],button=text=>all('button').find(x=>x.textContent.trim()===text),click=el=>act(async()=>{assert.ok(el,'control');el.click();});
 const tap=(id,product)=>click(all('[data-f2-origin-row="'+id+'"]')[0]);
 const pressed=label=>q('[aria-label="'+label+'"]').getAttribute('aria-pressed')==='true';
 const birdOn=()=>all('[aria-label="Ave y densidad"] button').filter(x=>x.getAttribute('aria-pressed')==='true').map(x=>x.textContent);
 const product=()=>q('[aria-label="Producto de la pesada"]').textContent,notice=()=>q('[role="status"]').textContent;
 await render();

 // PES-15 · una pulsación: producto, ave, densidad, envase, tara, proveedor y origen.
 const before=product();
 await tap('r1');
 assert.deepEqual(linkCalls.at(-1),['a','r1',15,undefined]);
 assert.notEqual(product(),before);assert.match(product(),/Macho/);assert.deepEqual(birdOn(),['M 7']);assert.ok(button('M 8').disabled);assert.ok(button('H 8').disabled);
 assert.ok(pressed('Jaba JA'));assert.ok(q('[aria-label="Jaba JC"]').disabled);assert.match(document.body.textContent,/PESO 6\.2/);
 assert.match(q('[aria-label="Origen de la pesada"]').selectedOptions[0].textContent,/Proveedor r1 · Pollo Macho/);
 assert.equal(q('[aria-label="Cantidad"]').textContent,'0','la cantidad no se toma de la compra');console.log('  ok origen completo con una pulsación');

 // Mismo camión, otro producto: se elige la línea y se sustituye el origen; nada del anterior permanece.
 await tap('r2');
 assert.deepEqual(linkCalls.at(-1),['a','r2',15,'g1']);assert.equal(origins.length,1);
 assert.match(product(),/Hembra/);assert.deepEqual(birdOn(),['H 8']);assert.ok(!pressed('Jaba JA'));
 assert.equal(q('[aria-label="Más tipos de jaba"]').textContent,'CU','el envase fuera de los botones se ve marcado');assert.ok(pressed('Más tipos de jaba'));assert.match(document.body.textContent,/PESO 5\.1/);console.log('  ok varios productos y cambio de origen');

 // Sin tipo de jaba ni densidad: lo desconocido queda habilitado y no arrastra el anterior.
 await tap('r3');
 assert.match(product(),/Carne/);assert.deepEqual(birdOn(),[]);assert.ok(!button('M 7').disabled);assert.ok(!q('[aria-label="Jaba JC"]').disabled);assert.ok(!pressed('Jaba JA'));assert.equal(q('[aria-label="Más tipos de jaba"]').textContent,'+');console.log('  ok origen sin tipo de jaba');

 // Selección libre y fallo de verificación: el origen anterior se mantiene y se dice.
 await tap('r1');await click(button('Selección libre'));assert.ok(!button('M 8').disabled);assert.ok(!q('[aria-label="Jaba JC"]').disabled);
 fail='La ruta abastece Ica o Trapiche: no puede alimentar Bambúes.';const kept=origins[0].rowId;await tap('r2');assert.match(notice(),/No se cambió el origen: La ruta abastece Ica/);assert.equal(origins[0].rowId,kept);fail='';console.log('  ok selección libre y verificación rechazada');

 // Con pesadas, el origen no cambia al tocar otra línea y las capturas no se tocan.
 captures=[{id:'k1',assignmentId:'a',trailer:'T-1',orderId:'o-a',crates:10,net:200,gross:262,tarePerCrate:6.2,crate:'JA',scaleId:'BAL-01',assignmentLabel:'QA',source:'simulator',capturedAt:'2026-12-01T00:00:00Z',originId:origins[0].id}];await render();
 const calls=linkCalls.length;await tap('r2');assert.equal(linkCalls.length,calls);assert.match(notice(),/ya tiene pesadas/);assert.match(q('[aria-label="Lista 1"]').textContent,/200\.0/);console.log('  ok capturas y orígenes previos conservados');

 // PES-17 · activar, plegar y cancelar. 10 pesadas + 10 = exceso de 5 sobre 15.
 const panel=()=>q('[data-f2-excess]'),quantity=()=>q('[aria-label="Cantidad"]').textContent;
 await click(button('10'));assert.match(panel().textContent,/Exceso de 5 jaba\(s\) sobre la planificación original \(15\)/);assert.match(panel().textContent,/todavía no hay pesada ni reserva/);
 await click(button('Plegar'));assert.match(panel().textContent,/Exceso de 5/);assert.equal(q('[aria-label="Fuente del exceso"]'),null);await click(button('Ver detalle'));assert.ok(q('[aria-label="Fuente del exceso"]'));
 await click(button('Cancelar exceso'));assert.equal(panel(),null);assert.equal(quantity(),'0');assert.match(notice(),/Exceso cancelado/);assert.equal(captures.length,1,'cancelar no borra pesadas');
 // Corregir la cantidad recalcula solo.
 await click(button('10'));assert.ok(panel());await click(button('5'));assert.equal(panel(),null);assert.equal(quantity(),'5');console.log('  ok activar, plegar, cancelar y corregir');

 // Cambio de cliente y de camión: el exceso sin guardar no viaja.
 await click(button('10'));await click(all('[data-f2-truck-orders] button').find(x=>x.textContent.includes('Centro')));
 assert.equal(panel(),null);assert.equal(quantity(),'0');assert.match(notice(),/Se canceló el exceso sin guardar/);
 await click(button('10'));assert.equal(panel(),null,'10 de 15 no es exceso');await click(all('[data-f2-truck-orders] button').find(x=>x.textContent.includes('Norte')));assert.equal(quantity(),'10','sin exceso previo la cantidad se conserva');assert.match(panel().textContent,/Exceso de 5/);
 await click(q('[data-f2-truck="T-2"]'));await click(all('[data-f2-truck-orders] button').find(x=>x.textContent.includes('Sur')));assert.equal(panel(),null);assert.equal(quantity(),'0');console.log('  ok cambio de cliente y de camión');

 // Respuesta tardía del servidor después de cancelar: no deja fuente seleccionada.
 await click(q('[data-f2-truck="T-1"]'));await click(all('[data-f2-truck-orders] button').find(x=>x.textContent.includes('Norte')));
 let release;slow=new Promise(done=>{release=done;});await click(button('10'));await click(button('Consultar recepciones para el exceso'));
 await click(button('Cancelar exceso'));await act(async()=>{release();await new Promise(r=>setTimeout(r,10));});slow=null;
 await click(button('10'));assert.equal(q('[aria-label="Fuente del exceso"]').value,'');await click(button('Cancelar exceso'));

 // Exceso válido: con motivo y fuente, la pesada lleva ambos datos.
 const type=(el,value)=>act(async()=>{const proto=el.tagName==='SELECT'?window.HTMLSelectElement.prototype:window.HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value);el.dispatchEvent(new window.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));});
 await click(q('[aria-label="Captura balanza 1"]'));await click(button('10'));
 await click(button('AGREGAR A LISTA 1'));assert.match(notice(),/Indique el motivo.*Cancelar exceso/);assert.equal(captured.length,0);
 await type(q('[aria-label="Motivo del exceso"]'),'Cliente pidió más');await type(q('[aria-label="Fuente del exceso"]'),'s-1');await click(button('AGREGAR A LISTA 1'));
 assert.equal(captured.length,1);assert.equal(captured[0][4].excessReason,'Cliente pidió más');assert.equal(captured[0][4].excessSourceId,'s-1');console.log('  ok exceso válido');

 // Carga cerrada: se explica y no se ofrecen acciones que se rechazarían.
 closed={'T-1':'Carga cerrada'};await render();await click(button('10'));
 assert.match(q('[data-f2-excess-closed]').textContent,/Carga cerrada: este camión no admite excesos/);assert.equal(button('Consultar recepciones para el exceso'),undefined);assert.equal(q('[aria-label="Fuente del exceso"]'),null);
 await click(q('[aria-label="Captura balanza 1"]'));await click(button('AGREGAR A LISTA 1'));assert.equal(captured.length,1);assert.match(notice(),/no admite excesos/);
 await click(button('Cancelar exceso'));assert.equal(panel(),null);console.log('  ok carga cerrada');

 // Exceso ya registrado: es información, no una alerta que cancelar.
 closed={};captures=[...captures,{...captures[0],id:'k2',crates:10}];await render();
 assert.equal(panel(),null);assert.match(q('[data-f2-excess-saved]').textContent,/supera en 5 jaba\(s\).*no una alerta por cancelar/);
 await act(async()=>root.unmount());
 console.log('AVZ_PES15_17_PASS');
}finally{await server.close();}
