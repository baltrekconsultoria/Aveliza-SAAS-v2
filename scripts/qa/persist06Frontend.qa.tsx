import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHmac,randomBytes,timingSafeEqual,randomUUID} from "node:crypto";
import {JSDOM} from "jsdom";
import {createPersistenceHttpBoundary,type Assertion} from "../../docs/persist06/persist06HttpBoundary";
import {createDispatchController,type Transport} from "../../src/qaPersistence/dispatchController";
import {startPersistenceLoopback} from "./persist06LoopbackServer";
if(process.env.PGHOST!=="127.0.0.1"||process.env.PGDATABASE!=="aveliza_persist06_disposable"||process.env.DATABASE_URL||process.env.SUPABASE_DB_URL)throw Error("WRONG_DATABASE");
const q=(v:unknown)=>"'"+String(v).replaceAll("'","''")+"'";
const sql=(s:string)=>execFileSync("psql",["-X","-v","ON_ERROR_STOP=1","-Atq","-c",s],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
const u=(n:number)=>"85000000-0000-4000-8000-"+String(n).padStart(12,"0");
const admin="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",other="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",load=u(1),fleet=u(2),bucket=u(3),demand=u(4),session=u(5),otherSession=u(6);
const secret=randomBytes(32),jwtSecret=randomBytes(32),issuer="https://fixture.invalid/auth/v1";
const mac=(key:Buffer,data:string)=>createHmac("sha256",key).update(data).digest();
const enc=(x:unknown)=>Buffer.from(JSON.stringify(x)).toString("base64url");
const token=(actor:string,sid:string)=>{const h=enc({alg:"HS256",typ:"JWT"}),b=enc({sub:actor,session_id:sid,iss:issuer,aud:"authenticated",role:"authenticated",is_anonymous:false,exp:Math.floor(Date.now()/1000)+300});return h+"."+b+"."+mac(jwtSecret,h+"."+b).toString("base64url");};
const makeHandler=(origin:string)=>createPersistenceHttpBoundary({enabled:true,issuer,origins:new Set([origin]),authenticate:async t=>{const [h,b,s]=t.split(".");const ex=mac(jwtSecret,h+"."+b),got=Buffer.from(s,"base64url");if(ex.length!==got.length||!timingSafeEqual(ex,got))return null;const c=JSON.parse(Buffer.from(b,"base64url").toString());return {id:c.sub,is_anonymous:false};},sign:async s=>mac(secret,s).toString("hex"),invoke:async(x:Assertion)=>JSON.parse(sql("set session authorization persist06_gateway; select coalesce(persist06_gate.invoke("+[x.actor,x.session,x.module,x.operation,x.requestKey,x.body,x.expiry,x.signature].map(q).join(",")+"),'null'::jsonb)"))});
sql("insert into persist06_gate.signing_key values(true,decode("+q(secret.toString("hex"))+",'hex')); insert into persist06_gate.sessions(id,actor,expires_at) values("+q(session)+","+q(admin)+",clock_timestamp()+interval '10 minutes'),("+q(otherSession)+","+q(other)+",clock_timestamp()+interval '10 minutes'); update persist06_gate.control set enabled=true,expires_at=clock_timestamp()+interval '10 minutes'; insert into public.fleet_units(id,status) values("+q(fleet)+",'active'); insert into t2.loads(id,fleet_unit_id) values("+q(load)+","+q(fleet)+"); insert into persist06_qa.loads(id,capacity_jabas,capacity_revision) values("+q(load)+",5,'CAP'); insert into persist06_qa.grants(actor,load_id,operation) select "+q(admin)+","+q(load)+",op from unnest(array['READ','ASSIGN','CANCEL']) op; insert into t2.inventory_buckets(id,scope_id,location_id,zone,lot_ref,product_ref,unit,physical_qty) values("+[bucket,"SYNTHETIC_QA","QA-UI-STOCK","STOCK","QA-UI","QA-P","JABAS"].map(q).join(",")+",5); insert into t2.inventory_demands(id,external_order_id,external_line_id,product_ref,unit,pending_qty) values("+[demand,"QA-UI","LINE","QA-P","JABAS"].map(q).join(",")+",5); insert into persist06_qa.demand_sources values("+q(demand)+",'R1'); insert into persist06_qa.dispatch_offers values("+[load,demand,bucket].map(q).join(",")+")");
const server=await startPersistenceLoopback({buildDir:"dist-qa-persistence-local",createHandler:makeHandler,session:()=>({actor:admin,load,token:token(admin,session)})});
const origin=server.origin;
const dom=new JSDOM("<div id='root'></div>",{url:origin});
for(const name of ["window","document","navigator","HTMLElement","Element","Node","Event","MouseEvent"])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
(globalThis as Record<string,unknown>).IS_REACT_ACT_ENVIRONMENT=true;
const React=await import("react"),{createRoot}=await import("react-dom/client"),{R7ConnectedSurface}=await import("../../src/qaPersistence/R7ConnectedSurface");
const {act}=React;
let drop=false,mutations=0;
const sendFor=(actor:string,sid:string):Transport=>async command=>{
 const response=await fetch(origin+"/qa-command",{method:"POST",headers:{authorization:"Bearer "+token(actor,sid),origin,"content-type":"application/json"},body:JSON.stringify(command)});
 const body=await response.json();if(command.operation==="ASSIGN"||command.operation==="CANCEL"){mutations++;if(drop){drop=false;throw Error("QA_RESPONSE_LOST_AFTER_COMMIT");}}return {status:response.status,body};
};
const send=sendFor(admin,session),storage=dom.window.sessionStorage;
const make=()=>createDispatchController({load,identity:admin,storage,send,newId:randomUUID});
let c=make(),root=createRoot(document.getElementById("root")!);
const mount=async()=>act(async()=>{root.render(<R7ConnectedSurface binding={{module:"DISPATCH",controller:c}}/>);});
const button=(text:string)=>{const b=[...document.querySelectorAll("button")].find(x=>x.textContent===text);assert.ok(b,text);return b;};
// act() flushes React updates, but a void click handler does not return its
// HTTP promise. Await the controller's actual busy -> idle transition, including
// the post-confirmation snapshot, without sleeping or changing production code.
const waitForIdle=(controller:ReturnType<typeof make>,label:string)=>new Promise<void>((resolve,reject)=>{
 let unsubscribe=()=>{};const timer=setTimeout(()=>{unsubscribe();reject(Error("QA_TIMEOUT "+label+"; "+controller.getState().message));},10000);
 const check=()=>{if(!controller.getState().busy){clearTimeout(timer);unsubscribe();resolve();}};
 unsubscribe=controller.subscribe(check);check();
});
const click=async(text:string)=>{const b=button(text);assert.equal(b.disabled,false,text);await act(async()=>{
 b.click();assert.equal(c.getState().busy,true,"Controller did not start: "+text);
 await waitForIdle(c,text);
});assert.equal(c.getState().busy,false,text);};
const set=async(selector:string,value:string)=>{const el=document.querySelector(selector) as HTMLInputElement|HTMLSelectElement;assert.ok(el);await act(async()=>{const proto=el.tagName==="SELECT"?dom.window.HTMLSelectElement.prototype:dom.window.HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,"value")!.set!.call(el,value);el.dispatchEvent(new dom.window.Event(el.tagName==="SELECT"?"change":"input",{bubbles:true}));});};
const stock=()=>sql("select concat(physical_qty,':',reserved_qty,':',(select pending_qty from t2.inventory_demands where id="+q(demand)+")) from t2.inventory_buckets where id="+q(bucket));
try{
 const page=await fetch(origin+"/");assert.equal(page.status,200);assert.match(await page.text(),/Aveliza PERSIST-06C QA/);
 const sessionReply=await fetch(origin+"/qa-session");assert.equal(sessionReply.status,200);assert.equal(sessionReply.headers.get("cache-control"),"no-store");assert.equal((await sessionReply.json()).load,load);
 assert.equal((await fetch(origin+"/qa-session",{headers:{origin:"https://evil.invalid"}})).status,403);
 // Separate transport/projection correctness from React synchronization.
 const probe=await send({module:"DISPATCH",operation:"SNAPSHOT",request_key:randomUUID(),payload:{load_id:load}});
 assert.equal(probe.status,200,"Initial HTTP snapshot must succeed");
 assert.equal((probe.body as {code?:string}).code,"SNAPSHOT");
 await mount();assert.equal(button("Tablero de despacho").getAttribute("aria-selected"),"true");assert.equal(button("Hoja de despacho QA").disabled,true);assert.equal(button("Pesaje HMI").disabled,true);await click("Consultar carga");assert.ok(c.getState().snapshot,c.getState().message);assert.equal(document.querySelector("[data-testid=capacity]")?.textContent,"0 / 5 jabas asignadas");assert.ok(document.querySelector("[data-testid=r7-connected-dispatch]"));assert.equal(document.querySelector("progress")?.getAttribute("value"),"0");
 const denied=await sendFor(other,otherSession)({module:"DISPATCH",operation:"SNAPSHOT",request_key:randomUUID(),payload:{load_id:load}});assert.equal(denied.status,503);
 await set("select",demand+":"+bucket);assert.equal(button("Asignar pedido").disabled,false);
 // Use default quantity 1. Lose the response only after PostgreSQL commits.
 drop=true;await click("Asignar pedido");assert.equal(stock(),"5:1:4");assert.ok(c.getState().pending);assert.equal(mutations,1);assert.match(document.body.textContent!,/Operación sin confirmar/);
 const pending=c.getState().pending!;assert.equal(storage.length,1);assert.ok(!storage.getItem(storage.key(0)!)!.includes("Bearer"));
 await act(async()=>root.unmount());c=make();root=createRoot(document.getElementById("root")!);await mount();
 assert.equal(c.getState().pending?.key,pending.key);await click("Consultar recibo");
 assert.equal(c.getState().pending,null);assert.equal(storage.length,0);assert.equal(c.getState().receipt?.request_key,pending.key);assert.equal(document.querySelector("[data-testid=capacity]")?.textContent,"1 / 5 jabas asignadas");assert.equal(document.querySelector("progress")?.getAttribute("value"),"1");assert.equal(mutations,1);
 await set("input[aria-label=Motivo]","QA cancel");await click("Cancelar reserva");assert.equal(stock(),"5:0:5");assert.equal(document.querySelector("[data-testid=capacity]")?.textContent,"0 / 5 jabas asignadas");assert.equal(mutations,2);
 const before=mutations;await act(async()=>{await c.assign(demand,bucket,6);});assert.equal(mutations,before);
 // Storage failure must prevent sending a mutation.
 const blocked=createDispatchController({load,identity:admin,send,storage:{getItem:()=>null,setItem:()=>{throw Error("quota");},removeItem:()=>{}},newId:randomUUID});await blocked.refresh();await blocked.assign(demand,bucket,1);assert.equal(blocked.getState().blocked,true);assert.equal(mutations,before);
 assert.equal(sql("select count(*) from persist06_qa.receipts where load_id="+q(load)),"2");
 assert.equal(sql("select count(*) from persist06_qa.audit where request_key in(select request_key from persist06_qa.receipts where load_id="+q(load)+")"),"2");
 console.log("PERSIST06_FRONTEND_PASS: mounted React, loopback HTTP, signed boundary, PostgreSQL commits, lost response, remount receipt recovery, cancel, no optimistic stock");
}finally{await act(async()=>root.unmount());dom.window.close();await server.close();sql("update persist06_gate.control set enabled=false,expires_at=clock_timestamp(); delete from persist06_gate.signing_key; delete from persist06_gate.sessions");}
