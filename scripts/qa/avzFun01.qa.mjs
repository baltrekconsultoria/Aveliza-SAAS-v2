// AVZ-FUN-01 (JSDOM): pedidos vacíos ocultos por defecto, incidencias visibles y contadores del filtro. Datos sintéticos.
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost/'});
for(const key of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent','HTMLInputElement'])Object.defineProperty(globalThis,key,{value:dom.window[key],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'),{createRoot}=await import('react-dom/client'),{act}=React;
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
try{
 const {T2AssignmentBoard}=await server.ssrLoadModule('/src/f2Live/T2AssignmentBoard.tsx');
 const line=(over={})=>({id:'l',product_name:'Pollo Brasa',unit:'JABAS',quantity:null,male_quantity:null,female_quantity:null,presale_quantity:null,supplier_name:'Proveedor QA',bird_type:'Pollo',...over});
 const order=(id,lines,status='Confirmado')=>({id,display_label:'QA-'+id,customer_name:'Cliente '+id,sales_status:status,lines});
 const orders=[order('con-saldo',[line({quantity:3})]),order('en-cero',[line({quantity:0,male_quantity:0,female_quantity:0})]),order('sin-datos',[line()]),order('sin-lineas',[]),
  order('sin-unidad',[line({quantity:4,unit:'AVES'})]),order('preventa',[line({presale_quantity:5})],'Pre-venta'),order('invalida',[line({quantity:-1})]),order('anulado',[line()],'Anulado'),
  order('completo',[line({quantity:2})]),order('cambiado',[line()])];
 const plan=(orderId,crates)=>({id:'p-'+orderId,orderId,lineId:'l',trailer:'T2-A',crates,male:null,female:null});
 const nothing=()=>'';
 const root=createRoot(document.getElementById('root'));
 await act(async()=>root.render(React.createElement(T2AssignmentBoard,{orders,zones:new Map(),zoneProblem:'',onRetryZones:nothing,grid:{cells:[]},plans:[plan('completo',2),plan('cambiado',1)],trucks:['T2-A'],fictitious:[],capacity:()=>100,
  confirmed:new Map(),confirmationEnabled:false,readOnly:false,eligible:o=>o.sales_status!=='Anulado',ineligible:o=>'El pedido está '+o.sales_status+'; no se puede asignar.',crate:'',onCrate:nothing,
  onLoads:nothing,onMove:nothing,onTrucks:nothing,onDeliveries:nothing,onConfirm:nothing,onAddTruck:nothing,onCapacity:nothing,canUndo:false,onUndo:nothing})));
 const cards=()=>[...document.querySelectorAll('[data-order-card]')].map(c=>c.getAttribute('data-order-card')).sort();
 const card=id=>document.querySelector(`[data-order-card="${id}"]`).textContent,count=()=>document.querySelector('[data-f2-list-count]').textContent;
 const all=()=>[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith('Todas')).textContent;
 const toggle=text=>act(async()=>[...document.querySelectorAll('label')].find(l=>l.textContent.includes(text)).querySelector('input').click());

 assert.deepEqual(cards(),['anulado','cambiado','con-saldo','invalida','preventa','sin-unidad'],'solo se ocultan vacíos y asignados completos');
 assert.equal(count(),'6 pedido(s) en la lista · 1 asignado(s) oculto(s) · 3 sin cantidades oculto(s)');assert.equal(all(),'Todas · 6');
 assert.match(document.body.textContent,/1 de 6 pedidos están en preventa/);
 assert.match(card('sin-unidad'),/No asignable/);assert.match(card('sin-unidad'),/no asignable: Unidad AVES sin equivalencia en jabas/);
 assert.match(card('preventa'),/Solo tiene cantidad en preventa/);assert.match(card('invalida'),/no asignable: Cantidad comercial inválida/);assert.match(card('anulado'),/no se puede asignar/);
 await toggle('Mostrar pedidos sin cantidades (3)');
 assert.equal(cards().length,9);assert.equal(all(),'Todas · 9');assert.match(card('en-cero'),/Sin cantidades/);assert.doesNotMatch(card('en-cero'),/No asignable/);
 await toggle('Ocultar asignados');assert.equal(cards().length,10);assert.equal(count(),'10 pedido(s) en la lista');
 await act(async()=>root.unmount());
 console.log('AVZ_FUN01_PASS: empty orders hidden by default, data problems and rejections stay visible, counters follow the filter');
}finally{await server.close();}
