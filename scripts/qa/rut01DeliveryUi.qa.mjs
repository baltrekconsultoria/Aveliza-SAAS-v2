// AVZ-RUT-01: interfaz móvil (JSDOM) sobre el almacén en memoria: registro sin conexión, fotografías, recarga, conexión recuperada y rechazo.
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost/'});
for(const key of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent','HTMLInputElement','HTMLSelectElement','File','FileReader','Blob'])Object.defineProperty(globalThis,key,{value:dom.window[key],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'),{createRoot}=await import('react-dom/client'),{act}=React;
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
try{
 const {DeliveryMobileApp}=await server.ssrLoadModule('/src/features/driverRepartoT2/mobile/DeliveryMobileApp.tsx'),{openMemoryStore}=await server.ssrLoadModule('/src/features/driverRepartoT2/mobile/store.ts'),{SimulatedDeliveryReceiver}=await server.ssrLoadModule('/src/features/driverRepartoT2/mobile/receiver.ts');
 const A={id:'qa-driver-t2-001',name:'Chofer QA T2'},B={id:'qa-driver-t2-002',name:'Chofer QA B'},backing=new Map(),openStore=id=>Promise.resolve(openMemoryStore(id,backing)),receiver=new SimulatedDeliveryReceiver();
 let root=createRoot(document.getElementById('root'));
 const text=()=>document.body.textContent,tick=()=>act(async()=>{await new Promise(r=>setTimeout(r,20));});
 const mount=async(owner,online)=>{await act(async()=>root.render(React.createElement(DeliveryMobileApp,{owner,openStore,transport:receiver.transportFor(owner.id),online})));await tick();};
 const button=t=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t);
 const click=async el=>{assert.ok(el,'elemento no encontrado');await act(async()=>el.click());await tick();};
 const setInput=async(label,value)=>{const el=document.querySelector('[aria-label="'+label+'"]');assert.ok(el,label);const proto=el.tagName==='SELECT'?dom.window.HTMLSelectElement.prototype:dom.window.HTMLInputElement.prototype;await act(async()=>{Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value);el.dispatchEvent(new dom.window.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));});};
 const attach=async(n,label='Tomar fotografía')=>{const input=document.querySelector('[aria-label="'+label+'"]'),files=Array.from({length:n},(_,i)=>new dom.window.File([new Uint8Array([255,216,255,i,1,2,3,4])],'foto'+i+'.jpg',{type:'image/jpeg'}));Object.defineProperty(input,'files',{value:files,configurable:true});await act(async()=>{input.dispatchEvent(new dom.window.Event('change',{bubbles:true}));});await tick();};
 const save=()=>click(document.querySelector('[data-f2-save]'));
 const stop=id=>click(document.querySelector('[data-f2-stop="'+id+'"]'));

 // Sin conexión: la ruta y los clientes se ven, el estado lo dice y no se puede sincronizar.
 await mount(A,false);
 assert.match(text(),/Mi reparto · Chofer QA T2/);assert.equal(document.querySelector('[data-f2-connectivity]').getAttribute('data-f2-connectivity'),'offline');assert.match(text(),/Sin conexión/);
 assert.equal(document.querySelectorAll('[data-f2-stop]').length,3);assert.match(text(),/Cliente QA Centro/);assert.match(text(),/Sin atender/);
 assert.equal(document.querySelector('[data-f2-sync]').disabled,true);

 // Una sola atención con todos los productos: propone lo programado que hay en el camión.
 const B2='Producto QA B',C3='Producto QA C',val=l=>document.querySelector('[aria-label="'+l+'"]').value;
 await stop('qa-stop-t2-002');await click(button('Entrega'));
 assert.equal(document.querySelectorAll('[data-f2-line]').length,2);assert.deepEqual([val('Aceptado · '+B2),val('Aceptado · '+C3)],['24','12']);assert.equal(document.querySelector('[aria-label="Presentado · '+B2+'"]'),null,'lo presentado se calcula, no se escribe');
 await setInput('Kg · '+B2,'61,5');await setInput('Aves · '+B2,'48');await setInput('Jabas · '+B2,'8');
 await setInput('Aceptado · '+C3,'0');await setInput('Rechazado · '+C3,'12');
 await save();assert.match(document.querySelector('[data-f2-error]').textContent,/motivo del rechazo/);
 await setInput('Motivo del rechazo · '+C3,'Producto fuera de especificación');await save();assert.match(document.querySelector('[data-f2-error]').textContent,/rechazo requiere al menos una fotografía/);
 const PHOTO_C='Fotografía del rechazo · '+C3;
 await attach(2,PHOTO_C);assert.equal(document.querySelectorAll('[data-f2-draft-photos] img').length,2);
 await click(document.querySelector('[aria-label="Quitar '+PHOTO_C.toLowerCase()+' 2"]'));assert.equal(document.querySelectorAll('[data-f2-draft-photos] img').length,1);
 assert.match(document.querySelector('[data-f2-line="qa-sales-line-t2-003"] [data-f2-presented]').textContent,/: 12 jabas/);
 // Varios motivos: deben sumar exactamente lo rechazado.
 await click(document.querySelector('[aria-label="Añadir motivo · '+C3+'"]'));await setInput('Motivo del rechazo · '+C3+' (2)','Jabas golpeadas');await setInput('Cantidad del motivo · '+C3,'7');await setInput('Cantidad del motivo · '+C3+' (2)','4');
 await save();assert.match(document.querySelector('[data-f2-error]').textContent,/deben sumar 12 jabas rechazadas \(suman 11\)/);
 await setInput('Cantidad del motivo · '+C3+' (2)','5');
 await save();assert.match(text(),/Guardado en el dispositivo sin conexión; quedó pendiente de sincronizar/);
 assert.equal(document.querySelector('[data-f2-queue]').getAttribute('data-f2-queue'),'pending','lo guardado sin enviar se anuncia');assert.match(document.querySelector('[data-f2-queue]').textContent,/sin enviar\. Se enviarán al recuperar la conexión/);
 const shown=id=>document.querySelector('[data-f2-summary="'+id+'"]').textContent;
 assert.match(shown('qa-sales-line-t2-002'),/Programado24Cargado24Presentado24Aceptado24Rechazado0No presentado0En el camión0/);
 assert.match(shown('qa-sales-line-t2-003'),/Presentado12Aceptado0Rechazado12No presentado0En el camión12Aún asignado0Devoluciones recolocables12Sin asignar0/);
 assert.equal(button('Entrega').disabled,true,'una única atención por cliente');

 // Devolución posterior y recolocación con procedencia.
 await click(button('Devolución'));await setInput('Producto','qa-sales-line-t2-002');
 await setInput('Cantidad','4');await setInput('Motivo','Jaba mojada');await save();assert.match(document.querySelector('[data-f2-error]').textContent,/devolución requiere al menos una fotografía/);
 const source=[...document.querySelectorAll('[aria-label="Entrega de origen"] option')].find(o=>o.value);await setInput('Entrega de origen',source.value);await attach(1);await save();assert.match(text(),/quedó pendiente/);
 await click(button('Recolocación'));await setInput('Producto','qa-sales-line-t2-002');await setInput('Cantidad','2');await setInput('Cliente receptor','qa-customer-t2-003');await setInput('Motivo','Pedido adicional del cliente sur');
 await save();assert.match(document.querySelector('[data-f2-error]').textContent,/procedencia/);
 const from=[...document.querySelectorAll('[aria-label="Procedencia"] option')].find(o=>/Devolución .* quedan 4/.test(o.textContent));await setInput('Procedencia',from.value);await save();assert.match(text(),/quedó pendiente/);
 assert.match(shown('qa-sales-line-t2-002'),/En el camión2Aún asignado0Devoluciones recolocables2Sin asignar0Devuelto después4Recolocado2/);
 assert.match(shown('qa-sales-line-t2-002'),/: 4 · recolocado 2 a Cliente QA Sur · quedan 2/,'historial de la devolución original');
 await click(button('← Ruta'));assert.match(document.querySelector('[data-f2-stop="qa-stop-t2-002"]').textContent,/Atendido con rechazo · con devolución/);
 assert.match(document.querySelector('[data-f2-pending-count]').textContent,/3 pendiente\(s\)/);

 // Operaciones: estados, hora del dispositivo, fotografías visibles.
 await click(button('Operaciones (5)'));
 const cards=[...document.querySelectorAll('[data-f2-op]')];assert.equal(cards.length,5);assert.ok(cards.every(c=>c.getAttribute('data-f2-state')==='pending'));assert.ok(cards.every(c=>/Hora del dispositivo/.test(c.textContent)));
 assert.equal(document.querySelectorAll('[data-f2-photos] img').length,2,'las fotografías pendientes se ven');
 const ids=cards.map(c=>c.getAttribute('data-f2-op'));assert.equal(new Set(ids).size,5);
 assert.equal(cards.filter(c=>/· atención /.test(c.textContent)).length,3);assert.match(text(),/Procedencia: devolución/);assert.match(text(),/Devolución · por rechazo/);assert.match(text(),/el producto sigue en el camión/);

 // Cerrar y volver a abrir: se desmonta toda la aplicación y se monta de nuevo sobre el mismo almacén.
 await act(async()=>root.unmount());root=createRoot(document.getElementById('root'));
 await mount(A,false);await click(button('Operaciones (5)'));
 assert.deepEqual([...document.querySelectorAll('[data-f2-op]')].map(c=>c.getAttribute('data-f2-op')).sort(),[...ids].sort(),'las operaciones sobreviven');
 assert.equal(document.querySelectorAll('[data-f2-photos] img').length,2,'las fotografías sobreviven');

 // Otro usuario: ni ve ni mezcla.
 await mount(B,false);assert.match(text(),/Mi reparto · Chofer QA B/);assert.match(text(),/Operaciones \(0\)/);assert.match(text(),/0 pendiente\(s\)/);
 await mount(A,false);assert.match(text(),/Operaciones \(5\)/);

 // Recupera la conexión: sincroniza solo; la fotografía local se libera; los estados cambian.
 receiver.rejectIf=e=>e.kind==='RELOCATION'?'Cliente receptor sin crédito (simulado)':null;
 await mount(A,true);
 await tick();await tick(); // al recuperar la conexión se sincroniza solo
 assert.match(text(),/Sincronizadas 2 · rechazadas 1/);
 await click(button('Operaciones (5)'));
 assert.equal(document.querySelectorAll('[data-f2-state="synced"]').length,4);assert.equal(document.querySelectorAll('[data-f2-state="rejected"]').length,1);
 assert.match(document.querySelector('[data-f2-rejection]').textContent,/sin crédito/);assert.equal(document.querySelectorAll('[data-f2-photos] img').length,0);assert.match(text(),/ya no se guardan en el dispositivo/);
 assert.equal(receiver.receivedFor(A.id).length,2);assert.match(document.querySelector('[data-f2-pending-count]').textContent,/0 pendiente\(s\) · 1 rechazada\(s\)/);

 // Rechazo: el saldo local ya no cuenta la recolocación; reintento con el motivo resuelto.
 await click(button('Ruta'));await stop('qa-stop-t2-002');assert.match(document.querySelector('[data-f2-summary="qa-sales-line-t2-002"]').textContent,/En el camión4Aún asignado0Devoluciones recolocables4/);
 receiver.rejectIf=null;await click(button('Operaciones (5)'));await click(document.querySelector('[data-f2-retry]'));
 assert.equal(document.querySelectorAll('[data-f2-state="pending"]').length,1);await click(button('Sincronizar (1)'));
 assert.equal(document.querySelectorAll('[data-f2-state="synced"]').length,5);assert.equal(receiver.receivedFor(A.id).length,3);

 // Conexión que se pierde a mitad: queda pendiente con el motivo y se reintenta sin duplicar.
 await click(button('Ruta'));await stop('qa-stop-t2-003');await click(button('Entrega'));
 receiver.loseResponses=1;await save();await tick();
 await click(button('Operaciones (6)'));assert.match(text(),/Último intento: Se perdió la respuesta del servidor/);assert.equal(document.querySelectorAll('[data-f2-state="pending"]').length,1);
 await click(button('Sincronizar (1)'));assert.equal(document.querySelectorAll('[data-f2-state="synced"]').length,6);assert.equal(receiver.receivedFor(A.id).length,4,'sin duplicados');
 // Sincronizada: no se edita ni se borra; solo se solicita corrección, y las cantidades no cambian.
 assert.equal([...document.querySelectorAll('button')].filter(b=>/Editar|Eliminar|Anular/.test(b.textContent)).length,0);
 const sentBefore=receiver.receivedFor(A.id).length;
 await click(document.querySelector('[data-f2-correct]'));await click(document.querySelector('[data-f2-correct-send]'));assert.match(text(),/Explique qué hay que corregir/);
 await setInput('Qué hay que corregir','La cantidad aceptada no coincide con la guía');await click(document.querySelector('[data-f2-correct-send]'));
 assert.ok(document.querySelector('[data-f2-correction]'));assert.match(text(),/Sin anulación/);assert.equal(receiver.receivedFor(A.id).length,sentBefore,'la solicitud no se envía');
 assert.equal(document.querySelectorAll('[data-f2-state="synced"]').length,6);
 // Cierre de ruta: mismas cantidades, pendientes a la vista y sin cerrar nada.
 await click(button('Cierre'));
 assert.equal(document.querySelectorAll('[data-f2-close-line]').length,4);
 assert.match(document.querySelector('[data-f2-close-pending]').textContent,/Paradas sin resultado: 1 · Cliente QA Norte.*Envíos pendientes: 0.*corrección abiertas: 1/);
 assert.match(document.querySelector('[data-f2-close-line="qa-sales-line-t2-001"]').textContent,/Presentado0.*No presentado—.*En el camión40Aún asignado40/);
 assert.equal(document.querySelector('[data-f2-close]').disabled,true);
 await act(async()=>root.unmount());
 console.log('F2_RUT01_DELIVERY_UI_PASS: mobile route, offline registration with photos, reopen, per-user view, reconnect sync, rejection and retry');
}finally{await server.close();}
