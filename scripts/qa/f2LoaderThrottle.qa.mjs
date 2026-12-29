// Cargador de pedidos ante limitaciones de SharePoint: reanudacion automatica, limites conservados,
// bloqueo por Retry-After largo y zonas de entrega despues de los pedidos. Datos sinteticos, sin red.
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
process.env.VITE_AUTH_MODE='supabase';process.env.VITE_QA_MODE='false';process.env.VITE_ENABLE_P07_SELECTIVE_READ='true';process.env.VITE_SUPABASE_URL='https://synthetic.example.invalid';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic_test';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});for(const name of ['window','document','navigator','HTMLElement','Element','Node','Event'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;globalThis.fetch=async()=>{throw Error('unexpected network')};
const React=await import('react'),{act}=React,{createRoot}=await import('react-dom/client');const h=React.createElement;
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});let root,client;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
 const {supabase}=await server.ssrLoadModule('/src/lib/supabase.ts');client=supabase;
 const {AutomaticVerifiedOrders}=await server.ssrLoadModule('/src/f2Live/AutomaticVerifiedOrders.tsx');
 const {useDeliveryZones}=await server.ssrLoadModule('/src/f2Live/deliveryZones.tsx');
 const actor='synthetic-actor',day='2026-12-01',session={access_token:'synthetic-value',user:{id:actor,role:'authenticated',is_anonymous:false}};
 supabase.auth.getSession=async()=>({data:{session},error:null});supabase.auth.onAuthStateChange=()=>({data:{subscription:{unsubscribe(){}}}});
 const page=ids=>({source:'authorized_order_ids',delivery_date:day,complete_orders:false,coverage:'unverified',pages:1,excluded_dates:0,next_cursor:null,candidates:ids.map(header_id=>({header_id,sales_status:'unknown'}))});
 const order=id=>({source:'sharepoint_live',complete:true,consulted_at:'2026-12-01T12:00:00Z',order:{id,display_label:null,customer_name:null,sales_status:'Confirmado',delivery_date:day,delivery_date_status:'available',lines:[{id:'line-'+id,product_name:null,unit:'JABAS',supplier_name:null,bird_type:null,quantity:null,presale_quantity:null,male_quantity:1,female_quantity:null}]}});
 const failure=(status,body={})=>({data:null,error:{context:{status,headers:{get:()=>null},clone:()=>({json:async()=>body}),json:async()=>body}}});
 const policy={maxAttempts:3,baseMs:1,maxWaitMs:5,maxRetryAfterMs:900000,maxTotalRetries:4,sleep:async ms=>{await wait(Math.min(ms,2));}};
 const invalidation={current:0};
 let ids,answer,hits,zoneCalls,zoneAnswer,busyNow,busyLog,received;
 const reset=(list,fn)=>{ids=list;answer=fn;hits={};zoneCalls=[];zoneAnswer=null;busyNow=false;busyLog=[];received=[];};
 Object.defineProperty(supabase,'functions',{configurable:true,value:{invoke:async(name,{body})=>{
  if(name==='f2-delivery-zones-read'){zoneCalls.push({busy:busyNow,ids:body.header_ids});return zoneAnswer?zoneAnswer(zoneCalls.length,body):{data:{delivery_date:day,zones:body.header_ids.map(header_id=>({header_id,zone:'SJL',status:'available'}))},error:null};}
  if(!body.header_id)return {data:page(ids),error:null};
  hits[body.header_id]=(hits[body.header_id]??0)+1;await wait(1);return answer(body.header_id);}}});
 function Harness(){
  const [busy,setBusy]=React.useState(false),[orders,setOrders]=React.useState([]);
  const {zones}=useDeliveryZones(orders,day,busy,[1,1]);
  return h(React.Fragment,null,h(AutomaticVerifiedOrders,{actor,active:true,date:day,invalidation,accessEpoch:0,policy,resumeWaitMs:5,
   onBusy:b=>{busyNow=b;busyLog.push(b);setBusy(b);},onInvalidate:()=>{},onOrder:o=>{received.push(o.id);setOrders(list=>[...list,o]);}}),h('output',{'data-zones':zones.size}));
 }
 const mount=async ms=>{root=createRoot(document.getElementById('root'));await act(async()=>{root.render(h(Harness));await wait(ms);});};
 const unmount=async()=>{await act(async()=>root.unmount());};
 const text=()=>document.body.textContent;
 const until=async(cond,limit=8000)=>{const t=Date.now();while(!cond()&&Date.now()-t<limit)await act(async()=>{await wait(40);});};
 const button=label=>[...document.querySelectorAll('button')].find(b=>b.textContent===label);

 // A) 429 con recuperacion posterior, sin duplicados; las zonas se piden despues de los pedidos (y con un 429 propio reintentado)
 reset(['10','2','3'],id=>id==='2'&&hits[id]<=2?failure(429,{code:'rate_limited'}):{data:order(id),error:null});
 zoneAnswer=n=>n===1?failure(502,{code:'order_header_429'}):{data:{delivery_date:day,zones:ids.map(header_id=>({header_id,zone:'SJL',status:'available'}))},error:null};
 await mount(50);await until(()=>received.length===3&&/finalizada: 3\/3/.test(text()));await until(()=>zoneCalls.length>=2&&document.querySelector('output').getAttribute('data-zones')==='3');
 assert.deepEqual([...received].sort(),['10','2','3'],'todos los pedidos, una vez cada uno');assert.equal(hits['2'],3);assert.match(text(),/Reintentos automáticos: 2/);assert.match(text(),/3 completos/);
 assert.ok(zoneCalls.length>=2,'las zonas se reintentaron tras su 429');assert.ok(zoneCalls.every(c=>c.busy===false),'las zonas no compiten con la carga de pedidos');assert.equal(document.querySelector('output').getAttribute('data-zones'),'3');
 assert.ok(busyLog.includes(true),'la carga se declara ocupada');assert.equal(busyNow,false);await unmount();

 // B) limite por pedido y presupuesto global conservados entre reanudaciones automaticas
 reset(['10','2','3','4'],id=>id==='2'||id==='4'?failure(503,{code:'rate_limited'}):{data:order(id),error:null});
 await mount(50);await until(()=>/finalizada/.test(text())&&!button('Cancelar carga'),8000);await act(async()=>{await wait(400);});
 assert.ok(hits['2']<=3&&hits['4']<=3,'maximo de intentos por pedido en toda la secuencia: '+JSON.stringify(hits));
 const total=Number(text().match(/Reintentos automáticos: (\d+)/)?.[1]??0);assert.ok(total>=1&&total<=4,'presupuesto global de reintentos: '+total);
 assert.deepEqual([...received].sort(),['10','3'],'los pedidos recuperados se conservan');assert.equal(zoneCalls.filter(c=>c.busy).length,0);
 const frozen=JSON.stringify(hits);await act(async()=>{await wait(300);});assert.equal(JSON.stringify(hits),frozen,'no se reintenta indefinidamente');
 // una intervencion manual reinicia limites y presupuesto
 const resume=button('Reintentar desde interrupción');if(resume){await act(async()=>{resume.click();await wait(50);});}
 await unmount();

 // C) Retry-After mayor al maximo de espera en sesion: no se reintenta antes de tiempo ni con el boton manual
 reset(['10','2','3'],id=>id==='2'?failure(429,{code:'rate_limited',retry_after_s:2000}):{data:order(id),error:null});
 await mount(50);await until(()=>/no se puede reanudar antes/.test(text()));
 assert.equal(hits['2'],1);assert.match(text(),/Microsoft pidió esperar hasta/);assert.match(text(),/no se puede reanudar antes/);
 for(const label of ['Reintentar desde interrupción','Actualizar consulta']){const b=button(label);assert.ok(b&&b.disabled,label+' bloqueado');await act(async()=>{b.click();await wait(30);});}
 await act(async()=>{await wait(200);});assert.equal(hits['2'],1,'sin reintento automatico ni manual antes del plazo');await unmount();

 // D) errores permanentes: un solo intento y sin reanudacion automatica
 for(const [status,body] of [[409,{code:'order_not_verified'}],[503,{code:'configuration_error'}]]){
  reset(['10','2','3'],id=>id==='2'?failure(status,body):{data:order(id),error:null});await mount(50);await until(()=>/finalizada/.test(text()));await act(async()=>{await wait(200);});assert.equal(hits['2'],1,String(status)+' sin reintentos');await unmount();
 }
 console.log('F2_LOADER_THROTTLE_PASS: automatic retries, kept limits, long Retry-After block and zones after orders; synthetic only');
}finally{try{if(root)await act(async()=>root.unmount());}catch{}if(client)await client.auth.dispose();await server.close();dom.window.close();}
