// La funcion no decide fechas: el servidor de datos concede o rechaza. Datos sinteticos, sin red.
import assert from 'node:assert/strict';
import {createQaReadHandler,parseRetryAfter} from '../../supabase/functions/p07-verified-order-read/handler.ts';
import {createScopeProvider,createGrantedIdsProvider,createDayListProvider} from '../../supabase/functions/p07-verified-order-read/scope-provider.ts';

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
// Lista por fecha: sin concesion de la base no se llama a Microsoft; con ella solo salen numeros y estado.
const id='00000000-0000-4000-8000-000000000000';
const msEnv=name=>({SUPABASE_URL:url,SUPABASE_ANON_KEY:'synthetic',SUPABASE_SERVICE_ROLE_KEY:'synthetic-service',WAREHOUSE_T2_MS_SITE_ID:'baltrek.sharepoint.com,98f47bfa-d1d6-41d1-8a79-fe8289f7b6c9,84397a7c-45fd-49e7-92d8-baa51abf699f',
  WAREHOUSE_T2_MS_TENANT_ID:'e23d103f-a1b0-4e29-bde4-49d1d7547022',WAREHOUSE_T2_MS_CLIENT_ID:'a96b3a8e-be15-402e-841b-716d7ac18f56',WAREHOUSE_T2_MS_CLIENT_SECRET:'synthetic'}[name]);
let allowed,microsoft=0;
const msFetch=async target=>{
  const t=String(target);
  if(t.endsWith('/auth/v1/user'))return Response.json({id,role:'authenticated',is_anonymous:false});
  if(t.endsWith('/rpc/f2_can_list_day'))return allowed();
  microsoft++;
  if(t.includes('/oauth2/'))return Response.json({access_token:'t'});
  if(t.includes('/columns'))return Response.json({value:[{name:'FechaEntrega',indexed:true}]});
  return Response.json({value:[{id:'7',eTag:'a',fields:{FechaEntrega:'2027-01-05T12:00:00Z',Estado_venta:'Confirmado'}}]});
};
const listHandler=createQaReadHandler(msEnv,msFetch,async()=>false,undefined,createDayListProvider(url,'synthetic',msFetch));
const list=async body=>{
  const response=await listHandler(new Request(url+'/p07',{method:'POST',headers:{Authorization:'Bearer x',Origin:'https://avelizafase2.vercel.app'},body:JSON.stringify(body)}));
  return [response.status,await response.json()];
};
for(const denied of [()=>Response.json(false),()=>new Response('{}',{status:404}),()=>new Response('{}',{status:500})]){
  allowed=denied;[status,value]=await list({delivery_date:'2027-01-05',list:'day'});
  assert.equal(status,403);assert.equal(value.candidates,undefined);assert.equal(microsoft,0);
}
allowed=()=>Response.json(true);
[status,value]=await list({delivery_date:'2027-01-05',list:'day'});
assert.equal(status,200,JSON.stringify(value));assert.deepEqual(value.candidates,[{header_id:'7',sales_status:'confirmed'}]);
for(const body of [{delivery_date:'2027-01-05',list:'all'},{delivery_date:'2027-01-05',list:'day',header_id:'7'},{delivery_date:'2027-01-05',list:'day',cursor:'7'}]){
  [status]=await list(body);assert.equal(status,400);
}
// Lectura de pedidos: la credencial y las columnas se reutilizan entre solicitudes; el permiso se comprueba en cada una.
let scoped=true,checks=0,tokens=0,columns=0;
const line={id:'9',eTag:'d',fields:{Title:'P-5',cliente:'CLIENTE SINTÉTICO',Producto0:'Pollo',Ave:'Pollo',Proveedor:'PROV',unidades:'JABAS',cantidadmacho:3}};
const orderFetch=async target=>{
  const t=decodeURIComponent(String(target).replaceAll('+',' '));
  if(t.endsWith('/auth/v1/user'))return Response.json({id,role:'authenticated',is_anonymous:false});
  if(t.includes('/oauth2/')){tokens++;return Response.json({access_token:'t',expires_in:3600});}
  if(t.includes('/columns')){columns++;return Response.json({value:[{name:'Title',indexed:true}]});}
  if(t.includes('a2f5db8b')){masterReads++;return master instanceof Error?new Response('{}',{status:400}):Response.json({value:master});}
  const head={id:'5',eTag:'h',fields:{Title:'P-5',cliente:'CLIENTE SINTÉTICO',Estado_venta:'Confirmado',FechaEntrega:'2027-01-05T12:00:00Z',zona:' sjl '}};
  const inHeader=t.includes('aad2d504');
  if(throttle&&inHeader&&/\/items\/\d+\?/.test(t))return throttle();
  if(/\/items\/\d+\?/.test(t))return Response.json(inHeader?head:line);
  return Response.json({value:[inHeader?{id:'5',eTag:'h',fields:{Title:'P-5'}}:{id:'9',eTag:'d',fields:{Title:'P-5'}}]});
};
let master=[],masterReads=0,throttle=null;
const orderHandler=createQaReadHandler(msEnv,orderFetch,async()=>{checks++;return scoped;});
const read=async()=>{
  const response=await orderHandler(new Request(url+'/p07',{method:'POST',headers:{Authorization:'Bearer x',Origin:'https://avelizafase2.vercel.app'},body:JSON.stringify({delivery_date:'2027-01-05',header_id:'5'})}));
  return [response.status,await response.json()];
};
for(let i=0;i<2;i++){[status,value]=await read();assert.equal(status,200,JSON.stringify(value));assert.equal(value.order.lines[0].male_quantity,3);}
assert.deepEqual([tokens,columns],[1,2]);assert.equal(checks,6);
scoped=false;[status,value]=await read();assert.equal(status,403);assert.equal(value.order,undefined);
// Zona comercial y telefono: solo con coincidencia exacta y unica por nombre; nunca se devuelve el maestro.
scoped=true;
const m=(n,phone,extra={})=>({id:String(n),eTag:'m',fields:{Title:'CLIENTE SINTÉTICO',CELULAR:phone,...extra}});
master=[m(1,'987 654 321')];[status,value]=await read();assert.equal(status,200);assert.equal(value.order.zone,'SJL');assert.equal(value.order.customer_phone,'987 654 321');assert.equal(JSON.stringify(value).includes('CELULAR'),false);
master=[m(1,'987654321'),m(2,'911111111')];[status,value]=await read();assert.equal(status,200);assert.equal(value.order.customer_phone,null);
master=[];[status,value]=await read();assert.equal(status,200);assert.equal(value.order.customer_phone,null);
master=[{...m(1,'999999999'),fields:{Title:'OTRO CLIENTE',CELULAR:'999999999'}}];[status,value]=await read();assert.equal(value.order.customer_phone,null);
master=[m(1,'no es un telefono')];[status,value]=await read();assert.equal(value.order.customer_phone,null);
master=new Error('rechazado');[status,value]=await read();assert.equal(status,200);assert.equal(value.order.customer_phone,null);assert.equal(value.order.lines[0].male_quantity,3);
master=[m(1,'987654321',{Otro:'x'})];[status,value]=await read();assert.equal(status,200);assert.equal(value.order.customer_phone,null);
// Retry-After de Microsoft (429/503): segundos enteros o fecha HTTP; sin tope de 60 s; ausente o invalido -> sin campo.
const now=Date.UTC(2027,0,5,12,0,0);
assert.equal(parseRetryAfter('7',now),7);assert.equal(parseRetryAfter(' 120 ',now),120);assert.equal(parseRetryAfter('3600',now),3600);
for(const bad of [null,'','0','-5','abc','1.5','99999999','Tue, 05 Jan 2027 11:00:00 GMT','Fri, 99 Zzz 2027 00:00:00 GMT','86401'])assert.equal(parseRetryAfter(bad,now),null,String(bad));
assert.equal(parseRetryAfter('Tue, 05 Jan 2027 12:01:30 GMT',now),90);
let hdr=null,upstream=429;throttle=()=>new Response('{}',{status:upstream,headers:hdr===null?{}:{'Retry-After':hdr}});
for(const [h,expected] of [['7',7],['120',120],[null,undefined],['abc',undefined],['0',undefined]]){hdr=h;upstream=429;[status,value]=await read();assert.equal(status,503);assert.equal(value.code,'rate_limited');assert.equal(value.retry_after_s,expected,String(h));assert.equal(value.order,undefined);}
hdr='30';upstream=503;[status,value]=await read();assert.equal(status,503);assert.equal(value.retry_after_s,30);
for(const other of [500,403,502]){hdr='30';upstream=other;[status,value]=await read();assert.equal(value.retry_after_s,undefined,'solo 429/503');assert.equal(value.order,undefined);}
throttle=null;[status,value]=await read();assert.equal(status,200);assert.equal(value.retry_after_s,undefined);
// Acceso por sede: no depende de una concesión individual; nunca consulta líneas de otra sede.
let detailReads=0,scopeVersion=0,zoneScope=['SJL'],switchScope=false,proofCalls=0,proofFail=false;
const siteFetch=async(target,init)=>{if(String(target).endsWith('/rpc/f2_eval_attest_site_order')){proofCalls++;const p=JSON.parse(init.body);assert.equal(p.p_actor,id);assert.equal(p.p_order,'5');assert.equal(p.p_zone,'SJL');return new Response(null,{status:proofFail?503:204});}if(String(target).includes('35088a16')&&String(target).includes('/items'))detailReads++;return orderFetch(target,init);};
const siteAccess=async()=>{scopeVersion++;return {day:'2027-01-05',siteId:switchScope&&scopeVersion>1?'5a000000-0000-4000-8000-000000000002':'5a000000-0000-4000-8000-000000000001',zones:zoneScope};};
const bySite=createQaReadHandler(msEnv,siteFetch,async()=>false,undefined,undefined,siteAccess);
const readBySite=async()=>{const r=await bySite(new Request(url+'/p07',{method:'POST',headers:{Authorization:'Bearer x',Origin:'https://avelizafase2.vercel.app'},body:JSON.stringify({delivery_date:'2027-01-05',header_id:'5',scope:'site'})}));return [r.status,await r.json()];};
master=[];scopeVersion=0;[status,value]=await readBySite();assert.equal(status,200,JSON.stringify(value));assert.equal(value.order.zone,'SJL');assert.equal(value.logistics_proof,'recorded');assert.equal(value.order.lines[0].male_quantity,3);
zoneScope=['ATE'];scopeVersion=0;detailReads=0;[status,value]=await readBySite();assert.equal(status,403);assert.equal(detailReads,0);assert.equal(value.order,undefined);
zoneScope=['SJL'];scopeVersion=0;switchScope=true;[status,value]=await readBySite();assert.equal(status,403);assert.equal(value.order,undefined);
zoneScope=['SJL'];scopeVersion=0;switchScope=false;proofFail=true;[status,value]=await readBySite();assert.equal(status,200);assert.equal(value.logistics_proof,'unavailable');assert.equal(value.order.zone,'SJL');assert.ok(proofCalls>0);
console.log('P07_VERIFIED_READ_DATES_PASS: database decides dates; rejection stays 403');
