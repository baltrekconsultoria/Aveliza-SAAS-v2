import assert from 'node:assert/strict';
import {createZonesHandler} from '../../supabase/functions/f2-delivery-zones-read/handler.ts';

const uuid='11111111-1111-4111-8111-111111111111',site='baltrek.sharepoint.com,98f47bfa-d1d6-41d1-8a79-fe8289f7b6c9,84397a7c-45fd-49e7-92d8-baa51abf699f';
const env=name=>({SUPABASE_URL:'https://db.test',SUPABASE_ANON_KEY:'anon',WAREHOUSE_T2_MS_SITE_ID:site,WAREHOUSE_T2_MS_TENANT_ID:uuid,WAREHOUSE_T2_MS_CLIENT_ID:uuid,WAREHOUSE_T2_MS_CLIENT_SECRET:'synthetic'})[name];
const customers={'1':"CLIENTE O'UNO",'2':'CLIENTE DOS','3':'','4':'CLIENTE CUATRO'};
const calls=[];let denied=null,verified=null;
const answer=body=>new Response(JSON.stringify(body),{status:200});
const fetcher=async(input,init={})=>{
  const url=new URL(input);calls.push({url,method:init.method});
  if(url.pathname==='/auth/v1/user')return answer({id:uuid,role:'authenticated'});
  if(url.pathname.includes('p07_verified_order_scope_v1'))return answer(JSON.parse(init.body).p_header_id!==denied);
  if(url.pathname.includes('f2_eval_site_order_readable'))return answer(JSON.parse(init.body).p_order===verified);
  if(url.hostname==='login.microsoftonline.com')return answer({access_token:'token'});
  assert.equal(init.method,'GET');
  const header=url.pathname.match(/aad2d504[^/]*\/items\/(\d+)$/);
  if(header){assert.equal(url.searchParams.get('$expand'),'fields($select=cliente)');return answer({fields:{cliente:customers[header[1]]}});}
  assert.match(url.pathname,/lists\/a2f5db8b-4c58-493e-bdda-03522a22e038\/items$/);assert.equal(url.searchParams.get('$expand'),'fields($select=Title,ZONADEENTREGA)');
  const filter=url.searchParams.get('$filter');
  if(filter.includes("O''UNO"))return answer({value:[{fields:{ZONADEENTREGA:' NORTE '}}]});
  if(filter.includes('DOS'))return answer({value:[{fields:{ZONADEENTREGA:'SUR'}},{fields:{ZONADEENTREGA:'SUR'}}]});
  return answer({value:[]});
};
const run=(body,origin='https://avelizafase2.vercel.app')=>createZonesHandler(env,fetcher)(new Request('https://fn.test/',{method:'POST',headers:{Origin:origin,Authorization:'Bearer user'},body:JSON.stringify(body)}));

const ok=await run({delivery_date:'2026-12-01',header_ids:['1','2','3','4']}),payload=await ok.json();
assert.equal(ok.status,200);
assert.deepEqual(payload.zones,[{header_id:'1',zone:'NORTE',status:'available'},{header_id:'2',zone:null,status:'ambiguous'},{header_id:'3',zone:null,status:'no_customer'},{header_id:'4',zone:null,status:'not_found'}]);
assert.doesNotMatch(JSON.stringify(payload),/CLIENTE/);
calls.length=0;denied='2';
const blocked=await run({delivery_date:'2026-12-01',header_ids:['1','2']});
assert.equal(blocked.status,403);assert.ok(!calls.some(c=>c.url.hostname!=='db.test'),'no Microsoft call without scope');
verified='2';assert.equal((await run({delivery_date:'2026-12-30',header_ids:['1','2']})).status,200,'an order verified for the caller site is readable outside the old scope');verified=null;
denied=null;
assert.equal((await run({delivery_date:'2026-12-01',header_ids:[]})).status,400);
assert.equal((await run({delivery_date:'2026-12-01',header_ids:['1'],extra:1})).status,400);
assert.equal((await run({delivery_date:'2026-12-01',header_ids:['1']},'https://other.test')).status,403);
console.log('F2_DELIVERY_ZONES_PASS: scoped orders, minimal columns, no names returned, unknown and ambiguous kept');
