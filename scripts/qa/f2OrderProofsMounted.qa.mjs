import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';import {createServer} from 'vite';
process.env.VITE_AUTH_MODE='supabase';process.env.VITE_QA_MODE='false';process.env.VITE_ENABLE_F2_EVAL_PERSISTENCE='true';process.env.VITE_F2_SITE_DAY_READ='true';process.env.VITE_SUPABASE_URL='https://synthetic.example.invalid';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic_test';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});for(const name of ['window','document','navigator','HTMLElement','Element','Node','Event','sessionStorage'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'),{act}=React,{createRoot}=await import('react-dom/client');const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});let root,client;
try{
 const {supabase}=await server.ssrLoadModule('/src/lib/supabase.ts');client=supabase;const {EvaluationPersistenceControls}=await server.ssrLoadModule('/src/f2Live/EvaluationPersistenceControls.tsx');
 const {noteOrderProof}=await server.ssrLoadModule('/src/f2Live/orderProofs.ts');
 const actor='00000000-0000-4000-8000-000000000001',day='2026-12-01',session={user:{id:actor,role:'authenticated',is_anonymous:false},access_token:'synthetic'};
 const events=[];let down=false,revision=0;
 supabase.auth.getSession=async()=>({data:{session},error:null});supabase.auth.onAuthStateChange=()=>({data:{subscription:{unsubscribe(){}}}});
 supabase.rpc=(name)=>({abortSignal:async()=>{events.push(name);if(name==='f2_eval_session_save')revision++;return {data:{mode:'evaluation',day,revision,payload:null},error:null,status:200};}});
 Object.defineProperty(supabase,'functions',{configurable:true,value:{invoke:async(name,{body})=>{assert.equal(name,'p07-verified-order-read');assert.equal(body.scope,'site');events.push('read:'+body.header_id);
  return down?{data:null,error:{context:{status:503,headers:{get:()=>null},clone:()=>({json:async()=>({})})}}}:{data:{logistics_proof:'recorded'},error:null};}}});
 const snapshot={plans:[],captures:[],history:[],trailers:[]};
 const props={actor,day,auto:true,ordersReady:false,pristine:true,snapshot,onRestore:()=>true,onDenied:()=>assert.fail('denied')};
 root=createRoot(document.getElementById('root'));
 const render=async next=>act(async()=>{root.render(React.createElement(EvaluationPersistenceControls,next));await new Promise(r=>setTimeout(r,20));});
 const button=text=>[...document.querySelectorAll('button')].find(b=>b.textContent===text);
 const click=async text=>act(async()=>{button(text).click();await new Promise(r=>setTimeout(r,20));});
 await render(props);assert.deepEqual(events,[],'the stored session is not requested while the orders load');
 await click('Consultar y recuperar');assert.deepEqual(events,[]);assert.match(document.body.textContent,/Espere a que terminen de cargar los pedidos/);
 await render({...props,ordersReady:true});assert.deepEqual(events,['f2_eval_session_load'],'loaded once the orders are settled');
 // An order verified long ago is read again before the stored session is requested.
 noteOrderProof(actor,day,'11',Date.now()-8*60_000);events.length=0;await click('Consultar y recuperar');
 assert.deepEqual(events,['read:11','f2_eval_session_load']);
 events.length=0;await click('Consultar y recuperar');assert.deepEqual(events,['f2_eval_session_load'],'still recent');
 // Saving renews what it refers to; without the source nothing is sent and it can be retried.
 const changed={...props,ordersReady:true,pristine:false,snapshot:{...snapshot,plans:[{id:'p1',orderId:'12'}]}};
 await render(changed);down=true;events.length=0;await click('Guardar evaluación');
 assert.deepEqual(events,['read:12']);assert.equal(Object.keys(sessionStorage).filter(k=>k.startsWith('aveliza:eval-receipt:')).length,0,'no receipt is left pending');assert.ok(sessionStorage.getItem(`aveliza:eval-draft:${actor}:${day}`),'the unsaved work is kept');assert.match(document.body.textContent,/No se envió nada/);
 down=false;events.length=0;await click('Guardar evaluación');assert.deepEqual(events.slice(0,2),['read:12','f2_eval_session_save']);
 console.log('F2_ORDER_PROOFS_MOUNTED_PASS');
}finally{if(root)await act(async()=>root.unmount());if(client)await client.auth.dispose();await server.close();dom.window.close()}
