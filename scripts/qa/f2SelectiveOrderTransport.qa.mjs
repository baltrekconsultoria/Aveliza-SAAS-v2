import assert from 'node:assert/strict';
import {createServer} from 'vite';
process.env.VITE_AUTH_MODE='supabase';process.env.VITE_QA_MODE='false';process.env.VITE_SUPABASE_URL='https://synthetic.example.invalid';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic_test';
globalThis.fetch=async()=>{throw Error('unexpected network')};
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
try{
 const {readSelectiveOrders,defaultRetryPolicy,retryDelayMs}=await server.ssrLoadModule('/src/f2Live/selectiveOrderTransport.ts');
 const {createSelectiveOrderSupabasePort}=await server.ssrLoadModule('/src/f2Live/selectiveOrderSupabasePort.ts');
 const day='2026-11-05',actor='synthetic',signal=new AbortController().signal;let session={actor,token:'one'},calls=[];
 const page=(ids,next)=>({source:'authorized_order_ids',delivery_date:day,complete_orders:false,coverage:next?'partial':'unverified',pages:1,excluded_dates:0,next_cursor:next,candidates:ids.map(header_id=>({header_id,sales_status:'unknown'}))});
 const order=id=>({source:'sharepoint_live',complete:true,consulted_at:'2026-12-01T12:00:00Z',order:{id,display_label:null,customer_name:null,sales_status:'Confirmado',delivery_date:day,delivery_date_status:'available',lines:[{id:'line-'+id,product_name:null,unit:'JABAS',supplier_name:null,bird_type:null,quantity:null,presale_quantity:null,male_quantity:1,female_quantity:null}]}});
 const port={enabled:true,actor,session:async()=>session,invoke:async body=>{calls.push(body);if(body.header_id)return body.header_id==='2'?{status:409,data:null,code:'order_not_verified',reasons:['customer_mismatch']}:{status:200,data:order(body.header_id)};return {status:200,data:body.cursor?page(['2'],null):page(['10'],'10')}}};
 let result=await readSelectiveOrders({...port,enabled:false},day,signal,3);assert.deepEqual(result,{ok:false,reason:'disabled'});assert.equal(calls.length,0);
 result=await readSelectiveOrders(port,day,signal,3);assert.equal(result.ok,true);assert.deepEqual(result.orders.map(x=>x.id),['10']);assert.equal(result.rejected,1);assert.deepEqual(result.unverifiedOrders,[{headerId:'2',code:'order_not_verified',reasons:['customer_mismatch']}]);assert.equal(result.coverage,'partial');assert.deepEqual(calls[1],{delivery_date:day,cursor:'10'});assert.deepEqual(calls[2],{header_id:'10',delivery_date:day});
 calls=[];result=await readSelectiveOrders(port,day,signal,1);assert.equal(result.coverage,'partial');assert.equal(result.listTruncated,true);assert.equal(result.orders.length,1);
 result=await readSelectiveOrders(port,day,signal,1,undefined,null,['2']);assert.deepEqual(result,{ok:false,reason:'error'});
 result=await readSelectiveOrders(port,day,signal,1,undefined,null,['1']);assert.deepEqual(result,{ok:false,reason:'denied'});
 result=await readSelectiveOrders(port,day,signal,1,undefined,null,['1','2']);assert.deepEqual(result,{ok:false,reason:'denied'});
 const fortyOne=Array.from({length:41},(_,i)=>String(100+i));let detailCalls=0;
 const bounded={...port,invoke:async body=>body.header_id?(detailCalls++,{status:200,data:order(body.header_id)}):{status:200,data:page(fortyOne,null)}};
 const progress=[];result=await readSelectiveOrders(bounded,day,signal,3,p=>progress.push(p));assert.equal(result.ok,true);assert.equal(result.coverage,'partial');assert.equal(result.orders.length,40);assert.equal(result.nextCursor,'139');assert.equal(result.hasMore,true);assert.equal(detailCalls,40);assert.deepEqual(progress[0],{candidates:41,batchTotal:40,checked:0,verified:0,rejected:0,pending:40,retries:0,waitUntil:null});assert.equal(progress.at(-1).checked,40);
 result=await readSelectiveOrders(bounded,day,signal,3,undefined,'139',['100']);assert.equal(result.ok,true);assert.deepEqual(result.orders.map(x=>x.id),['140']);assert.equal(result.hasMore,false);
 result=await readSelectiveOrders(bounded,day,signal,3,undefined,'139',['999']);assert.deepEqual(result,{ok:false,reason:'denied'});
 const shifted={...port,invoke:async body=>body.header_id?{status:200,data:order(body.header_id)}:{status:200,data:page([...fortyOne.slice(1,6),'1051',...fortyOne.slice(6)],null)}};
 result=await readSelectiveOrders(shifted,day,signal,3,undefined,'139',['101']);assert.equal(result.ok,true);assert.deepEqual(result.orders.map(x=>x.id),['140']);
 let count=0;const denied={...port,invoke:async body=>{count++;return count===1?{status:200,data:page(['10'],'10')}:{status:403,data:null}}};assert.deepEqual(await readSelectiveOrders(denied,day,signal,3),{ok:false,reason:'denied'});
 count=0;const changed={...port,invoke:async body=>{count++;if(count===1)session={actor:'other',token:'two'};return {status:200,data:page(['10'],'10')}}};session={actor,token:'one'};assert.deepEqual(await readSelectiveOrders(changed,day,signal,3),{ok:false,reason:'denied'});
 session={actor,token:'one'};const invalid={...port,invoke:async()=>({status:200,data:page(['10'],'not-last')})};assert.deepEqual(await readSelectiveOrders(invalid,day,signal,3),{ok:false,reason:'error'});
 const revokeDuringDetails={...port,invoke:async body=>body.header_id?(body.header_id==='10'?{status:200,data:order('10')}:{status:403,data:null}):{status:200,data:page(['10','2'],null)}};
 result=await readSelectiveOrders(revokeDuringDetails,day,signal,3);assert.deepEqual(result,{ok:false,reason:'denied'});assert.equal('orders' in result,false,'partial private data must not survive source denial');
 const fast={maxAttempts:3,baseMs:1,maxWaitMs:5,maxRetryAfterMs:1000,maxTotalRetries:10,sleep:async()=>{}};
 for(const failure of [{status:503,data:null},{status:200,data:{}},'throw']){
  const transient={...port,invoke:async body=>!body.header_id?{status:200,data:page(['10','2'],null)}:body.header_id==='10'?{status:200,data:order('10')}:failure==='throw'?Promise.reject(Error('timeout')):failure};
  result=await readSelectiveOrders(transient,day,signal,3,undefined,null,[],undefined,40,4,fast);assert.equal(result.ok,true);assert.equal(result.interrupted,true);assert.equal(result.coverage,'partial');assert.equal(result.nextCursor,'10');assert.equal(result.hasMore,true);assert.deepEqual(result.orders.map(x=>x.id),['10']);
 }
 // Limitaciones de SharePoint: espera, reintento acotado, sin duplicados, sin insistir indefinidamente.
 {const list=['10','2'];const mk=answer=>({...port,invoke:async body=>!body.header_id?{status:200,data:page(list,null)}:answer(body.header_id)});
  const run=(answer,{policy=fast,onOrder,skip=null,attempts=null,sig=signal,ids}={})=>readSelectiveOrders(ids?{...port,invoke:async body=>!body.header_id?{status:200,data:page(ids,null)}:answer(body.header_id)}:mk(answer),day,sig,3,undefined,null,[],onOrder,40,4,policy,skip,attempts);
  // 1) dos 429 y luego éxito: el pedido llega una sola vez y no hay interrupción
  let hits=0;const got=[];result=await run(id=>id==='2'?(++hits<=2?{status:429,data:null}:{status:200,data:order('2')}):{status:200,data:order(id)},{onOrder:o=>got.push(o.id)});
  assert.equal(result.ok,true);assert.equal(result.interrupted,false);assert.equal(result.retries,2);assert.deepEqual([...got].sort(),['10','2']);assert.equal(new Set(got).size,got.length,'sin duplicados');assert.equal(hits,3);assert.equal(result.notBefore,null);
  // 2) siempre 429: se detiene tras maxAttempts, conserva lo recuperado y no insiste
  hits=0;result=await run(id=>id==='2'?(hits++,{status:429,data:null}):{status:200,data:order(id)});
  assert.equal(result.interrupted,true);assert.equal(hits,3);assert.equal(result.retries,2);assert.deepEqual(result.orders.map(x=>x.id),['10']);assert.equal(result.nextCursor,'10');
  // 3) Retry-After se respeta (se espera al menos lo pedido)
  hits=0;const t0=Date.now();
  result=await run(id=>id==='2'?(++hits===1?{status:429,data:null,retryAfter:0.12}:{status:200,data:order('2')}):{status:200,data:order(id)},{policy:{...fast,maxWaitMs:5,sleep:defaultRetryPolicy.sleep}});
  assert.equal(result.interrupted,false);assert.ok(Date.now()-t0>=110,'espera Retry-After aunque supere el tope propio');
  // 4) un Retry-After mayor que el maximo de espera en sesion no se espera ni se reintenta antes de tiempo: queda un 'no antes de'
  hits=0;const before=Date.now();result=await run(id=>id==='2'?(hits++,{status:429,data:null,retryAfter:500}):{status:200,data:order(id)});assert.equal(result.interrupted,true);assert.equal(hits,1);assert.ok(result.notBefore>=before+499000,'no antes de lo pedido por Microsoft');
  // 4b) incluso agotados los intentos, un Retry-After vigente sigue bloqueando
  hits=0;result=await run(id=>id==='2'?(hits++,{status:429,data:null,retryAfter:0.5}):{status:200,data:order(id)},{policy:{...fast,maxAttempts:1}});assert.equal(result.interrupted,true);assert.ok(result.notBefore!==null&&result.notBefore>Date.now());
  // 4c) Retry-After por encima de 60 s se respeta (el tope de 60 s es solo de la espera progresiva propia)
  assert.equal(retryDelayMs({...defaultRetryPolicy},1,120),120000);assert.equal(retryDelayMs({...defaultRetryPolicy},1,null),3000);assert.equal(retryDelayMs({...defaultRetryPolicy},9,null),60000);assert.equal(retryDelayMs({...defaultRetryPolicy},1,901),null);assert.equal(retryDelayMs({...defaultRetryPolicy},1,0),3000);assert.equal(retryDelayMs({...defaultRetryPolicy},2,Number.NaN),6000);
  // 5) al reanudar no se piden de nuevo los pedidos ya recibidos
  const asked=[];result=await readSelectiveOrders(mk(id=>(asked.push(id),{status:200,data:order(id)})),day,signal,3,undefined,null,['10'],undefined,40,4,fast,new Set(['10']));assert.deepEqual(asked,['2']);assert.deepEqual(result.orders.map(x=>x.id),['2']);
  // 6) errores permanentes de verificacion o autorizacion no se reintentan
  for(const [reply,expect] of [[{status:409,data:null},'ok'],[{status:403,data:null},'denied'],[{status:401,data:null},'denied'],[{status:503,data:null,code:'configuration_error'},'ok'],[{status:503,data:null,code:'microsoft_forbidden'},'ok'],[{status:502,data:null,code:'query_shape_invalid'},'ok']]){
   hits=0;result=await run(id=>id==='2'?(hits++,reply):{status:200,data:order(id)});assert.equal(hits,1,'sin reintento para '+reply.status+(reply.code||''));if(expect==='denied')assert.deepEqual(result,{ok:false,reason:'denied'});else assert.equal(result.ok,true);
  }
  hits=0;result=await run(id=>id==='2'?(hits++,{status:503,data:null,code:'rate_limited'}):{status:200,data:order(id)});assert.equal(hits,3,'un 503 de limitacion si se reintenta');
  // 7) cancelar durante la espera termina de inmediato
  const stopper=new AbortController();setTimeout(()=>stopper.abort(),60);const t1=Date.now();
  assert.deepEqual(await run(id=>id==='2'?{status:429,data:null}:{status:200,data:order(id)},{policy:{...fast,baseMs:5000,maxWaitMs:60000,sleep:defaultRetryPolicy.sleep},sig:stopper.signal}),{ok:false,reason:'cancelled'});assert.ok(Date.now()-t1<1500);
  // 8) limite por pedido y presupuesto global se conservan entre reanudaciones
  const attempts=new Map(),loaded=new Set();hits=0;const flaky=id=>id==='2'?(hits++,{status:503,data:null}):{status:200,data:order(id)};
  result=await run(flaky,{ids:['10','2','3'],attempts,onOrder:o=>loaded.add(o.id)});assert.equal(result.interrupted,true);assert.equal(hits,3);assert.equal(attempts.get('2'),3);
  const afterFirst=hits;result=await run(flaky,{ids:['10','2','3'],attempts,skip:new Set(loaded)});assert.equal(hits,afterFirst,'el pedido que agoto sus intentos no se pide otra vez');assert.equal(result.exhausted,1);assert.equal(result.interrupted,false);assert.equal(result.orders.length,0);
  hits=0;result=await run(id=>id==='2'?(hits++,{status:429,data:null}):{status:200,data:order(id)},{policy:{...fast,maxTotalRetries:0}});assert.equal(hits,1,'sin presupuesto no hay reintentos');assert.equal(result.interrupted,true);
  attempts.clear();hits=0;await run(id=>id==='2'?(hits++,{status:429,data:null}):{status:200,data:order(id)},{attempts});assert.equal(attempts.get('2'),3);attempts.set('2',1);await run(id=>id==='2'?(hits++,{status:200,data:order('2')}):{status:200,data:order(id)},{attempts});assert.equal(attempts.has('2'),false,'un exito limpia los intentos');
  assert.equal(retryDelayMs(fast,1,null),1);assert.equal(retryDelayMs({...fast,baseMs:3000,maxWaitMs:60000},3,null),12000);
 }
 // Reloj virtual: el orden de respuestas y esperas no depende de la resolucion de los temporizadores de cada equipo.
 const onVirtualClock=async run=>{
  const realNow=Date.now,queue=[];let now=realNow(),seq=0,settled=false;
  const wait=ms=>new Promise(resolve=>queue.push({at:now+ms,seq:seq++,resolve}));
  Date.now=()=>now;
  try{
   const done=run(wait).finally(()=>{settled=true});
   for(;;){await new Promise(setImmediate);if(settled)return await done;assert.ok(queue.length,'reloj virtual sin esperas pendientes');queue.sort((a,b)=>a.at-b.at||a.seq-b.seq);const due=queue.shift();now=due.at;due.resolve();}
  }finally{Date.now=realNow;}
 };
 // 9) tras una limitacion baja la cantidad de pedidos simultaneos
 {const many=Array.from({length:24},(_,i)=>String(200+i));let inflight=0,peakAfter=0,limited=0,started=0;
  result=await onVirtualClock(wait=>{const stress={...port,invoke:async body=>{if(!body.header_id)return {status:200,data:page(many,null)};inflight++;started++;const mine=started;try{if(!limited){limited=Date.now();await wait(3);return {status:429,data:null};}if(mine>7)peakAfter=Math.max(peakAfter,inflight);await wait(4);return {status:200,data:order(body.header_id)};}finally{inflight--;}}};
   return readSelectiveOrders(stress,day,signal,3,undefined,null,[],undefined,40,6,{...fast,baseMs:2,sleep:wait});});
  assert.equal(result.orders.length,24);assert.ok(peakAfter>=1&&peakAfter<=3,'simultaneos tras limitacion: '+peakAfter);}
 // 9b) una rafaga de rechazos cuenta una vez y el ritmo vuelve a subir, sin pasar del maximo ni reintentar de mas
 {const many=Array.from({length:400},(_,i)=>String(1000+i));let inflight=0,served=0,early=0,late=0,max=0,limited=0,sent=0;
  // 30 ms virtuales por respuesta: el lote dura mas que la pausa de 250 ms de los trabajadores retenidos, que asi pueden volver.
  result=await onVirtualClock(wait=>{const burst={...port,invoke:async body=>{if(!body.header_id)return {status:200,data:page(many.slice(0,100),null)};inflight++;sent++;max=Math.max(max,inflight);try{await wait(30);if(served>=10&&limited<4){limited++;return {status:429,data:null};}served++;if(served>16&&served<30)early=Math.max(early,inflight);if(served>85)late=Math.max(late,inflight);return {status:200,data:order(body.header_id)};}finally{inflight--;}}};
   return readSelectiveOrders(burst,day,signal,3,undefined,null,[],undefined,100,10,{...fast,baseMs:2,sleep:wait});});
  assert.equal(result.orders.length,100);assert.equal(result.retries,4);assert.equal(sent,104,'sin pedidos de mas');
  assert.ok(early>=4&&early<=5,'una sola reduccion a la mitad: '+early);assert.ok(late>=6&&late<=8,'recupera ritmo de uno en uno: '+late);assert.ok(max<=10);}
 // 10) el puerto entrega Retry-After y la causa desde el encabezado o el cuerpo
 {const client0={auth:{getSession:async()=>({data:{session:{user:{id:actor,role:'authenticated',is_anonymous:false},access_token:'synthetic'}},error:null})}};const ctx=context=>({auth:client0.auth,functions:{invoke:async()=>({data:null,error:{context}})}});
  let reply=await createSelectiveOrderSupabasePort(ctx({status:429,headers:{get:()=>'7'}}),actor,true).invoke({delivery_date:day},signal);assert.equal(reply.retryAfter,7);
  reply=await createSelectiveOrderSupabasePort(ctx({status:503,headers:{get:()=>null},clone:()=>({json:async()=>({retry_after_s:9,code:'rate_limited'})})}),actor,true).invoke({delivery_date:day},signal);assert.equal(reply.retryAfter,9);assert.equal(reply.code,'rate_limited');
  const diagnostic=await createSelectiveOrderSupabasePort(ctx({status:409,clone:()=>({json:async()=>({code:'order_not_verified',reasons:['customer_mismatch','private text','customer_mismatch']})})}),actor,true).invoke({delivery_date:day},signal);
  assert.deepEqual(diagnostic,{status:409,data:null,code:'order_not_verified',reasons:['customer_mismatch','other_validation_issue']});
  const noBody=await createSelectiveOrderSupabasePort(ctx({status:409}),actor,true).invoke({delivery_date:day},signal);assert.deepEqual(noBody,{status:409,data:null,code:null,reasons:[]});
  const brokenBody=await createSelectiveOrderSupabasePort(ctx({status:409,clone:()=>{throw Error('unavailable')}}),actor,true).invoke({delivery_date:day},signal);assert.deepEqual(brokenBody,{status:409,data:null,code:null,reasons:[]});}
 const wrongDay={...port,invoke:async()=>({status:200,data:{...page(['10'],null),delivery_date:'2026-11-06'}})};assert.deepEqual(await readSelectiveOrders(wrongDay,day,signal,3),{ok:false,reason:'error'});
 const abort=new AbortController();abort.abort();assert.deepEqual(await readSelectiveOrders(port,day,abort.signal,3),{ok:false,reason:'cancelled'});
 let invoked=0;const client={auth:{getSession:async()=>({data:{session:{user:{id:actor,role:'authenticated',is_anonymous:false},access_token:'synthetic'}},error:null})},functions:{invoke:async(name,options)=>{invoked++;assert.equal(name,'p07-verified-order-read');assert.equal(options.signal,signal);return {data:null,error:{context:{status:403}}}}}};
 const disabled=createSelectiveOrderSupabasePort(client,actor);assert.equal((await disabled.invoke({delivery_date:day},signal)).status,403);assert.equal(invoked,0);const bound=createSelectiveOrderSupabasePort(client,actor,true);assert.deepEqual(await bound.session(),{actor,token:'synthetic'});assert.equal((await bound.invoke({delivery_date:day},signal)).status,403);assert.equal(invoked,1);assert.equal(await createSelectiveOrderSupabasePort(client,'different',true).session(),null);
 console.log('F2_SELECTIVE_TRANSPORT_PASS: pagination, detail, denial, session change, cancellation and bounded throttling retries; synthetic only');
}finally{await server.close()}
