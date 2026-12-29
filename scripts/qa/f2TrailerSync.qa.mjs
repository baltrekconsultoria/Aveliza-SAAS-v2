import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';import {createServer} from 'vite';
process.env.VITE_AUTH_MODE='supabase';process.env.VITE_QA_MODE='false';process.env.VITE_ENABLE_F2_EVAL_PERSISTENCE='true';process.env.VITE_SUPABASE_URL='https://synthetic.example.invalid';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic_test';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});for(const name of ['window','document','navigator','HTMLElement','Element','Node','Event','HTMLInputElement','HTMLSelectElement','sessionStorage'])Object.defineProperty(globalThis,name,{value:name==='window'?dom.window:dom.window[name],configurable:true,writable:true});globalThis.IS_REACT_ACT_ENVIRONMENT=true;globalThis.fetch=async()=>{throw Error('unexpected network')};
const React=await import('react'),{act}=React,{createRoot}=await import('react-dom/client');const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});let root,client;
try{
 const {supabase}=await server.ssrLoadModule('/src/lib/supabase.ts');client=supabase;
 const {EvaluationPersistenceControls}=await server.ssrLoadModule('/src/f2Live/EvaluationPersistenceControls.tsx');
 const {TrailerSchedule}=await server.ssrLoadModule('/src/f2Live/TrailerSchedule.tsx');
 const actor='00000000-0000-4000-8000-000000000001',day='2026-12-01',session={user:{id:actor,role:'authenticated',is_anonymous:false},access_token:'synthetic'};
 supabase.auth.getSession=async()=>({data:{session},error:null});supabase.auth.onAuthStateChange=()=>({data:{subscription:{unsubscribe(){}}}});
 const guide=(number,by='u-2')=>({type:'guide',routeId:'rt',at:'2026-12-01T12:00:00Z',by,number,gross:null,net:null});
 // Servidor sintético: control de revisión como el real; `hold` retiene la respuesta de un guardado.
 let stored={revision:1,payload:{plans:[],captures:[],history:[],trailers:[],trailerEvents:[guide('G-0')]}},writes=0,hold=null,broken=false;
 supabase.rpc=(name,args)=>({abortSignal:async()=>{
  if(name==='f2_eval_session_load')return {data:{mode:'evaluation',day,revision:stored.revision,payload:structuredClone(stored.payload)},error:null,status:200};
  if(name==='f2_eval_day_shared')return {data:true,error:null,status:200};
  if(name!=='f2_eval_session_save')return {data:null,error:{code:'unexpected'},status:500};
  if(hold)await hold.promise;
  if(broken)return {data:null,error:{code:'TIMEOUT'},status:503};
  if(args.p_expected!==stored.revision)return {data:null,error:{code:'40001',message:'EVAL_REVISION_CONFLICT'},status:409};
  stored={revision:stored.revision+1,payload:structuredClone(args.p_payload)};writes++;return {data:{mode:'evaluation',revision:stored.revision,replayed:false},error:null,status:200};}});
 const rows=[{id:'l-h',routeId:'rt',route:'RT-1',supplier:'PROV',product:'Pollo Hembra',crates:100,storedActualCrates:96,density:8,plate:'ABC-123',trailer:null}];
 function Operator({plans}){
  const [events,setEvents]=React.useState([]),[sync,setSync]=React.useState({stored:0,failed:''}),[signal,setSignal]=React.useState(0),[discarded,setDiscarded]=React.useState([]);
  const snapshot={plans,captures:[],history:[],trailers:[],trailerEvents:events};
  return React.createElement('div',null,
   React.createElement(EvaluationPersistenceControls,{actor,day,auto:true,pristine:!events.length&&!plans.length,snapshot,onDenied:()=>{},onRestore:payload=>{setEvents(payload.trailerEvents??[]);return true},onTrailers:setSync,recoverSignal:signal,onRecovered:setDiscarded}),
   React.createElement(TrailerSchedule,{rows,events,actor:'u-1',onChange:setEvents,sync,discarded,onRecover:()=>setSignal(n=>n+1),onDiscard:()=>setDiscarded([])}));
 }
 const tick=()=>act(async()=>{await new Promise(r=>setTimeout(r,20))});
 let plans=[];const paint=async()=>{await act(async()=>root.render(React.createElement(Operator,{plans})));await tick();};
 root=createRoot(document.getElementById('root'));await paint();await tick();
 const button=label=>[...document.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')??b.textContent)===label);
 const tap=async label=>{assert.ok(button(label),label);await act(async()=>button(label).click());await tick();};
 const type=async(label,value)=>{const input=document.querySelector('input[aria-label="'+label+'"]');assert.ok(input,label);await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}))});};
 const card=()=>document.querySelector('article[aria-label^="Tráiler RT-1 "]'),state=()=>card().querySelector('[data-estado]').textContent;
 const register=async number=>{await tap('Guía RT-1');await type('Número de guía',number);await tap('Guardar guía');};
 const gate=()=>{let release;const promise=new Promise(r=>{release=r});hold={promise};return async()=>{hold=null;release();await tick();await tick();};};

 assert.match(card().textContent,/Guardado en el servidor/);assert.equal(writes,0);
 // Pendiente mientras no responde el servidor; guardado solo al confirmar.
 let release=gate();await register('G-1');
 assert.match(card().textContent,/Cambios pendientes de guardar/);assert.doesNotMatch(card().textContent,/Guardado en el servidor/);
 await release();assert.match(card().textContent,/Guardado en el servidor/);assert.equal(writes,1);
 await tap('Registrar recepción RT-1');await type('Jabas recibidas 1','96');await tap('Guardar recepción');assert.equal(writes,2);
 // Otro operador guarda antes: el cierre no se presenta como hecho ni reemplaza lo suyo.
 stored={revision:stored.revision+1,payload:{...stored.payload,trailerEvents:[...stored.payload.trailerEvents,guide('G-OTRO')]}};
 const theirs=JSON.stringify(stored);
 release=gate();await tap('Cerrar tráiler RT-1');await tap('Confirmar cierre');
 assert.equal(state(),'Cierre sin confirmar');assert.doesNotMatch(card().textContent,/Tráiler cerrado|cerrado el/);
 await release();
 assert.equal(state(),'Cierre no guardado');assert.match(card().querySelector('[role="alert"]').textContent,/NO GUARDADO.*Cierre del tráiler/);
 assert.equal(JSON.stringify(stored),theirs);
 // Recuperar: se ve lo del otro operador y lo no guardado queda a la vista.
 await tap('Recuperar versión vigente');
 assert.equal(state(),'Abierto');assert.match(card().textContent,/Guía G-OTRO/);
 assert.match(card().querySelector('[role="alert"]').textContent,/vuelva a registrar.*Cierre del tráiler/);assert.equal(JSON.stringify(stored),theirs);
 await tap('Descartar aviso');assert.equal(card().querySelector('[role="alert"]'),null);
 // Resultado incierto: tampoco se da por guardado y lo escrito después no se pierde.
 broken=true;await register('G-2');
 assert.match(card().textContent,/SIN CONFIRMAR/);assert.doesNotMatch(card().textContent,/Guardado en el servidor/);
 await register('G-3');assert.match(card().textContent,/Recupere la versión vigente antes de registrar/);
 assert.equal(document.querySelector('input[aria-label="Número de guía"]').value,'G-3');await tap('Guía RT-1');
 // Con otros cambios sin guardar, recuperar no los reemplaza.
 broken=false;plans=[{id:'local'}];await paint();await tap('Recuperar versión vigente');
 assert.match(document.body.textContent,/Hay cambios sin guardar fuera de los tráileres/);assert.match(card().textContent,/G-2/);
 plans=[];await paint();await tap('Recuperar versión vigente');
 assert.match(card().querySelector('[role="alert"]').textContent,/Guía G-2/);await tap('Descartar aviso');
 await tap('Cerrar tráiler RT-1');await tap('Confirmar cierre');await tick();
 assert.equal(state(),'Cerrado');assert.match(card().textContent,/Guardado en el servidor/);assert.equal(stored.payload.trailerEvents.at(-1).type,'close');
 // Recargar u otro operador: el cierre confirmado sigue sin controles de edición.
 await act(async()=>root.unmount());root=createRoot(document.getElementById('root'));await paint();await tick();
 assert.equal(state(),'Cerrado');assert.match(card().textContent,/recepción, jabas y guía bloqueadas/);
 for(const prefix of ['Registrar recepción','Guía ','Configurar jabas','Cerrar tráiler'])assert.equal(card().querySelector('button[aria-label^="'+prefix+'"]'),null,prefix);
 console.log('F2_TRAILER_SYNC_PASS: pending, saved, rejected, recovery and confirmed close');
}finally{if(root)await act(async()=>root.unmount());if(client)await client.auth.dispose();await server.close();dom.window.close()}
