// AVZ-PES-19 (JSDOM): preparar listas de camiones sin confirmar sin mover las registradas ni permitir pesadas.
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost/'});
for(const key of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent','HTMLInputElement','HTMLSelectElement','sessionStorage','localStorage'])Object.defineProperty(globalThis,key,{value:dom.window[key],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'),{createRoot}=await import('react-dom/client'),{act}=React;
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
try{
 const {WeighingBoard}=await server.ssrLoadModule('/src/f2Live/WeighingBoard.tsx');
 const plan=(id,trailer,customer,delivery)=>({id,trailer,customer,orderId:'o-'+id,order:'QA-'+id,product:'Pollo Brasa',crates:4,male:4,female:0,crate:'JC',departure:1,delivery,perCrate:8});
 const done=[plan('a','QA-T2-E3','Norte',1),plan('b','QA-T2-E3','Centro',2)];
 const line=(id,customer)=>({id,customer,product:'Pollo Brasa',crates:5});
 const pendingTrucks=[{truck:'Ficticio 1',reason:'Falta vincular un vehículo y confirmar.',lines:[line('f1','Sur'),line('f2','Este')]},{truck:'Ficticio 3',reason:'Falta pulsar «Confirmar camión».',lines:[line('f3','Oeste')]}];
 const capture=(id,assignmentId)=>({id,assignmentId,trailer:'QA-T2-E3',orderId:'o-'+assignmentId,crates:4,net:80,gross:108,tarePerCrate:7,crate:'JC',scaleId:'BAL-01',assignmentLabel:'QA',source:'simulator',capturedAt:'2026-12-02T00:00:00Z'});
 const captures=[capture('k1','a'),capture('k2','b')],writes=[],selected=[],nothing=()=>{};
 const write=name=>(...a)=>{writes.push([name,a]);return null;};
 let root=createRoot(document.getElementById('root'));
 const render=(over={})=>act(async()=>root.render(React.createElement(WeighingBoard,{day:'2026-12-02',slotScope:'qa|pes19',plans:done,captures,annulled:new Set(),listed:new Set(['k1','k2']),lists:[],
  readings:[{scaleId:'BAL-01',weightKg:120,online:true,stable:true,observedAt:'2026-12-02T00:00:00Z'}],simulatorOn:true,onToggleSimulator:nothing,onCapture:write('pesada'),canAnnul:true,onAnnul:write('anular'),onCloseList:write('registro'),
  supply:[{id:'r1',routeId:'rt',plate:'QA-T1',supplier:'Proveedor QA',product:'Pollo Brasa',crates:20}],origins:[],originId:'',onOrigin:nothing,onLinkOrigin:write('origen'),selectedPlan:null,onSelectPlan:id=>selected.push(id),onExit:nothing,ranges:{},
  truckOf:t=>({closed:t==='QA-T2-E3'?'Salida autorizada':''}),truckOrder:['QA-T2-E3','Ficticio 1','Ficticio 3'],pendingTrucks,onConfirmTruck:nothing,...over})));
 const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],button=text=>all('button').find(x=>x.textContent.trim()===text),click=el=>act(async()=>{assert.ok(el,'control');el.click();});
 const card=t=>q('[data-f2-truck="'+t+'"]'),row=name=>all('[data-f2-draft-line]').find(x=>x.textContent.includes(name));
 const lists=()=>all('div[aria-label^="Lista "]').map(x=>x.querySelector('b').textContent).join(','),list=n=>q('div[aria-label="Lista '+n+'"]');
 const add=n=>button('AGREGAR A LISTA '+n),balance=()=>q('[aria-label="Captura balanza 1"]'),notice=()=>q('[role="status"].font-bold').textContent;
 await render();
 assert.equal(lists(),'Norte,Centro,Sin cliente,Sin cliente,Sin cliente,Sin cliente,Sin cliente','lo sin confirmar no ocupa listas solo');
 assert.equal(all('[data-f2-truck]').length,3);

 await click(card('Ficticio 1'));await click(row('Sur'));
 assert.equal(lists(),'Norte,Centro,Sur,Sin cliente,Sin cliente,Sin cliente,Sin cliente');assert.equal(selected.at(-1),'f1');assert.match(notice(),/Lista 3 preparada: Sur\. Ficticio 1 sin confirmar/);
 assert.match(list(3).textContent,/SIN CONFIRMAR · Ficticio 1.*0 \/ 5 Jabas/s);assert.equal(add(3).disabled,true);assert.equal(balance().disabled,true);assert.ok(q('[data-f2-draft]'));
 assert.match(q('[data-f2-truck-context]').textContent,/DESTINO · Ficticio 1 · Sur/);assert.equal(button('LISTA').disabled,true);
 await click(card('Ficticio 3'));await click(row('Oeste'));await click(card('Ficticio 1'));await click(row('Este'));
 assert.equal(lists(),'Norte,Centro,Sur,Oeste,Este,Sin cliente,Sin cliente','cada cliente en su lista y las registradas en su sitio');
 await click(row('Sur'));assert.equal(lists(),'Norte,Centro,Sur,Oeste,Este,Sin cliente,Sin cliente','volver a tocarlo solo lo selecciona');
 console.log('  ok preparación de listas en dos camiones sin confirmar');

 await click(button('GRABAR REGISTRO'));assert.match(notice(),/no hay registro que grabar/);
 await click(all('[data-f2-origin-row]')[0].querySelectorAll('td')[3]);assert.match(notice(),/origen se vincula después de confirmarlo/);assert.equal(all('button').some(x=>/Usar como origen/.test(x.textContent)),false);
 await click(button('10'));assert.equal(q('[data-f2-excess]'),null,'sin alerta de exceso en lo que no se puede pesar');
 await click(q('[aria-label="Seleccionar lista 4"]'));assert.equal(balance().disabled,true);
 assert.deepEqual(writes,[],'preparar no escribe nada');console.log('  ok capturas, registro, origen y exceso bloqueados');

 // La lista confirmada sigue operando; un peso ya capturado no puede ir a una lista sin confirmar.
 await click(q('[aria-label="Seleccionar lista 1"]'));assert.equal(balance().disabled,false);assert.equal(q('[data-f2-draft]'),null);await click(balance());await click(button('2'));
 await click(q('[aria-label="Seleccionar lista 3"]'));assert.equal(add(3).disabled,true);assert.equal(add(1).disabled,false);assert.equal(writes.length,0);console.log('  ok el peso pendiente no entra en una lista sin confirmar');

 // CLIENTES también prepara, sin desplazar a los confirmados.
 await click(q('[aria-label="Seleccionar lista 2"]'));await click(button('CLIENTES'));
 const option=name=>all('[aria-label="Clientes de la jornada"] button').find(x=>x.textContent.includes(name));
 assert.match(option('Oeste').textContent,/sin confirmar/);await click(option('Oeste'));assert.equal(lists(),'Norte,Centro,Sur,Oeste,Este,Sin cliente,Sin cliente');console.log('  ok selección desde CLIENTES');

 // Se conserva al volver a entrar, y al confirmar el camión la lista preparada ya admite pesadas.
 await act(async()=>root.unmount());root=createRoot(document.getElementById('root'));await render();
 assert.equal(lists(),'Norte,Centro,Sur,Oeste,Este,Sin cliente,Sin cliente');
 await render({plans:[...done,{...plan('f1','Ficticio 1','Sur',1),crates:5,departure:2},{...plan('f2','Ficticio 1','Este',2),crates:5,departure:2}],pendingTrucks:pendingTrucks.slice(1)});
 assert.equal(lists(),'Norte,Centro,Sur,Oeste,Este,Sin cliente,Sin cliente');await click(q('[aria-label="Seleccionar lista 3"]'));assert.equal(add(3).disabled,false);assert.equal(balance().disabled,false);console.log('  ok orden conservado y habilitado al confirmar');

 // Las siete listas con confirmados: preparar no desplaza ninguna.
 await act(async()=>root.unmount());dom.window.localStorage.clear();dom.window.sessionStorage.clear();root=createRoot(document.getElementById('root'));
 const seven=Array.from({length:7},(_,i)=>plan('s'+i,'QA-T2-E3','C'+i,i+1));await render({plans:seven,captures:[],listed:new Set(),slotScope:'qa|pes19b'});
 const before=lists();await click(card('Ficticio 1'));await click(row('Sur'));assert.equal(lists(),before);assert.match(notice(),/No hay una lista libre/);console.log('  ok sin lista libre no se desplaza nada');
 await act(async()=>root.unmount());
 console.log('AVZ_PES19_PASS');
}finally{await server.close();}
