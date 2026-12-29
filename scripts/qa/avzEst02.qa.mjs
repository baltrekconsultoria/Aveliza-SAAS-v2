// AVZ-EST-02 (JSDOM): estados de la ruta del chofer, jornada recordada por usuario, aviso de registros sin enviar y
// relectura de módulos de ticket. Datos sintéticos; el servidor es un doble en memoria.
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost/'});
for(const key of ['window','document','navigator','localStorage','HTMLElement','Element','Node','Event','MouseEvent','HTMLInputElement'])Object.defineProperty(globalThis,key,{value:dom.window[key],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'),{createRoot}=await import('react-dom/client'),{act}=React,h=React.createElement;
const fake={name:'fake-supabase',enforce:'pre',resolveId:id=>/\/lib\/supabase$/.test(id)?'\0fake-supabase':null,load:id=>id==='\0fake-supabase'?'export const supabase={rpc:(...a)=>globalThis.__rpc(...a)};':null};
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error',plugins:[fake]});
try{
 const M='/src/features/driverRepartoT2/mobile/';
 const {ConnectedDeliveryApp}=await server.ssrLoadModule(M+'ConnectedDeliveryApp.tsx'),{openMemoryStore}=await server.ssrLoadModule(M+'store.ts'),memory=await server.ssrLoadModule(M+'deviceMemory.ts');
 const DeliveryAccess=(await server.ssrLoadModule('/src/f2Live/DeliveryAccess.tsx')).default,{useTicketModules}=await server.ssrLoadModule('/src/f2Live/useTicketModules.ts');
 const tick=()=>act(async()=>{await new Promise(r=>setTimeout(r,30));});
 let root=createRoot(document.getElementById('root'));
 const show=async element=>{await act(async()=>root.render(element));await tick();};
 const fresh=()=>{act(()=>root.unmount());root=createRoot(document.getElementById('root'));};
 const state=()=>document.querySelector('[data-f2-route-state]')?.getAttribute('data-f2-route-state'),text=()=>document.body.textContent;
 const openStore=id=>Promise.resolve(openMemoryStore(id,new Map()));
 const day='2026-12-03',app=(rpc,online=true,userId='u1')=>h(ConnectedDeliveryApp,{userId,day,rpc,openStore,online});
 const none=async()=>({data:{day,ownerId:'u1',routes:[],integrationReady:false},error:null,status:200});

 // 1. Cargando, sin ruta, acceso denegado, error del servidor, sin conexión y reintento.
 await show(app(()=>new Promise(()=>{})));assert.equal(state(),'loading');assert.match(text(),/Buscando su ruta/);
 fresh();await show(app(none));assert.equal(state(),'none');assert.doesNotMatch(text(),/Buscando su ruta/);assert.match(text(),/No tiene una ruta asignada/);
 localStorage.clear();fresh();await show(app(async()=>({data:null,error:{message:'RUT_ROUTE_DENIED',code:'42501'},status:403})));assert.equal(state(),'denied');assert.match(text(),/Acceso denegado/);
 fresh();await show(app(async()=>({data:null,error:{message:'boom'},status:500})));assert.equal(state(),'server');
 let up=false;const flaky=async()=>up?none():({data:null,error:{message:'Failed to fetch'},status:0});
 fresh();await show(app(flaky));assert.equal(state(),'network');assert.match(text(),/Error de conexión/);
 up=true;await act(async()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Volver a consultar').click());await tick();assert.equal(state(),'none');
 localStorage.clear();fresh();await show(app(none,false));assert.equal(state(),'offline');

 // 2. Jornada recordada por usuario; los registros sin enviar de otra jornada se anuncian solo a su dueño.
 localStorage.clear();globalThis.__rpc=async()=>({data:{day,ownerId:'u1',routes:[],integrationReady:false},error:null,status:200});
 memory.rememberDay('u1','2026-12-02');memory.rememberQueue('u1',{day:'2026-11-30',routeId:'r',pending:2,rejected:0});
 const access=userId=>h(DeliveryAccess,{userId,name:'Chofer',onSignOut:async()=>{}});
 const chosen=()=>document.querySelector('[aria-label="Jornada de reparto"]').value;
 fresh();await show(access('u1'));assert.equal(chosen(),'2026-12-02');assert.match(text(),/30\/11\/2026: 2 registro\(s\) sin enviar/);assert.ok(document.querySelector('[data-f2-other-day]'));
 await act(async()=>document.querySelector('[data-f2-queued-day] button').click());await tick();assert.equal(chosen(),'2026-11-30');assert.equal(memory.rememberedDay('u1','x'),'2026-11-30');
 fresh();await show(access('u2'));assert.notEqual(chosen(),'2026-11-30');assert.equal(document.querySelector('[data-f2-queued-day]'),null,'otro usuario no ve la cola ajena');
 memory.rememberQueue('u1',{day:'2026-11-30',routeId:'r',pending:0,rejected:0});assert.deepEqual(memory.queuedRoutes('u1'),[]);

 // 3. Los módulos de ticket se releen al pedirlo, al cambiar lo que los dispara y al volver a la ventana.
 let modules=[];globalThis.__rpc=()=>({abortSignal:async()=>({data:modules.map(m=>({moduleCode:m})),error:null})});
 let hook;const Probe=({trigger})=>{hook=useTicketModules(day,true,trigger);return h('p',null,hook.modules.join(',')||hook.status);};
 fresh();await show(h(Probe,{trigger:'a'}));assert.match(text(),/No hay módulos habilitados/);
 modules=['M1'];await act(async()=>hook.refresh());await tick();assert.equal(text(),'M1');
 modules=['M1','M2'];await show(h(Probe,{trigger:'b'}));assert.equal(text(),'M1,M2');
 modules=['M3'];await act(async()=>window.dispatchEvent(new window.Event('focus')));await tick();assert.equal(text(),'M3');
 console.log('AVZ_EST02_PASS: route states, per-user day and queue memory, ticket module refresh');
}finally{await server.close();}
