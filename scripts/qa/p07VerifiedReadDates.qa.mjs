// La funcion no decide fechas: el servidor de datos concede o rechaza. Datos sinteticos, sin red.
import assert from 'node:assert/strict';
import {createQaReadHandler} from '../../supabase/functions/p07-verified-order-read/handler.ts';
import {createScopeProvider,createGrantedIdsProvider} from '../../supabase/functions/p07-verified-order-read/scope-provider.ts';

const url='https://synthetic.example';
const env=name=>({SUPABASE_URL:url,SUPABASE_ANON_KEY:'synthetic'}[name]);
let rpc;
const fetcher=async target=>{
  const t=String(target);
  if(t.endsWith('/auth/v1/user'))return Response.json({id:'70000000-0000-4000-8000-000000000001',role:'authenticated',is_anonymous:false});
  return rpc(t);
};
const handler=createQaReadHandler(env,fetcher,createScopeProvider(url,'synthetic',fetcher),createGrantedIdsProvider(url,'synthetic',fetcher));
const call=async body=>{
  const response=await handler(new Request(url+'/p07',{method:'POST',headers:{Authorization:'Bearer x',Origin:'https://avelizafase2.vercel.app','Content-Type':'application/json'},body:JSON.stringify(body)}));
  return [response.status,await response.json()];
};

rpc=()=>Response.json({ids:[],has_more:false,next_cursor:null});
let [status,value]=await call({delivery_date:'2027-01-05'});
assert.equal(status,200);assert.equal(value.delivery_date,'2027-01-05');assert.deepEqual(value.candidates,[]);
for(const rejected of [400,403]){
  rpc=()=>new Response('{}',{status:rejected});
  [status]=await call({delivery_date:'2027-01-05'});assert.equal(status,403);
}
rpc=()=>Response.json(false);
[status]=await call({delivery_date:'2027-01-05',header_id:'5'});assert.equal(status,403);
rpc=()=>new Response('{}',{status:500});
[status]=await call({delivery_date:'2027-01-05'});assert.notEqual(status,200);assert.notEqual(status,403);
// Un fallo de infraestructura nunca autoriza ni filtra detalle del servidor.
const secret='detalle-interno-del-servidor';
const failures=[()=>new Response(secret,{status:500}),()=>new Response(secret,{status:503}),()=>new Response(secret,{status:200}),()=>{throw new TypeError(secret)},()=>{throw new DOMException(secret,'TimeoutError')}];
for(const failure of failures){
  rpc=failure;
  for(const body of [{delivery_date:'2026-12-01'},{delivery_date:'2026-12-01',header_id:'5'}]){
    [status,value]=await call(body);
    assert.ok(status>=400,'sin autorizacion ante fallo');assert.equal(value.order,undefined);assert.equal(value.candidates,undefined);
    assert.ok(!JSON.stringify(value).includes(secret),'sin detalle interno');
  }
}
console.log('P07_VERIFIED_READ_DATES_PASS: database decides dates; rejection stays 403');
