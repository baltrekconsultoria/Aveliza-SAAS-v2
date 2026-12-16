import assert from 'node:assert/strict';import {createServer} from 'vite';
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
try{
 const {createOrderLimitsHandler}=await server.ssrLoadModule('/supabase/functions/f2-order-limits/handler.ts');
 const env=n=>({SUPABASE_URL:'https://p.example',SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'service'})[n];
 const calls=[];const answer=(body,status=200)=>new Response(JSON.stringify(body),{status});
 const handler=createOrderLimitsHandler(env,async(u,init)=>{calls.push([u,init]);
  if(u.endsWith('/auth/v1/user'))return answer({id:'actor-1'});
  if(u.endsWith('/p07-verified-order-read')){const id=JSON.parse(init.body).header_id;if(id==='2')return answer({code:'denied'},403);return answer({source:'sharepoint_live',complete:true,order:{id,delivery_date:id==='3'?'2026-12-02':'2026-12-01',customer_name:'SECRETO',lines:[{id:'l1',unit:'JABAS',quantity:null,male_quantity:3,female_quantity:null,product_name:'Pollo',bird_type:'Pollo'}]}});}
  return answer(1);});
 const ask=(body,extra={})=>handler(new Request('https://f/x',{method:'POST',headers:{Origin:'https://avelizafase2.vercel.app',Authorization:'Bearer user',...extra},body:JSON.stringify(body)}));
 assert.equal((await ask({delivery_date:'2026-12-01',header_ids:['1']},{Origin:'https://otro.example'})).status,403);
 assert.equal((await ask({delivery_date:'2026-12-01',header_ids:['x']})).status,400);
 const response=await ask({delivery_date:'2026-12-01',header_ids:['1','2','3','1'],male:99});const text=await response.text();
 assert.deepEqual(JSON.parse(text),{recorded:['1'],failed:['2','3']});assert.doesNotMatch(text,/SECRETO|JABAS|Pollo/);
 const [,rpc]=calls.find(([u])=>u.endsWith('/rpc/f2_eval_record_order_limits'));assert.equal(rpc.headers.Authorization,'Bearer service');
 assert.deepEqual(JSON.parse(rpc.body),{p_actor:'actor-1',p_day:'2026-12-01',p_lines:[{orderId:'1',lineId:'l1',unit:'JABAS',quantity:null,male:3,female:null,product:'Pollo',birdType:'Pollo'}]});
 assert.ok(calls.filter(([u])=>u.endsWith('/p07-verified-order-read')).every(([,i])=>i.headers.Authorization==='Bearer user'));
 console.log('F2_ORDER_LIMITS_PASS: caller authorization per order, verified quantities only, no commercial data returned');
}finally{await server.close();}
