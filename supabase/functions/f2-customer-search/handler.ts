// FUN-06: bounded read-only lookup of the accredited commercial customer master.
// Authorization is scoped to the authenticated operator's site; customers are not assigned to a site by name or zone.
type Env=(name:string)=>string|undefined;
type Json=Record<string,unknown>;
const GRAPH='https://graph.microsoft.com',SITE='baltrek.sharepoint.com,98f47bfa-d1d6-41d1-8a79-fe8289f7b6c9,84397a7c-45fd-49e7-92d8-baa51abf699f',LIST='a2f5db8b-4c58-493e-bdda-03522a22e038';
const ITEM=/^[1-9]\d{0,9}$/,UUID=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const obj=(x:unknown):Json|null=>x&&typeof x==='object'&&!Array.isArray(x)?x as Json:null;
class Failure extends Error{constructor(readonly status:number,readonly code:string){super(code);}}
// Producción y el Preview de evaluación protegido por Vercel.
const ORIGINS=new Set(['https://avelizafase2.vercel.app','https://avelizafase2-evaluacion-alexiscasasrs-projects.vercel.app']);
export function createCustomerSearchHandler(env:Env,requestFetch:typeof fetch=fetch){
 let token:{value:string;until:number}|null=null,indexedUntil=0;
 return async(request:Request):Promise<Response>=>{
  const origin=request.headers.get('Origin'),headers=new Headers({'Cache-Control':'no-store',Vary:'Origin'});
  if(origin&&ORIGINS.has(origin)){headers.set('Access-Control-Allow-Origin',origin);headers.set('Access-Control-Allow-Headers','authorization, apikey, content-type, x-client-info');headers.set('Access-Control-Allow-Methods','POST, OPTIONS');}
  const reply=(status:number,body:Json)=>new Response(JSON.stringify(body),{status,headers:{...Object.fromEntries(headers),'Content-Type':'application/json'}});
  if(!origin||!ORIGINS.has(origin))return reply(403,{code:'origin_forbidden'});
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method!=='POST')return reply(405,{code:'method_not_allowed'});
  const authorization=request.headers.get('Authorization');if(!authorization||!/^Bearer [^\s]+$/.test(authorization))return reply(401,{code:'unauthorized'});
  const need=(key:string,pattern?:RegExp)=>{const value=env(key)?.trim();if(!value||(pattern&&!pattern.test(value)))throw new Failure(503,'configuration_error');return value;};
  const signal=AbortSignal.any([request.signal,AbortSignal.timeout(20000)]),call=(url:string|URL,init:RequestInit)=>requestFetch(url,{...init,redirect:'error',cache:'no-store',signal});
  const json=async(response:Response)=>obj(await response.json().catch(()=>null));
  try{
   const text=await request.text();if(text.length>512)throw new Failure(400,'invalid_input');
   let body:Json|null=null;try{body=obj(JSON.parse(text));}catch{throw new Failure(400,'invalid_input');}
   const day=body?.day,mode=body?.searchBy,raw=body?.query;
   if(!body||Object.keys(body).some(k=>!['day','searchBy','query'].includes(k))||typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||typeof raw!=='string'||!['name','id'].includes(String(mode)))throw new Failure(400,'invalid_input');
   const parsedDay=new Date(day+'T00:00:00Z');if(!Number.isFinite(parsedDay.valueOf())||parsedDay.toISOString().slice(0,10)!==day)throw new Failure(400,'invalid_input');
   const query=raw.trim();if((mode==='id'&&!ITEM.test(query))||(mode==='name'&&(query.length<3||query.length>80||/[\u0000-\u001f]/.test(query))))throw new Failure(400,'invalid_input');
   const supabase=need('SUPABASE_URL').replace(/\/+$/,''),anon=need('SUPABASE_ANON_KEY'),auth={Authorization:authorization,apikey:anon};
   const userResponse=await call(supabase+'/auth/v1/user',{method:'GET',headers:auth}),user=userResponse.ok?await json(userResponse):null;
   if(!user||typeof user.id!=='string'||!UUID.test(user.id)||user.role!=='authenticated'||user.is_anonymous===true)throw new Failure(401,'unauthorized');
   const scope=async()=>{const r=await call(supabase+'/rest/v1/rpc/f2_commercial_site_scope',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({p_day:day})});const v=r.ok?await json(r):null;if(!v||v.day!==day||typeof v.siteId!=='string'||!UUID.test(v.siteId))throw new Failure(403,'forbidden');return v.siteId;};
   const siteId=await scope();
   if(need('WAREHOUSE_T2_MS_SITE_ID')!==SITE)throw new Failure(503,'configuration_error');
   const tenant=need('WAREHOUSE_T2_MS_TENANT_ID',UUID),client=need('WAREHOUSE_T2_MS_CLIENT_ID',UUID),secret=need('WAREHOUSE_T2_MS_CLIENT_SECRET');
   if(tenant!=='e23d103f-a1b0-4e29-bde4-49d1d7547022'||client!=='a96b3a8e-be15-402e-841b-716d7ac18f56')throw new Failure(503,'configuration_error');
   if(!token||token.until<=Date.now()){
    const r=await call('https://login.microsoftonline.com/'+tenant+'/oauth2/v2.0/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',scope:GRAPH+'/.default',client_id:client,client_secret:secret})});
    const value=r.ok?await json(r):null;if(!value||typeof value.access_token!=='string'||!value.access_token||/\s/.test(value.access_token))throw new Failure(503,'microsoft_unavailable');
    const seconds=Number(value.expires_in);token={value:value.access_token,until:Date.now()+(Number.isFinite(seconds)&&seconds>120?Math.min(seconds,3600)-60:0)*1000};
   }
   const path='/v1.0/sites/'+encodeURIComponent(SITE)+'/lists/'+LIST;
   const graph=async(resource:string,params:Record<string,string>)=>{const u=new URL(path+resource,GRAPH);u.search=new URLSearchParams(params).toString();const r=await call(u,{method:'GET',headers:{Authorization:'Bearer '+token!.value}});if(r.status===404&&mode==='id')return null;if(!r.ok)throw new Failure(503,'microsoft_unavailable');const v=await json(r);if(!v)throw new Failure(502,'invalid_source');return v;};
   if(mode==='name'&&indexedUntil<Date.now()){
    const columns=await graph('/columns',{$select:'name,indexed',$top:'100'});if(!columns||!Array.isArray(columns.value)||columns['@odata.nextLink']||!columns.value.some(x=>obj(x)?.name==='Title'&&obj(x)?.indexed===true))throw new Failure(503,'index_unverified');indexedUntil=Date.now()+600000;
   }
   const result=mode==='id'?await graph('/items/'+query,{$select:'id',$expand:'fields($select=Title)'}) : await graph('/items',{$select:'id',$expand:'fields($select=Title)',$filter:"startswith(fields/Title,'"+query.replaceAll("'","''")+"')",$top:'20'});
   let rows:unknown[]=[],hasMore=false;
   if(result&&mode==='id')rows=[result];else if(result){if(!Array.isArray(result.value)||result.value.length>20||('@odata.nextLink' in result&&(typeof result['@odata.nextLink']!=='string'||!result['@odata.nextLink'])))throw new Failure(502,'invalid_source');rows=result.value;hasMore=typeof result['@odata.nextLink']==='string';}
   const customers:{id:string;name:string}[]=[],seen=new Set<string>();
   for(const rawRow of rows){const row=obj(rawRow),fields=obj(row?.fields);if(!row||typeof row.id!=='string'||!ITEM.test(row.id)||seen.has(row.id)||!fields)throw new Failure(502,'invalid_source');seen.add(row.id);const name=fields.Title;if(typeof name!=='string'||!name.trim())continue;if(mode==='id'&&row.id!==query)throw new Failure(502,'invalid_source');if(mode==='name'&&!name.trim().toLocaleUpperCase('es-PE').startsWith(query.toLocaleUpperCase('es-PE')))continue;customers.push({id:row.id,name:name.trim()});}
   if(await scope()!==siteId)throw new Failure(403,'forbidden');
   // FUN-06: only a customer returned by the master can name an additional order; the server keeps this proof for a short time.
   if(customers.length){
    const service=need('SUPABASE_SERVICE_ROLE_KEY');
    const proof=await call(supabase+'/rest/v1/rpc/f2_eval_attest_customers',{method:'POST',headers:{Authorization:'Bearer '+service,apikey:service,'Content-Type':'application/json'},body:JSON.stringify({p_actor:user.id,p_day:day,p_site:siteId,p_customers:customers})});
    if(!proof.ok)throw new Failure(503,'attestation_unavailable');
   }
   return reply(200,{source:'sharepoint_customer_master',day,siteId,customers,hasMore});
  }catch(error){if(error instanceof Failure)return reply(error.status,{code:error.code});return reply(503,{code:'upstream_unavailable'});}
 };
}
