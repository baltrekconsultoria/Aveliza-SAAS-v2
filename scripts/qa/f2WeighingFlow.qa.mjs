import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';import {createServer} from 'vite';
process.env.VITE_AUTH_MODE='supabase';process.env.VITE_QA_MODE='false';process.env.VITE_ENABLE_F2_EVAL_PERSISTENCE='true';process.env.VITE_SUPABASE_URL='https://synthetic.example.invalid';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic_test';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});for(const name of ['window','document','navigator','HTMLElement','Element','Node','Event','HTMLInputElement','HTMLSelectElement','sessionStorage'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});globalThis.IS_REACT_ACT_ENVIRONMENT=true;globalThis.requestAnimationFrame=f=>{f();return 1};globalThis.fetch=async()=>{throw Error('unexpected network')};
const React=await import('react'),{act}=React,{createRoot}=await import('react-dom/client');const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});let root,client;
try{
 const {supabase}=await server.ssrLoadModule('/src/lib/supabase.ts');client=supabase;const {SalesWorkspace}=await server.ssrLoadModule('/src/f2Live/SalesWorkspace.tsx');
 const actor='00000000-0000-4000-8000-000000000001',day='2026-12-01',line='00000000-0000-4000-8000-000000000003',current={user:{id:actor,role:'authenticated',is_anonymous:false},access_token:'synthetic'};
 supabase.auth.getSession=async()=>({data:{session:current},error:null});supabase.auth.onAuthStateChange=()=>({data:{subscription:{unsubscribe(){}}}});
 let saved=null,revision=0;
 supabase.rpc=(name,args)=>({abortSignal:async()=>name==='f2_eval_session_load'?{data:{mode:'evaluation',day,revision,payload:saved},error:null,status:200}:name==='f2_eval_session_save'?(saved=args.p_payload,revision++,{data:{mode:'evaluation',revision,replayed:false},error:null,status:200}):{data:null,error:{code:'unexpected'},status:500}});
 Object.defineProperty(supabase,'functions',{configurable:true,value:{invoke:async(_,{body})=>body.delivery_date?{error:null,data:{source:'sharepoint_date_candidates',delivery_date:day,complete_orders:false,pages:1,excluded_dates:0,coverage:'unverified',candidates:[{header_id:'1',sales_status:'confirmed'}]}}:{error:null,data:{source:'sharepoint_live',consulted_at:'2026-12-01T12:00:00Z',complete:true,order:{id:'1',display_label:'PED-QA',customer_name:'CLIENTE-QA',sales_status:'Confirmado',delivery_date:day,delivery_date_status:'available',lines:[{id:line,product_name:'PRODUCTO-QA',supplier_name:null,bird_type:null,unit:'JABAS',quantity:5,male_quantity:0,female_quantity:0,presale_quantity:null}]}}}}});
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 let setView;function Host(){const [view,v]=React.useState('weighing');setView=v;return React.createElement(SalesWorkspace,{actor,view,canPlan:true,onNavigate:v})}
 root=createRoot(document.getElementById('root'));await act(async()=>root.render(React.createElement(Host)));
 const text=()=>document.body.textContent;
 const find=t=>[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===t||x.textContent.trim().startsWith(t));
 const click=async t=>act(async()=>{const b=find(t);assert.ok(b,'button '+t);assert.ok(!b.disabled,'disabled '+t);b.click();await wait(15)});
 const setValue=async(el,v)=>act(async()=>{assert.ok(el,'control');const proto=el.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,v);el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));await wait(15)});
 const dump=label=>console.log('--- '+label+'\n'+text().replace(/\s+/g,' ').slice(0,3500));
 // 0. Sin asignaciones: la interfaz debe explicar el prerrequisito
 assert.match(text(),/Cree una asignación/);
 await act(async()=>setView('dispatch'));
 const date=document.querySelector('input[aria-label="Jornada operacional"]');await setValue(date,day);await act(async()=>{await wait(40)});assert.match(text(),/PED-QA/);
 await setValue(document.querySelector('input[aria-label="Nueva referencia de tráiler"]'),'CAMION-QA');await click('Agregar tráiler');
 await click('PED-QA');await click('Preparar asignación a CAMION-QA');
 await setValue(document.querySelector('select[aria-label="Línea para asignación parcial"]'),line);await setValue(document.querySelector('select[aria-label="Tipo de jaba parcial"]'),'JA');await setValue(document.querySelector('input[aria-label="Jabas de asignación parcial"]'),'5');
 await click('Confirmar asignación');assert.match(text(),/Asignación de 5 jabas preparada/);
 await act(async()=>setView('weighing'));
 assert.doesNotMatch(text(),/Sin asignaciones en esta sesión/);assert.doesNotMatch(text(),/Sin cliente marcado/);assert.match(text(),/Active las lecturas simuladas/);
 await click('Activar lecturas simuladas');await act(async()=>{await wait(1500)});
 const pad=async digits=>{for(const d of digits)await click(d);await click('Confirmar')};
 await click('Editar Jabas');await pad('2');await click('Editar Tara kg');await pad('6');
 assert.match(text(),/Jabas2/);
 const capturar=[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith('Capturar BAL-01'));assert.ok(capturar&&!capturar.disabled,'capture enabled');
 await act(async()=>{capturar.click();await wait(20)});
 assert.match(text(),/Pesada simulada · 2 jabas/);
 assert.match(text(),/Pendiente de pesar: 3 jabas/);
 // Guardar y recuperar
 await click('Consultar revisión');assert.match(text(),/Ya puede guardar/);await click('Guardar evaluación');assert.equal(revision,1);assert.equal(saved.plans.length,1);assert.equal(saved.captures.length,1);assert.equal(saved.captures[0].source,'simulator');assert.equal(saved.captures[0].crates,2);
 await act(async()=>{root.unmount()});root=createRoot(document.getElementById('root'));await act(async()=>root.render(React.createElement(Host)));
 await act(async()=>setView('dispatch'));const date2=document.querySelector('input[aria-label="Jornada operacional"]');await setValue(date2,day);await act(async()=>{await wait(40)});
 await click('Consultar y recuperar');await act(async()=>setView('weighing'));
 assert.match(text(),/CLIENTE-QA/);assert.match(text(),/Programadas: 5 jabas/);assert.match(text(),/Pendiente de pesar: 3 jabas/);assert.doesNotMatch(text(),/Sin asignaciones en esta sesión/);
 console.log('F2_WEIGHING_FLOW_PASS: assign, select, capture, ticket, save and recover');
}finally{if(root)await act(async()=>root.unmount());if(client)await client.auth.dispose();await server.close();dom.window.close()}
