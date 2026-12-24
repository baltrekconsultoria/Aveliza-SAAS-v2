// AVZ-PES-14 (JSDOM): lista visible de camiones, detalle de clientes arriba y cambio de camión sin mezclar listas ni capturas.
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
 const plan=(id,trailer,customer,delivery)=>({id,trailer,customer,orderId:'o-'+id,order:'QA-'+id,product:'Pollo Brasa',crates:4,male:4,female:0,crate:'JC',departure:Number(trailer.slice(-1)),delivery,perCrate:8});
 const plans=[plan('a','T-1','Norte',1),plan('b','T-1','Centro',2),plan('c','T-2','Sur',1),plan('d','T-2','Este',2),plan('e','T-3','Oeste',1),plan('f','T-3','Alto',2)];
 const capture=(id,assignmentId,trailer,crates)=>({id,assignmentId,trailer,orderId:'o-'+assignmentId,crates,net:crates*20,gross:crates*27,tarePerCrate:7,crate:'JC',scaleId:'BAL-01',assignmentLabel:'QA',source:'simulator',capturedAt:'2026-12-01T00:00:00Z'});
 const reading={scaleId:'BAL-01',weightKg:120,online:true,stable:true,observedAt:'2026-12-01T00:00:00Z'};
 const captured=[],selected=[],asked=[],nothing=()=>{};
 let captures=[capture('k1','a','T-1',1)],closed={};
 const root=createRoot(document.getElementById('root'));
 const render=(over={})=>act(async()=>root.render(React.createElement(WeighingBoard,{day:'2026-12-01',slotScope:'qa|pes14',plans,captures,annulled:new Set(),listed:new Set(),lists:[],readings:[reading],simulatorOn:true,onToggleSimulator:nothing,
  onCapture:(...a)=>{captured.push(a);return null;},canAnnul:false,onAnnul:nothing,onCloseList:nothing,supply:[],origins:[],originId:'',onOrigin:nothing,selectedPlan:null,onSelectPlan:id=>selected.push(id),onExit:nothing,ranges:{},
  onAdditionalOrder:t=>asked.push(t),truckOf:t=>({plate:'PL-'+t.slice(-1),closed:closed[t]??''}),...over})));
 const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],button=text=>all('button').find(x=>x.textContent.trim()===text),click=el=>act(async()=>{assert.ok(el,'control');el.click();});
 const card=t=>q('[data-f2-truck="'+t+'"]'),detail=()=>q('[data-f2-truck-orders]').textContent,client=name=>all('[data-f2-truck-orders] button').find(x=>x.textContent.includes(name));
 const active=()=>all('[aria-label^="Lista "] > button[aria-pressed="true"]').map(x=>x.querySelector('b').textContent);
 const lists=()=>all('[aria-label^="Lista "]').filter(x=>x.getAttribute('aria-label').length<8).map(x=>x.querySelector('b').textContent);
 await render();

 assert.equal(q('[aria-label="Camión confirmado"]'),null,'sin desplegable de camiones');
 assert.equal(all('[data-f2-truck]').length,3);assert.match(card('T-1').textContent,/T-1 · PL-11\/8 jabas2 cliente/);assert.equal(card('T-1').getAttribute('aria-pressed'),'true');
 // El detalle queda arriba de la lista permanente de camiones.
 assert.ok(q('[data-f2-truck-orders]').compareDocumentPosition(q('[data-f2-trucks]'))&dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
 assert.match(detail(),/Carga 1º.*Entrega 2º.*Centro.*Carga 2º.*Entrega 1º.*Norte.*1\/4.*3 pend/s);
 const slots=lists();assert.deepEqual(slots.slice(0,6),['Norte','Centro','Sur','Este','Oeste','Alto']);console.log('  ok tres camiones visibles y detalle arriba');

 await click(card('T-2'));assert.match(detail(),/Este.*Sur/s);assert.doesNotMatch(detail(),/Norte|Oeste/);assert.equal(card('T-2').getAttribute('aria-pressed'),'true');assert.equal(card('T-1').getAttribute('aria-pressed'),'false');
 assert.deepEqual(active(),['Norte'],'pulsar un camión no elige cliente por el pesador');assert.match(q('[role="status"]').textContent,/Toque un cliente de T-2/);assert.ok(q('[data-f2-other-truck]'));
 await click(client('Sur'));assert.deepEqual(active(),['Sur']);assert.equal(selected.at(-1),'c');assert.deepEqual(lists(),slots,'ninguna lista se mueve');assert.match(q('[data-f2-truck-context]').textContent,/DESTINO · T-2 · Sur/);assert.equal(q('[data-f2-other-truck]'),null);assert.ok(q('[data-f2-trucks]'),'los camiones siguen visibles');console.log('  ok cambio de camión y selección de cliente');

 // Peso capturado y aún no agregado: se conserva al cambiar de camión y se avisa.
 await click(q('[aria-label="Captura balanza 1"]'));await click(card('T-3'));
 assert.match(q('[role="status"]').textContent,/peso capturado sin agregar \(120\.0 kg\)/);assert.equal(q('[aria-label="Peso balanza 1"]').textContent,'120.0');assert.deepEqual(active(),['Sur']);
 await click(client('Oeste'));assert.deepEqual(active(),['Oeste']);
 await click(card('T-2'));assert.deepEqual(active(),['Sur'],'vuelve al cliente atendido en ese camión');
 await click(button('4'));await click(button('AGREGAR A LISTA 3'));assert.equal(captured.length,1);assert.equal(captured[0][0],'c','la pesada va al destino elegido');assert.equal(captured[0][2],4);
 captures=[...captures,capture('k2','c','T-2',4)];await render();
 assert.match(card('T-2').textContent,/4\/8 jabas/);assert.match(card('T-1').textContent,/1\/8 jabas/,'las pesadas de otro camión no cambian');assert.match(card('T-3').textContent,/0\/8 jabas/);
 await click(card('T-1'));assert.deepEqual(active(),['Norte']);assert.match(q('[aria-label="Lista 1"]').textContent,/20\.0/);
 // Elegir una lista libre no cambia el camión mostrado.
 await click(card('T-2'));await click(q('[aria-label="Seleccionar lista 7"]'));assert.equal(card('T-2').getAttribute('aria-pressed'),'true');await click(card('T-1'));await click(client('Norte'));console.log('  ok capturas conservadas y retorno al camión y cliente anteriores');

 await click(button('PEDIDO ADICIONAL'));assert.equal(asked.at(-1),'T-1');await click(card('T-3'));await click(button('PEDIDO ADICIONAL'));assert.equal(asked.at(-1),'T-3');
 await click(button('CLIENTES'));assert.match(all('[aria-label="Clientes de la jornada"] button').slice(0,2).map(x=>x.textContent).join(' '),/Oeste|Alto/);assert.doesNotMatch(all('[aria-label="Clientes de la jornada"] button')[0].textContent,/Norte/);
 await click(button('CLIENTES'));
 closed={'T-3':'Carga cerrada'};await render();
 assert.match(card('T-3').textContent,/Carga cerrada/);assert.equal(button('PEDIDO ADICIONAL').disabled,true,'camión cerrado: sin pedido adicional');
 await click(card('T-2'));assert.equal(button('PEDIDO ADICIONAL').disabled,false);closed={'T-3':'Salida autorizada'};await render();assert.match(card('T-3').textContent,/Salida autorizada/);console.log('  ok pedido adicional y camiones abiertos o cerrados');

 // Más clientes que listas: elegir un camión no desplaza una lista con pesadas.
 const more=[...plans,plan('g','T-4','Siete',1),plan('h','T-5','Ocho',1),plan('i','T-6','Nueve',1)];
 captures=plans.map((x,i)=>capture('m'+i,x.id,x.trailer,1)).concat(capture('m9','g','T-4',1));
 await render({plans:more});const full=lists();assert.equal(full.filter(x=>x==='Sin cliente').length,0);
 await click(card('T-5'));assert.deepEqual(lists(),full,'pulsar un camión nunca reemplaza una lista');assert.match(detail(),/Ocho/);assert.match(q('[role="status"]').textContent,/Toque un cliente de T-5/);
 assert.ok(q('[data-f2-other-truck]'),'se avisa que la lista activa es de otro camión');console.log('  ok el camión no desplaza listas');
 await act(async()=>root.unmount());
 console.log('AVZ_PES14_PASS');
}finally{await server.close();}
