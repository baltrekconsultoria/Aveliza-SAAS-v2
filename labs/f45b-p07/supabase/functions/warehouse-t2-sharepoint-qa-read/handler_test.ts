import { createQaReadHandler, conservativeDeliveryDate } from './handler.ts';
const base: Record<string,string> = {
  SUPABASE_URL:'https://example.supabase.co', SUPABASE_ANON_KEY:'public',
  WAREHOUSE_T2_MS_SITE_ID:'baltrek.sharepoint.com,98f47bfa-d1d6-41d1-8a79-fe8289f7b6c9,84397a7c-45fd-49e7-92d8-baa51abf699f',
  WAREHOUSE_T2_MS_TENANT_ID:'e23d103f-a1b0-4e29-bde4-49d1d7547022', WAREHOUSE_T2_MS_CLIENT_ID:'a96b3a8e-be15-402e-841b-716d7ac18f56', WAREHOUSE_T2_MS_CLIENT_SECRET:'fake'
};
const headerList='aad2d504-bf05-4cef-a14b-17dc69068aa5';
const detailList='35088a16-5626-4254-b71e-39babfbf7281';
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
const item=(id:string,fields:Record<string,unknown>,version='v1')=>({id,eTag:version,fields});
const headFields={Title:'SYN-1',cliente:'Synthetic',Estado_venta:'Confirmado'};
const lineFields={Title:'SYN-1',cliente:'Synthetic',Producto0:'Synthetic',Ave:'Synthetic',Proveedor:'Synthetic',unidades:'UND',cantidad:2,cantidadhembra:1,cantidadmacho:1,Cantidad_confirmada:0,Hembra_Confirmado:0,Macho_confirmado:0};
function mock(mode:string) {
 let graph=0, detailLists=0, headerReads=0, inFlight=0, maxInFlight=0;
 const fetchFn:typeof fetch=async (input,init)=>{
  const u=new URL(String(input));
  if(u.pathname==='/auth/v1/user')return json({id:'00000000-0000-4000-8000-000000000001',role:'authenticated',is_anonymous:false});
  if(u.pathname==='/rest/v1/rpc/p07_sales_orders_read')return mode==='denied'?json({},403):json({baseline_ready:false,orders:[],total:0});
  if(u.hostname==='login.microsoftonline.com')return json({access_token:'mock'});
  if(u.hostname!=='graph.microsoft.com')throw Error('unexpected endpoint');
  if(init?.method!=='GET')throw Error('Graph write attempted');
  graph++;
  if(u.pathname.endsWith('/columns'))return json({value:[{id:'title',name:'Title',indexed:mode!=='unindexed'},{id:'date',name:'FechaEntrega',indexed:mode!=='search_no_index'}]});
  if(mode==='no_outer_select' && u.searchParams.has('$select'))return json({error:{code:'badRequest'}},400);
  if(mode==='nested_dollar' && !u.searchParams.get('$expand')?.includes('fields($select='))return json({error:{code:'badRequest'}},400);
  const header=u.pathname.includes(headerList), detail=u.pathname.includes(detailList);
  if(!header&&!detail)throw Error('wrong list');
  if(u.pathname.endsWith('/items/101')){headerReads++;const date=mode==='date_boundary'?'2026-12-02T04:59:59Z':'2026-12-02T05:00:00Z';return json(item('101',mode==='ok'?headFields:{...headFields,FechaEntrega:date},mode==='header_changed'&&headerReads>1?'v2':'v1'));}
  if(detail && /\/items\/2\d\d$/.test(u.pathname)){
   inFlight++; maxInFlight=Math.max(maxInFlight,inFlight);
   await new Promise(resolve=>setTimeout(resolve,2)); inFlight--;
   return json(item(u.pathname.split('/').at(-1)!,mode==='null_mh'?{...lineFields,cantidadhembra:null,cantidadmacho:0,Hembra_Confirmado:3,Macho_confirmado:null}:lineFields));
  }
  if(u.pathname.endsWith('/items')){
   if(header && mode.startsWith('search')){
    const page=Number(u.searchParams.get('$skiptoken')??'0');
    const next=mode==='search_evil'?'https://attacker.invalid/token':mode==='search_wrong_path'?'https://graph.microsoft.com/v1.0/users':new URL(u.pathname.replaceAll('%2C',',')+'?$skiptoken='+String(page+1),u.origin).href;
    const more=mode==='search_pages'&&page<2||mode==='search_truncated'||mode==='search_evil'||mode==='search_wrong_path';
    return json({...more?{'@odata.nextLink':next}:{},value:[item(String(301+page),{FechaEntrega:'2026-12-02T05:00:00Z',Estado_venta:page===0?' Confirmado ':page===1?'Pre-venta':null})]});
   }
   if(header)return json({value: mode==='duplicate'?[item('101',{Title:'SYN-1'}),item('102',{Title:'SYN-1'})]:[item('101',{Title:'SYN-1'})]});
   detailLists++;
   const v=mode==='changed'&&detailLists>1?'v2':'v1';
   const count=mode==='many'||mode==='over_limit'?20:1;
   return json({...mode==='partial'||mode==='over_limit'?{'@odata.nextLink':'https://graph.microsoft.com/next'}:{},value:Array.from({length:count},(_,i)=>item(String(201+i),{Title:'SYN-1'},v))});
  }
  throw Error('unexpected path');
 };
 return {fetchFn,graph:()=>graph,maxInFlight:()=>maxInFlight};
}
async function run(mode:string){
 const m=mock(mode), handler=createQaReadHandler(name=>base[name],m.fetchFn);
 const response=await handler(new Request('https://example.invalid/',{method:'POST',headers:{Origin:'https://avelizafase2.netlify.app',Authorization:'Bearer synthetic','Content-Type':'application/json'},body:JSON.stringify({header_id:'101'})}));
 return {status:response.status,body:await response.json(),graph:m.graph(),maxInFlight:m.maxInFlight()};
}
Deno.test('complete order requires stable full result',async()=>{const r=await run('ok');if(r.status!==200||r.body.complete!==true||r.body.order.lines.length!==1)throw Error(JSON.stringify(r));});
Deno.test('confirmed M/H preserve null and zero without exposing presale M/H',async()=>{const r=await run('null_mh');const l=r.body.order?.lines?.[0];if(r.status!==200||l?.female_quantity!==null||l?.male_quantity!==0||'presale_female_quantity' in l||'presale_male_quantity' in l||l?.unit!=='UND')throw Error('mapping mismatch');});
Deno.test('delivery date distinguishes available missing invalid and ambiguity',()=>{
 for(const v of ['2026-12-02','2026-12-02T05:00:00Z','2025-07-02T07:00:00Z']){const r=conservativeDeliveryDate(v);if(r.delivery_date_status!=='available'||r.delivery_date!==v.slice(0,10))throw Error('valid date rejected');}
 for(const v of ['2026-12-02T00:01:00Z','2026-12-02T04:59:59Z']){const r=conservativeDeliveryDate(v);if(r.delivery_date_status!=='ambiguous'||r.delivery_date!==null)throw Error('boundary accepted');}
 for(const v of ['2026-02-30','2026-12-02T24:00:00Z','2026-12-02T02:00:00',42,''])if(conservativeDeliveryDate(v).delivery_date_status!=='invalid')throw Error('invalid accepted');
 if(conservativeDeliveryDate(null).delivery_date_status!=='missing')throw Error('missing not preserved');
});
Deno.test('missing delivery date preserves complete order',async()=>{const r=await run('ok');if(r.status!==200||r.body.order.delivery_date!==null||r.body.order.delivery_date_status!=='missing')throw Error('missing date not surfaced');});
Deno.test('verified order carries available or ambiguous date',async()=>{const a=await run('date_valid'),b=await run('date_boundary');if(a.status!==200||a.body.order.delivery_date!=='2026-12-02'||a.body.order.delivery_date_status!=='available'||b.status!==200||b.body.order.delivery_date!==null||b.body.order.delivery_date_status!=='ambiguous')throw Error('date projection failed');});
Deno.test('header version change rejects date and order',async()=>{const r=await run('header_changed');if(r.status!==409||r.body.order)throw Error('changed header exposed');});
Deno.test('date candidates page safely and remain unverified',async()=>{
 for(const [mode,count,coverage] of [['search_pages',3,'unverified'],['search_truncated',3,'partial']] as const){const m=mock(mode),h=createQaReadHandler(name=>base[name],m.fetchFn);const r=await h(new Request('https://example.invalid/',{method:'POST',headers:{Origin:'https://avelizafase2.vercel.app',Authorization:'Bearer synthetic','Content-Type':'application/json'},body:JSON.stringify({delivery_date:'2026-12-02'})}));const b=await r.json();if(r.status!==200||b.complete_orders!==false||b.coverage!==coverage||b.candidates.length!==count||b.candidates[0].sales_status!=='confirmed'||b.candidates[1].sales_status!=='presale'||b.candidates[2].sales_status!=='unknown')throw Error('bad pagination');}
});
Deno.test('date search requires index and rejects untrusted continuation',async()=>{
 for(const mode of ['search_no_index','search_evil','search_wrong_path']){const m=mock(mode),h=createQaReadHandler(name=>base[name],m.fetchFn);const r=await h(new Request('https://example.invalid/',{method:'POST',headers:{Origin:'https://avelizafase2.vercel.app',Authorization:'Bearer synthetic','Content-Type':'application/json'},body:JSON.stringify({delivery_date:'2026-12-02'})}));if(r.status===200)throw Error('unsafe date search accepted');}
});
Deno.test('projection fallback retains complete verification',async()=>{const r=await run('no_outer_select');if(r.status!==200||r.body.complete!==true)throw Error(JSON.stringify(r));});
Deno.test('delta projection syntax retains complete verification',async()=>{const r=await run('nested_dollar');if(r.status!==200||r.body.complete!==true)throw Error(JSON.stringify(r));});
Deno.test('twenty lines remain complete and uniquely verified',async()=>{const r=await run('many');if(r.status!==200||r.body.order.lines.length!==20||new Set(r.body.order.lines.map((line:{id:string})=>line.id)).size!==20||r.maxInFlight!==4)throw Error(JSON.stringify(r));});
Deno.test('more than twenty lines are rejected, not truncated',async()=>{const r=await run('over_limit');if(r.status!==409||r.body.order)throw Error('over-limit order exposed');});
Deno.test('denied account does not reach Graph',async()=>{const r=await run('denied');if(r.status!==403||r.graph!==0)throw Error('authorization failed');});
Deno.test('Vercel still rejects unauthorized account',async()=>{const m=mock('denied'),h=createQaReadHandler(name=>base[name],m.fetchFn);const r=await h(new Request('https://example.invalid/',{method:'POST',headers:{Origin:'https://avelizafase2.vercel.app',Authorization:'Bearer synthetic','Content-Type':'application/json'},body:JSON.stringify({header_id:'101'})}));if(r.status!==403||m.graph()!==0)throw Error('authorization failed');});
Deno.test('browser preflight permits exact client headers only for authorized origin',async()=>{
 const m=mock('ok'), handler=createQaReadHandler(name=>base[name],m.fetchFn);
 const check=async(origin:string)=>await handler(new Request('https://example.invalid/',{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,apikey,content-type,x-client-info'}}));
 const ok=await check('https://avelizafase2.netlify.app');
 const vercel=await check('https://avelizafase2.vercel.app');
 if(vercel.status!==204||vercel.headers.get('access-control-allow-origin')!=='https://avelizafase2.vercel.app')throw Error('Vercel preflight failed');
 const other=await check('https://unapproved.vercel.app');
 if(other.status!==403||other.headers.has('access-control-allow-origin'))throw Error('foreign Vercel origin accepted');
 const allowed=(ok.headers.get('access-control-allow-headers')??'').toLowerCase().split(',').map(x=>x.trim());
 if(ok.status!==204||ok.headers.get('access-control-allow-origin')!=='https://avelizafase2.netlify.app'||!['authorization','apikey','content-type','x-client-info'].every(x=>allowed.includes(x))||m.graph()!==0)throw Error('authorized preflight failed');
 const denied=await check('https://untrusted.example');
 if(denied.status!==403||denied.headers.has('access-control-allow-origin')||m.graph()!==0)throw Error('foreign origin accepted');
});
for(const mode of ['duplicate','partial','changed','unindexed']) Deno.test('fail closed '+mode,async()=>{const r=await run(mode);if(r.status===200||r.body.order)throw Error('incomplete exposed');});

Deno.test('45B default denial and scope enforcement before detail',async()=>{
 const request=(day:string)=>new Request('https://example.invalid/',{method:'POST',headers:{Origin:'https://avelizafase2.vercel.app',Authorization:'Bearer synthetic','Content-Type':'application/json'},body:JSON.stringify({header_id:'101',delivery_date:day})});
 const a=mock('date_valid');let h=createQaReadHandler(name=>base[name],a.fetchFn);
 if((await h(request('2026-12-02'))).status!==403||a.graph()!==0)throw Error('default must deny before Graph');
 const b=mock('date_valid');let details=0;
 const observing:typeof fetch=(url,init)=>{if(String(url).includes(detailList)&&String(url).includes('/items'))details++;return b.fetchFn(url,init)};
 h=createQaReadHandler(name=>base[name],observing,async ctx=>ctx.actor==='00000000-0000-4000-8000-000000000001'&&ctx.module==='sales'&&ctx.day==='2026-12-02'&&ctx.headerId==='101');
 const allowed=await h(request('2026-12-02'));if(allowed.status!==200||(await allowed.json()).order?.lines?.length!==1)throw Error('allowed order failed');
 const before=details; const mismatch=await h(request('2026-12-01'));if(mismatch.status!==403||details!==before)throw Error('unauthorized date reached detail');
});
Deno.test('45B revoked during detail does not return private lines',async()=>{
 const m=mock('date_valid');let allowed=true;
 const fetcher:typeof fetch=(url,init)=>{if(String(url).includes(detailList)&&String(url).includes('/items'))allowed=false;return m.fetchFn(url,init)};
 const h=createQaReadHandler(name=>base[name],fetcher,async()=>allowed);
 const r=await h(new Request('https://example.invalid/',{method:'POST',headers:{Origin:'https://avelizafase2.vercel.app',Authorization:'Bearer synthetic','Content-Type':'application/json'},body:JSON.stringify({header_id:'101',delivery_date:'2026-12-02'})}));
 const body=await r.json();if(r.status!==403||body.order)throw Error('revoked response exposed');
});
Deno.test('45B unknown date and foreign header never reach detail',async()=>{
 for(const payload of [{header_id:'101'},{header_id:'101',delivery_date:'2026-11-02'},{header_id:'102',delivery_date:'2026-12-02'},{header_id:'101',delivery_date:'2026-10-31'}]){
  const m=mock('date_valid');let details=0;const f:typeof fetch=(url,init)=>{if(String(url).includes(detailList)&&String(url).includes('/items'))details++;return m.fetchFn(url,init)};
  const h=createQaReadHandler(name=>base[name],f,async ctx=>ctx.headerId==='101');
  const r=await h(new Request('https://example.invalid/',{method:'POST',headers:{Origin:'https://avelizafase2.vercel.app',Authorization:'Bearer synthetic','Content-Type':'application/json'},body:JSON.stringify(payload)}));
  if(r.status===200||details)throw Error('out of scope read detail');
 }
});
Deno.test('47B candidate list uses only authorized ids and no Graph',async()=>{
 const m=mock('date_valid');let permitted=true;
 const h=createQaReadHandler(name=>base[name],m.fetchFn,async s=>permitted&&s.headerId==='101',async()=>({ids:['101'],has_more:false,next_cursor:null}));
 const request=()=>new Request('https://example.invalid/',{method:'POST',headers:{Origin:'https://avelizafase2.vercel.app',Authorization:'Bearer synthetic','Content-Type':'application/json'},body:JSON.stringify({delivery_date:'2026-12-02'})});
 const r=await h(request());const body=await r.json();if(r.status!==200||body.candidates.length!==1||body.candidates[0].header_id!=='101'||body.candidates[0].sales_status!=='unknown'||m.graph()!==0)throw Error('unsafe candidates');
 permitted=false;const denied=await h(request());if(denied.status!==403||(await denied.json()).candidates||m.graph()!==0)throw Error('revoked candidate leaked');
});
Deno.test('47B candidate authorization is bounded and checks every ID',async()=>{
 const m=mock('date_valid');let active=0,max=0;const checked:string[]=[];
 const ids=Array.from({length:100},(_,i)=>String(1000+i));
 const h=createQaReadHandler(name=>base[name],m.fetchFn,async s=>{
  active++;max=Math.max(max,active);
  try{await new Promise(resolve=>setTimeout(resolve,2));checked.push(s.headerId!);return true}finally{active--}
 },async()=>({ids,has_more:true,next_cursor:ids.at(-1)!}));
 const r=await h(new Request('https://example.invalid/',{method:'POST',headers:{Origin:'https://avelizafase2.vercel.app',Authorization:'Bearer synthetic','Content-Type':'application/json'},body:JSON.stringify({delivery_date:'2026-12-02'})}));
 const body=await r.json();
 if(r.status!==200||body.candidates.length!==100||checked.length!==100||new Set(checked).size!==100||max<2||max>8||m.graph()!==0)throw Error('bounded authorization failed');
});
Deno.test('47B concurrent candidate denial exposes no partial list',async()=>{
 const m=mock('date_valid');const ids=Array.from({length:100},(_,i)=>String(1000+i));
 const h=createQaReadHandler(name=>base[name],m.fetchFn,async s=>{await new Promise(resolve=>setTimeout(resolve,2));return s.headerId!=='1003'},async()=>({ids,has_more:true,next_cursor:ids.at(-1)!}));
 const r=await h(new Request('https://example.invalid/',{method:'POST',headers:{Origin:'https://avelizafase2.vercel.app',Authorization:'Bearer synthetic','Content-Type':'application/json'},body:JSON.stringify({delivery_date:'2026-12-02'})}));
 const body=await r.json();if(r.status!==403||body.candidates||m.graph()!==0)throw Error('denied candidates leaked');
});
Deno.test('47B concurrent candidate check failure exposes no partial list',async()=>{
 const m=mock('date_valid');const ids=Array.from({length:100},(_,i)=>String(1000+i));let active=0;
 const h=createQaReadHandler(name=>base[name],m.fetchFn,async s=>{active++;try{await new Promise(resolve=>setTimeout(resolve,2));if(s.headerId==='1003')throw new DOMException('aborted','AbortError');return true}finally{active--}},async()=>({ids,has_more:true,next_cursor:ids.at(-1)!}));
 const r=await h(new Request('https://example.invalid/',{method:'POST',headers:{Origin:'https://avelizafase2.vercel.app',Authorization:'Bearer synthetic','Content-Type':'application/json'},body:JSON.stringify({delivery_date:'2026-12-02'})}));
 const body=await r.json();if(r.status===200||body.candidates||m.graph()!==0||active!==0)throw Error('failed checks leaked candidates or active work');
});
Deno.test('50B preserves sanitized 409 reasons from v13',async()=>{
 const m=mock('partial'),h=createQaReadHandler(name=>base[name],m.fetchFn,async()=>true);
 const r=await h(new Request('https://example.invalid/',{method:'POST',headers:{Origin:'https://avelizafase2.vercel.app',Authorization:'Bearer synthetic','Content-Type':'application/json'},body:JSON.stringify({header_id:'101',delivery_date:'2026-12-02'})}));
 const body=await r.json();if(r.status!==409||body.order||!Array.isArray(body.reasons)||!body.reasons.includes('partial_detail_page'))throw Error('v13 diagnostic contract mismatch');
});
