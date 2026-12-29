/** Acciones del operador sobre el tablero T2, compartidas por las pruebas de pantalla (JSDOM). */
import assert from 'node:assert/strict';
export function boardDriver(act,pause=0){
 const wait=()=>new Promise(r=>setTimeout(r,pause));
 const buttons=()=>[...document.querySelectorAll('button')];
 const byLabel=(start,end='')=>buttons().find(b=>{const l=b.getAttribute('aria-label')??'';return l.startsWith(start)&&l.endsWith(end);});
 const press=async(button,what)=>{assert.ok(button,what);assert.ok(!button.disabled,'disabled '+what);await act(async()=>{button.click();await wait();});};
 const text=t=>buttons().find(b=>b.textContent.trim()===t);
 const setValue=async(el,value)=>{assert.ok(el,'control');const proto=el.tagName==='SELECT'?window.HTMLSelectElement.prototype:window.HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value);await act(async()=>{el.dispatchEvent(new window.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));await wait();});};
 const crate=code=>setValue(document.querySelector('select[aria-label="Tipo de jaba para nuevas asignaciones"]'),code);
 const addTruck=async name=>{await setValue(document.querySelector('input[aria-label="Nueva referencia de tráiler"]'),name);await press(text('Agregar tráiler'),'Agregar tráiler');};
 const selectTruck=name=>press(byLabel('Seleccionar camión '+name),'camión '+name);
 const openPartial=customer=>press(byLabel('Asignar parcial',' de '+customer),'parcial '+customer);
 /** Escribe las cantidades en el diálogo abierto y las aplica. */
 const fill=async values=>{
  for(const [part,amount] of Object.entries(values)){
   await press(byLabel('Cantidad '+part+' de'),'cantidad '+part);
   const pad=document.querySelector('[aria-label="Teclado numérico de asignación"]');
   for(const digit of String(amount))await press([...pad.querySelectorAll('button')].find(b=>b.textContent.trim()===digit),'tecla '+digit);
   await press(text('Listo'),'Listo');
  }
  await press(text('Aplicar cantidades'),'Aplicar cantidades');
 };
 const partial=async(customer,values)=>{await openPartial(customer);await fill(values);};
 const delivery=orderId=>document.querySelector('[data-delivery="'+orderId+'"]');
 const truckCard=name=>document.querySelector('[data-assignment-truck="'+name+'"]');
 /** Arrastre táctil desde un asa hasta un elemento. */
 const drag=async(handle,target)=>{
  assert.ok(handle&&target,'arrastre');handle.setPointerCapture=()=>{};const before=document.elementFromPoint;document.elementFromPoint=()=>target;
  for(const [type,at] of [['pointerdown',5],['pointermove',60],['pointerup',60]])await act(async()=>{const e=new window.MouseEvent(type,{bubbles:true,clientX:at,clientY:at,button:0});Object.defineProperty(e,'pointerId',{value:7});Object.defineProperty(e,'pointerType',{value:'touch'});handle.dispatchEvent(e);await wait();});
  document.elementFromPoint=before;
 };
 return {buttons,byLabel,press,text,setValue,crate,addTruck,selectTruck,openPartial,fill,partial,delivery,truckCard,drag};
}
