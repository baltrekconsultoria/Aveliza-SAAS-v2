// Productive transport candidate. Disabled unless explicitly enabled and DB ACL opened.
import {createSalesWorker} from "../_shared/persist07SalesWorker.review.mjs";
import {createWorkerRpcAdapters} from "../_shared/persist07SalesWorkerRpc.review.mjs";
import {createGraphPageAdapter} from "../_shared/persist07SalesGraphPage.review.mjs";
const site="baltrek.sharepoint.com,98f47bfa-d1d6-41d1-8a79-fe8289f7b6c9,84397a7c-45fd-49e7-92d8-baa51abf699f";
const lists={TBR_CLIENTES:"aad2d504-bf05-4cef-a14b-17dc69068aa5",TBR_CLIENTES_DETALLE:"35088a16-5626-4254-b71e-39babfbf7281"} as const;
const scope="PRODUCTIVE";
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const env=(key:string)=>Deno.env.get(key)??"";
Deno.serve(async req=>{
 const correlation_id=crypto.randomUUID();
 if(req.method!=="POST")return json({ok:false,status:"method_denied"},405);
 if(env("PERSIST07_WORKER_ENABLED")!=="true")return json({ok:false,status:"worker_disabled"},503);
 const key=env("PERSIST07_WORKER_INVOKE_KEY");
 const supplied=req.headers.get("x-p07-worker-key")??"";
 if(key.length<32||supplied.length>1024)return json({ok:false,status:"forbidden"},403);
 const hash=async(s:string)=>new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));
 const a=await hash(key),b=await hash(supplied);let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
 if(diff!==0)return json({ok:false,status:"forbidden"},403);
 try{
 const url=new URL(req.url);
 if(url.search)return json({ok:false,status:"query_denied"},400);
 const bodyText=await req.text();if(bodyText.length>256)return json({ok:false,status:"body_denied"},400);
 const body=JSON.parse(bodyText);
 if(!body||typeof body!=="object"||Array.isArray(body)||Object.keys(body).length!==1||!Object.hasOwn(lists,body.list))return json({ok:false,status:"list_denied"},400);
 const list=body.list as keyof typeof lists;
 const tenant=env("WAREHOUSE_T2_MS_TENANT_ID"),app=env("WAREHOUSE_T2_MS_CLIENT_ID"),secret=env("WAREHOUSE_T2_MS_CLIENT_SECRET"),dbKey=env("SUPABASE_SERVICE_ROLE_KEY");
 const db=env("SUPABASE_URL");
 if(tenant!=="e23d103f-a1b0-4e29-bde4-49d1d7547022"||app!=="a96b3a8e-be15-402e-841b-716d7ac18f56"||env("WAREHOUSE_T2_MS_SITE_ID")!==site||!secret||!dbKey||db!=="https://tvwjtuotawpamkgtiote.supabase.co")return json({ok:false,status:"configuration_mismatch",correlation_id},503);
 const endpoints=Object.fromEntries(Object.entries(lists).map(([name,id])=>{
 const u=new URL("https://graph.microsoft.com/v1.0/sites/"+site+"/lists/"+id+"/items/delta");
 u.searchParams.set("$top","100");
 u.searchParams.set("$expand",name==="TBR_CLIENTES"?"fields($select=Title,cliente,Estado_venta)":"fields($select=Title,cliente,Producto0,Ave,Proveedor,unidades,cantidad,cantidadhembra,cantidadmacho,Cantidad_confirmada,Hembra_Confirmado,Macho_confirmado)");
 return [name,u.href];
 }));
 const rpc=async(name:string,args:Record<string,unknown>)=>{
 if(name!=="p07_sales_worker_step")throw Error("RPC_DENIED");
 const r=await fetch(db+"/rest/v1/rpc/"+name,{method:"POST",redirect:"error",headers:{apikey:dbKey,Authorization:"Bearer "+dbKey,"Content-Type":"application/json"},body:JSON.stringify(args),signal:AbortSignal.timeout(10000)});
 if(!r.ok)return {data:null,error:true};
 return {data:await r.json(),error:null};
 };
 const getToken=async()=>{
 const r=await fetch("https://login.microsoftonline.com/"+tenant+"/oauth2/v2.0/token",{method:"POST",redirect:"error",body:new URLSearchParams({client_id:app,client_secret:secret,grant_type:"client_credentials",scope:"https://graph.microsoft.com/.default"}),signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error("GRAPH_AUTH");
 return (await r.json()).access_token;
 };
 const {port,journal}=createWorkerRpcAdapters({rpc,uuid:()=>crypto.randomUUID(),scope});
 const graph=createGraphPageAdapter({scope,endpoints,getToken});
 const step=createSalesWorker({scope,endpoints,port,journal,graph,productiveAuthorized:true});
 const result=await step(list);
 return json({ok:true,status:"page_applied",correlation_id,...result});
 }catch{return json({ok:false,status:"worker_step_failed",correlation_id},502)}
});
