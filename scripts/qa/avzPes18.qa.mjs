// AVZ-PES-18 (JSDOM): los camiones planificados sin confirmar se ven en Destino con su motivo y no reciben pesadas.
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
 const order=['Ficticio 1','Ficticio 2','Ficticio 3'],nothing=()=>{},asked=[],confirmed=[],captured=[];
 const reason='Falta vincular un vehículo y confirmar.';
 const pending=(truck,...customers)=>({truck,reason,lines:customers.map((customer,i)=>({id:truck+i,customer,product:'Pollo Brasa',crates:5}))});
 const trucks=[pending('Ficticio 1','Norte','Norte','Centro'),pending('Ficticio 2','Sur'),pending('Ficticio 3','Este','Oeste')];
 const root=createRoot(document.getElementById('root'));
 const render=(over={})=>act(async()=>root.render(React.createElement(WeighingBoard,{day:'2026-12-03',slotScope:'qa|pes18',plans:[],captures:[],annulled:new Set(),listed:new Set(),lists:[],
  readings:[{scaleId:'BAL-01',weightKg:120,online:true,stable:true,observedAt:'2026-12-03T00:00:00Z'}],simulatorOn:true,onToggleSimulator:nothing,onCapture:(...a)=>{captured.push(a);return null;},canAnnul:false,onAnnul:nothing,onCloseList:nothing,
  supply:[],origins:[],originId:'',onOrigin:nothing,selectedPlan:null,onSelectPlan:nothing,onExit:nothing,ranges:{},onAdditionalOrder:t=>asked.push(t),truckOf:()=>({closed:''}),
  truckOrder:order,pendingTrucks:trucks,onConfirmTruck:t=>confirmed.push(t),...over})));
 const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],button=text=>all('button').find(x=>x.textContent.trim()===text),click=el=>act(async()=>{assert.ok(el,'control');el.click();});
 const cards=()=>all('[data-f2-truck]').map(x=>x.getAttribute('data-f2-truck')),card=t=>q('[data-f2-truck="'+t+'"]'),detail=()=>q('[data-f2-truck-orders]').textContent;
 await render();

 assert.deepEqual(cards(),order,'los tres camiones planificados, en orden de salida');
 assert.equal(all('[data-f2-unconfirmed]').length,3);assert.match(card('Ficticio 1').textContent,/15 jabasSIN CONFIRMAR/);
 assert.doesNotMatch(document.body.textContent,/Sin camiones confirmados|No hay camiones confirmados|sin camión/);
 assert.match(q('[data-f2-truck-context]').textContent,/DESTINO · Ficticio 1SIN CONFIRMAR · se preparan listas, no se pesa/);
 assert.match(detail(),/Falta vincular un vehículo y confirmar\..*Norte.*Centro/s);
 assert.equal(button('LISTA').disabled,true);assert.equal(button('PEDIDO ADICIONAL').disabled,true);console.log('  ok sin confirmar: visibles, con motivo y sin acciones de carga');

 await click(card('Ficticio 2'));assert.match(detail(),/Sur/);assert.doesNotMatch(detail(),/Norte/);assert.match(q('[role="status"].font-bold, [role="status"]').textContent,/./);
 assert.ok(all('[role="status"]').some(x=>/Ficticio 2 está sin confirmar/.test(x.textContent)));
 await click(button('IR A CONFIRMAR'));assert.deepEqual(confirmed,['Ficticio 2']);assert.equal(captured.length,0);console.log('  ok paso a confirmar el camión elegido');

 // Confirmado el segundo camión: opera como siempre y los otros siguen visibles en su sitio.
 const plan={id:'s',trailer:'Ficticio 2',customer:'Sur',orderId:'o-s',order:'QA-s',product:'Pollo Brasa',crates:5,male:5,female:0,crate:'JC',departure:2,delivery:1,perCrate:8};
 await render({plans:[plan],pendingTrucks:trucks.filter(x=>x.truck!=='Ficticio 2')});
 assert.deepEqual(cards(),order);assert.equal(all('[data-f2-unconfirmed]').length,2);assert.equal(card('Ficticio 2').hasAttribute('data-f2-unconfirmed'),false);
 await click(card('Ficticio 2'));assert.equal(button('LISTA').disabled,false);assert.match(card('Ficticio 2').textContent,/0\/5 jabas1 cliente/);assert.equal(q('[data-f2-truck-pending]'),null);
 await click(card('Ficticio 3'));assert.ok(q('[data-f2-truck-pending]'));assert.ok(q('[data-f2-other-truck]'),'se avisa que la lista activa es de otro camión');assert.equal(button('LISTA').disabled,true);console.log('  ok mezcla de confirmados y sin confirmar');

 await render({plans:[],pendingTrucks:[],truckOrder:[]});assert.match(document.body.textContent,/No hay camiones con pedidos en esta jornada/);console.log('  ok jornada sin planificación');
 await act(async()=>root.unmount());
 console.log('AVZ_PES18_PASS');
}finally{await server.close();}
