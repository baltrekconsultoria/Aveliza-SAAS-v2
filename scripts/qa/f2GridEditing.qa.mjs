import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';import {createServer} from 'vite';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});for(const name of ['window','document','navigator','HTMLElement','Element','Node','Event','HTMLInputElement'])Object.defineProperty(globalThis,name,{value:name==='window'?dom.window:dom.window[name],configurable:true,writable:true});globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});let root;
try{
 const React=await import('react'),{act}=React,{createRoot}=await import('react-dom/client');
 const {SalesDemandGrid,emptyGrid,parseGrid}=await server.ssrLoadModule('/src/f2Live/SalesDemandGrid.tsx');
 const line=(id,extra)=>({id,product_name:'Pollo',supplier_name:'PROV',unit:'JABAS',quantity:null,male_quantity:null,female_quantity:null,presale_quantity:null,bird_type:'Pollo',...extra});
 const order=(id,name,extra)=>({id,display_label:'P-'+id,customer_name:name,sales_status:'Confirmado',verified_at:'2026-01-01T00:00:00Z',lines:[line('l'+id,extra)]});
 const orders=[order('1','UNO',{male_quantity:10}),order('2','DOS',{female_quantity:4}),order('3','TRES',{male_quantity:2,supplier_name:'SIN CARGA'})];
 const zones=new Map([['1',{zone:'NORTE',status:'available'}],['2',{zone:'NORTE',status:'available'}],['3',{zone:'SUR',status:'available'}]]);
 let grid=emptyGrid(),saves=0,flex=false,save={dirty:false,busy:false,failed:false,restoring:false,notice:''};
 const paint=async()=>act(async()=>root.render(React.createElement(SalesDemandGrid,{orders,date:'2026-01-01',zones,grid,sexRedistribution:flex,onChange:next=>{grid=next;},save:{...save,onSave:()=>saves++},supply:[{id:'r',route:'R',supplier:'PROV',product:'Pollo Macho',crates:50},{id:'s',route:'R2',supplier:'OTRO',product:'Pollo Macho',crates:5}]})));
 root=createRoot(document.getElementById('root'));await paint();
 const q=label=>document.querySelector('[aria-label="'+label+'"]');
 const click=async element=>{assert.ok(element);await act(async()=>element.click());await paint();};
 const button=text=>[...document.querySelectorAll('button')].find(b=>b.textContent===text);
 const names=()=>[...document.querySelectorAll('tr[data-order]')].map(tr=>tr.dataset.order).join();
 // Columnas: programados en la jornada y, además, el proveedor que aún tiene cantidades, señalado.
 const headers=[...document.querySelectorAll('thead th')].map(th=>th.textContent);
 assert.ok(headers.includes('PROV')&&headers.includes('OTRO')&&headers.includes('SIN CARGAsin programación'),headers.join('|'));
 assert.ok(headers.includes('Nombre del cliente')&&headers.includes('Teléfono'));
 // Orden individual y de grupos.
 assert.equal(names(),'1,2,3');await click(q('Bajar UNO'));assert.equal(names(),'2,1,3');
 await click(q('Subir zona SUR'));assert.equal(names(),'3,2,1');assert.deepEqual(grid.zones,['SUR','NORTE']);assert.deepEqual(parseGrid(grid),grid);
 // Arrastre táctil: soltar un pedido sobre otro de su zona, y una zona sobre otra.
 const dragTo=async(handle,target)=>{document.elementFromPoint=()=>document.querySelector(target);const event=type=>new dom.window.MouseEvent(type,{bubbles:true});await act(async()=>{handle.dispatchEvent(event('pointerdown'));handle.dispatchEvent(event('pointerup'))});await paint();};
 await dragTo(q('Arrastrar UNO'),'tr[data-order="2"]');assert.equal(names(),'3,1,2');
 await dragTo(q('Arrastrar zona NORTE'),'tr[data-zone="SUR"]');assert.equal(names(),'1,2,3');
 // Teclado táctil: se escribe, se aplica y respeta lo pedido.
 const male='UNO Pollo · OTRO M';await act(async()=>q(male).focus());await paint();
 const pad=()=>q('Cantidad');assert.ok(pad());const digit=d=>[...pad().querySelectorAll('button')].find(b=>b.textContent===d);
 await click(digit('3'));await click(button('Aplicar'));assert.match(document.body.textContent,/Supera lo pedido/);
 await click(button('Cerrar'));await act(async()=>q('UNO Pollo · PROV M').focus());await paint();await click(digit('7'));await click(button('Aplicar'));
 assert.equal(q('UNO Pollo · PROV M').value,'7');assert.equal(pad(),null);
 // Sin la redistribución habilitada no se ofrece el otro sexo; habilitada, conserva el total.
 assert.equal(q('UNO Pollo · PROV H'),null);flex=true;await paint();
 const set=async(label,value)=>{const input=q(label);assert.ok(input,label);await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}))});await paint();};
 await set('UNO Pollo · PROV H','3');assert.equal(q('UNO Pollo · PROV H').value,'3');
 // Alterar el total M+H, al alza o a la baja: el cambio se aplica, la alerta exige confirmar y sin confirmar no se puede guardar.
 const alerta=()=>q('Confirmar cambio del total');const guardar=()=>button('Guardar cambios');
 save={...save,dirty:true};await paint();assert.equal(guardar().disabled,false);
 await set('UNO Pollo · PROV H','4');assert.match(alerta().textContent,/ALERTA: el total M\+H pasaría de 10 \(pedido\) a 11 \(\+1\)/);
 assert.equal(guardar().disabled,true);assert.match(q('Estado del guardado').textContent,/Confirme el cambio de total M\+H de 1 línea/);assert.equal(grid.confirmed,undefined);
 await click(button('Confirmar cambio de total'));
 assert.equal(q('UNO Pollo · PROV H').value,'4');assert.equal(alerta(),null);assert.equal(guardar().disabled,false);
 assert.equal(grid.confirmed.length,1);assert.deepEqual({...grid.confirmed[0],at:'x'},{orderId:'1',lineId:'l1',original:10,modified:11,difference:1,by:'operador',at:'x'});
 assert.deepEqual(parseGrid(grid),grid);assert.match(document.body.textContent,/Total M\+H alterado: pedido 10 → 11 \(\+1\)/);
 assert.equal(orders[0].lines[0].female_quantity,null);assert.equal(orders[0].lines[0].male_quantity,10);
 // Volver al total pedido retira la alerta y la confirmación.
 await set('UNO Pollo · PROV H','3');assert.equal(grid.confirmed,undefined);assert.equal(alerta(),null);
 // Disminución: también alerta, exige confirmar y se registra con diferencia negativa.
 await set('UNO Pollo · PROV H','1');assert.match(alerta().textContent,/pasaría de 10 \(pedido\) a 8 \(-2\)/);assert.equal(guardar().disabled,true);
 await click(button('Confirmar cambio de total'));assert.equal(guardar().disabled,false);
 assert.deepEqual({...grid.confirmed[0],at:'x'},{orderId:'1',lineId:'l1',original:10,modified:8,difference:-2,by:'operador',at:'x'});
 assert.deepEqual(parseGrid(grid),grid);assert.match(document.body.textContent,/pedido 10 → 8 \(-2\)/);
 // Cambiar de nuevo el total invalida la confirmación anterior; volver al pedido la retira.
 await set('UNO Pollo · PROV H','2');assert.ok(alerta());assert.equal(guardar().disabled,true);
 await set('UNO Pollo · PROV H','3');assert.equal(grid.confirmed,undefined);assert.equal(alerta(),null);
 save={...save,dirty:false};await paint();
 await set('UNO Pollo · PROV H','a');assert.match(document.body.textContent,/número entero/);
 // Guardado: botón y estado según lo confirmado por el servidor.
 assert.equal(button('Guardar cambios').disabled,true);save={...save,dirty:true};await paint();await click(button('Guardar cambios'));assert.equal(saves,1);
 save={...save,failed:true,notice:'Motivo sintético.'};await paint();assert.match(q('Estado del guardado').textContent,/NO GUARDADO\. Motivo sintético/);
 save={dirty:false,busy:false,failed:false,restoring:true,notice:''};await paint();assert.match(q('Estado del guardado').textContent,/Recuperando/);assert.equal(q('UNO Pollo · PROV M').readOnly,true);
 console.log('F2_GRID_EDITING_PASS: day columns, order and zone reordering, touch keypad, M/H flag and save states');
}finally{if(root){const React=await import('react');await React.act(async()=>root.unmount());}await server.close();dom.window.close()}
