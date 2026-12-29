import {createClient} from "npm:@supabase/supabase-js@2.110.8";
const site="baltrek.sharepoint.com,98f47bfa-d1d6-41d1-8a79-fe8289f7b6c9,84397a7c-45fd-49e7-92d8-baa51abf699f";
const lists={header:"aad2d504-bf05-4cef-a14b-17dc69068aa5",detail:"35088a16-5626-4254-b71e-39babfbf7281"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async req=>{
 const id=crypto.randomUUID(),start=Date.now();
 if(req.method!=="GET")return json({ok:false,status:"method_denied"},405);
 const auth=req.headers.get("Authorization");
 if(!auth?.startsWith("Bearer "))return json({ok:false,status:"unauthorized"},401);
 try{
 const client=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await client.auth.getUser(auth.slice(7));
 if(error||!data.user)return json({ok:false,status:"unauthorized"},401);
 const profile=await client.from("profiles").select("role,is_active").eq("id",data.user.id).maybeSingle();
 if(profile.error||profile.data?.role!=="administrator"||profile.data?.is_active!==true)return json({ok:false,status:"forbidden"},403);
 if(new URL(req.url).search)return json({ok:false,status:"query_denied"},400);
 const tenant=Deno.env.get("WAREHOUSE_T2_MS_TENANT_ID"),app=Deno.env.get("WAREHOUSE_T2_MS_CLIENT_ID"),secret=Deno.env.get("WAREHOUSE_T2_MS_CLIENT_SECRET");
 if(tenant!=="e23d103f-a1b0-4e29-bde4-49d1d7547022"||app!=="a96b3a8e-be15-402e-841b-716d7ac18f56"||Deno.env.get("WAREHOUSE_T2_MS_SITE_ID")!==site||!secret)return json({ok:false,status:"configuration_mismatch",correlation_id:id},500);
 const token=await fetch("https://login.microsoftonline.com/"+tenant+"/oauth2/v2.0/token",{method:"POST",redirect:"error",body:new URLSearchParams({client_id:app,client_secret:secret,grant_type:"client_credentials",scope:"https://graph.microsoft.com/.default"}),signal:AbortSignal.timeout(8000)});
 if(!token.ok)return json({ok:false,status:"token_failed",http_status:token.status,correlation_id:id},502);
 const access=(await token.json()).access_token;
 if(typeof access!=="string"||!access)return json({ok:false,status:"token_invalid",correlation_id:id},502);
 const results:Record<string,unknown>={};
 let passed=true;
 for(const [name,list] of Object.entries(lists)){
 const base=new URL("https://graph.microsoft.com/v1.0/sites/"+encodeURIComponent(site)+"/lists/"+list+"/items/delta");
 const safe=(s:unknown):s is string=>{try{if(typeof s!=="string")return false;const u=new URL(s);return u.origin===base.origin&&decodeURIComponent(u.pathname)===decodeURIComponent(base.pathname)&&!u.username&&!u.password&&!u.hash}catch{return false}};
 const read=async(url:string)=>{
 if(!safe(url))throw Error("cursor_denied");
 const r=await fetch(url,{method:"GET",redirect:"error",headers:{Authorization:"Bearer "+access},signal:AbortSignal.timeout(8000)});
 if(!r.ok)return {status:r.status,items:null,next:null,delta:null};
 const b=await r.json();
 if(!Array.isArray(b.value))throw Error("invalid_page");
 const next=b["@odata.nextLink"],delta=b["@odata.deltaLink"];
 if((next!==undefined)===(delta!==undefined)||!safe(next??delta))throw Error("invalid_cursor");
 return {status:r.status,items:b.value.length,next:next??null,delta:delta??null};
 };
 try{
 const sample=new URL(base);sample.searchParams.set("$top","1");sample.searchParams.set("$expand",name==="header"?"fields($select=Title,cliente,Estado_venta)":"fields($select=Title,cliente,Producto0,Ave,Proveedor,unidades,cantidad,cantidadhembra,cantidadmacho,Cantidad_confirmada,Hembra_Confirmado,Macho_confirmado)");
 const first=await read(sample.href);
 const latest=new URL(base);latest.searchParams.set("token","latest");
 const anchor=await read(latest.href);
 const follow=anchor.delta?await read(anchor.delta):null;
 const ok=first.status===200&&anchor.status===200&&anchor.items===0&&!!anchor.delta&&follow?.status===200;
 passed=passed&&ok;
 results[name]={ok,initial_http:first.status,initial_items:first.items,initial_next:!!first.next,initial_delta:!!first.delta,latest_http:anchor.status,latest_items:anchor.items,latest_delta:!!anchor.delta,replay_http:follow?.status??null,replay_items:follow?.items??null,replay_next:!!follow?.next,replay_delta:!!follow?.delta};
 }catch{passed=false;results[name]={ok:false,status:"probe_failed"}}
 }
 return json({ok:passed,status:passed?"delta_probe_pass":"delta_probe_incomplete",correlation_id:id,latency_ms:Date.now()-start,lists:results,persisted:false},passed?200:502);
 }catch{return json({ok:false,status:"diagnostic_failed",correlation_id:id},502)}
});
