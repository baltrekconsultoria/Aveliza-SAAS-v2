import {createWorkerHttpHandler} from "../../supabase/functions/_shared/persist07SalesWorkerHttp.review.ts";
// Deno supplies this API at runtime; the Node-oriented project typecheck has no Deno globals.
declare const Deno: { test(name: string, fn: () => Promise<void>): void };
const key="fixture-only-not-a-real-secret-0123456789";
const site="baltrek.sharepoint.com,98f47bfa-d1d6-41d1-8a79-fe8289f7b6c9,84397a7c-45fd-49e7-92d8-baa51abf699f";
const e:Record<string,string>={PERSIST07_WORKER_ENABLED:"true",PERSIST07_WORKER_INVOKE_KEY:key,WAREHOUSE_T2_MS_TENANT_ID:"e23d103f-a1b0-4e29-bde4-49d1d7547022",WAREHOUSE_T2_MS_CLIENT_ID:"a96b3a8e-be15-402e-841b-716d7ac18f56",WAREHOUSE_T2_MS_CLIENT_SECRET:"fixture-secret",WAREHOUSE_T2_MS_SITE_ID:site,SUPABASE_SERVICE_ROLE_KEY:"fixture-db",SUPABASE_URL:"https://tvwjtuotawpamkgtiote.supabase.co"};
const assert=(v:unknown,msg="assertion")=>{if(!v)throw Error(msg)};
const req=(body:unknown,k=key)=>new Request("https://fixture.invalid",{method:"POST",headers:{"x-p07-worker-key":k},body:JSON.stringify(body)});
const response=(body:unknown)=>new Response(JSON.stringify(body));
Deno.test("disabled and unauthorized never contact network",async()=>{
 const fetchFn:typeof fetch=()=>{throw Error("network forbidden")};
 const handler=createWorkerHttpHandler({env:k=>k==="PERSIST07_WORKER_ENABLED"?"":e[k]??"",fetchFn});
 assert((await handler(req({list:"TBR_CLIENTES"}))).status===503);
 const enabled=createWorkerHttpHandler({env:k=>e[k]??"",fetchFn});
 assert((await enabled(req({list:"TBR_CLIENTES"},"wrong"))).status===403);
 assert((await enabled(req({list:"TBR_CLIENTES",scope:"SYNTHETIC_QA"}))).status===400);
 assert((await enabled(req({list:["TBR_CLIENTES"]}))).status===400);
 assert((await enabled(req({list:"x".repeat(300)}))).status===400);
 assert((await enabled(new Request("https://fixture.invalid"))).status===405);
 assert((await enabled(req({list:"TBR_CLIENTES"}))).status===502);
});
Deno.test("one productive page; opaque cursor and tokens never returned",async()=>{
 let pending:any=null;let fence="";const ops:string[]=[];let graphCalls=0;
 const list="TBR_CLIENTES",run="fixture-run";
 const fetchFn:typeof fetch=async(input,init)=>{
 const u=new URL(String(input));
 if(u.hostname==="login.microsoftonline.com"){assert(init?.method==="POST");return response({access_token:"fixture-graph"})}
 if(u.hostname==="graph.microsoft.com"){
 graphCalls++;assert(init?.method==="GET");assert(u.pathname.includes("aad2d504-bf05-4cef-a14b-17dc69068aa5"));assert(u.searchParams.get("token")===null);
 const next=new URL(u);next.pathname=next.pathname.replaceAll(",","%2C");next.searchParams.set("opaque","fixture-cursor");
 return response({value:[{id:"1",eTag:"v1",fields:{Title:"fixture-title"}}],"@odata.deltaLink":next.href});
 }
 assert(u.origin===e.SUPABASE_URL&&u.pathname==="/rest/v1/rpc/p07_sales_worker_step");
 const b=JSON.parse(String(init?.body));assert(b.p_scope==="PRODUCTIVE"&&b.p_list===list);
 ops.push(b.p_op);
 switch(b.p_op){
 case "ACQUIRE":fence=b.p_fence;return response({fence});
 case "LOAD":return response(null);
 case "RESUME":return response({scope:"PRODUCTIVE",source_list:list,run_id:run,status:"RUNNING",run_kind:"BASELINE",cursor_state:"INITIAL",cursor_url:null,cursor_version:0});
 case "SAVE":pending=b.p_payload;assert(pending.page.items[0].display_label==="fixture-title");return response({});
 case "APPLY":assert(b.p_payload.requestKey===pending.requestKey);return response({run_id:run,cursor_version:1,final_page:true,replayed:false});
 case "CLEAR":pending=null;return response({});
 case "RELEASE":return response({});
 default:throw Error("unexpected op");
 }
 };
 const handler=createWorkerHttpHandler({env:k=>e[k]??"",fetchFn});
 const r=await handler(req({list}));const t=await r.text();
 assert(r.status===200,t);assert(graphCalls===1);assert(pending===null);
 assert(ops.join(",")==="ACQUIRE,LOAD,RESUME,SAVE,APPLY,CLEAR,RELEASE");
 for(const secret of ["fixture-title","fixture-cursor","fixture-db","fixture-graph","fixture-secret"])assert(!t.includes(secret));
});
