import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';import {createServer} from 'vite';import {boardDriver} from './f2T2BoardDriver.mjs';
process.env.VITE_SUPABASE_URL='https://synthetic.example.invalid';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
for(const n of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent','HTMLInputElement','HTMLSelectElement'])Object.defineProperty(globalThis,n,{value:dom.window[n],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'),{act}=React,{createRoot}=await import('react-dom/client');
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});let root,client;
try{
 const {supabase}=await server.ssrLoadModule('/src/lib/supabase.ts');client=supabase;
 const data={sites:[{id:'site-a',name:'Bambues',is_active:true}],f2_vehicles:[],f2_drivers:[],f2_vehicle_sites:[],f2_driver_sites:[],f2_driver_vehicle_assignments:[]};let counter=0,rejectNext=null;
 supabase.from=table=>{let op='',payload={},filters=[];
  const q={select(){return Promise.resolve({data:structuredClone(data[table]),error:null})},insert(x){op='insert';payload=x;return q},update(x){op='update';payload=x;return q},eq(k,v){filters.push([k,v]);return q},is(k,v){filters.push([k,v]);return q},then(resolve,reject){try{if(rejectNext){const error=rejectNext;rejectNext=null;return Promise.resolve({error}).then(resolve,reject);}if(op==='insert'){const row={...payload};if(['f2_vehicles','f2_drivers','f2_driver_vehicle_assignments'].includes(table))row.id='id-'+ ++counter;if(table==='f2_vehicles')row.status='active';if(table==='f2_drivers')row.status='active';if(table==='f2_driver_vehicle_assignments'){row.started_at='2026-12-21';row.ended_at=null}data[table].push(row)}else if(op==='update')for(const row of data[table])if(filters.every(([k,v])=>row[k]===v))Object.assign(row,payload);return Promise.resolve({error:null}).then(resolve,reject)}catch(e){return Promise.reject(e).then(resolve,reject)}}};return q;
 };
 const {T2Masters}=await server.ssrLoadModule('/src/f2Live/T2Masters.tsx');root=createRoot(document.getElementById('root'));await act(async()=>{root.render(React.createElement(T2Masters));await new Promise(r=>setTimeout(r,0))});
 const b=boardDriver(act,5),input=name=>document.querySelector('[aria-label="'+name+'"]');
 const submit=async name=>{const el=input(name);await act(async()=>{el.closest('form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await new Promise(r=>setTimeout(r,15))})};
 await b.setValue(input('Placa T2'),'ABC-123');await b.setValue(input('Capacidad en jabas T2'),'80');await submit('Placa T2');
 await b.setValue(input('Nombre del chofer T2'),'Ana QA');await b.setValue(input('Documento del chofer T2'),'QA-1');await submit('Nombre del chofer T2');
 assert.equal(data.f2_vehicles[0].capacity_crates,80);assert.equal(data.f2_drivers[0].document_number,'QA-1');
 await b.setValue(input('Placa ABC-123'),'ABC-456');await b.setValue(input('Capacidad ABC-123'),'90');await submit('Placa ABC-123');assert.equal(data.f2_vehicles[0].plate,'ABC-456');assert.equal(data.f2_vehicles[0].capacity_crates,90);
 await b.setValue(input('Estado vehículo ABC-456'),'maintenance');assert.equal(data.f2_vehicles[0].status,'maintenance');await b.setValue(input('Estado vehículo ABC-456'),'active');
 let avail=()=>[...document.querySelectorAll('button')].filter(x=>x.textContent==='Bambues: no disponible');
 await b.press(avail()[0],'sede vehículo');await b.press(avail()[0],'sede chofer');
 await b.setValue(input('Sede de relación T2'),'site-a');await b.setValue(input('Chofer de relación T2'),data.f2_drivers[0].id);await b.setValue(input('Vehículo de relación T2'),data.f2_vehicles[0].id);
 await b.press(b.text('Registrar relación'),'registrar');assert.equal(data.f2_driver_vehicle_assignments.length,1);
 await b.press(b.text('Finalizar'),'finalizar');assert.ok(data.f2_driver_vehicle_assignments[0].ended_at);assert.match(document.body.textContent,/Finalizada/);
 // Los rechazos de concurrencia no se anuncian como guardados ni modifican el formulario.
 for(const error of [{code:'P0001',message:'F2_SITE_RETRY'},{code:'55P03',message:'lock unavailable'},{code:'40P01',message:'deadlock detected'}]){
  await b.setValue(input('Placa T2'),'RETRY-01');await b.setValue(input('Capacidad en jabas T2'),'12');rejectNext=error;const before=data.f2_vehicles.length;await submit('Placa T2');
  assert.match(document.querySelector('[role="status"]').textContent,/cambio concurrente.*vuelva a intentar/);assert.equal(data.f2_vehicles.length,before);assert.equal(input('Placa T2').value,'RETRY-01');
 }
 console.log('F2_T2_MASTERS_UI_PASS: alta, capacidad, sedes, relación e historial');
}finally{if(root)await act(async()=>root.unmount());if(client)await client.auth.dispose();await server.close();dom.window.close()}
