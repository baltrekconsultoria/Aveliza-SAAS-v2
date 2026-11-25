/** Mounted browser integration of exact Cloud contracts. CI-only loopback HTTP,
 * fixture Auth and real restricted PostgreSQL TLS behind hosted handlers.
 */
import assert from "node:assert/strict";
import {createServer} from "node:http";
import type {AddressInfo} from "node:net";
import {randomUUID} from "node:crypto";
import {JSDOM} from "jsdom";
import {createCloudReadTransport,P06_ORIGIN,P06_READ_URL,P06_PROJECT} from "../../../src/qaPersistence/cloudReadTransport";
import {createCloudFunctionalTransport} from "../../../src/qaPersistence/cloudFunctionalTransport.review";
import {createDispatchController} from "../../../src/qaPersistence/dispatchController";
import {createOperationsController} from "../../../src/qaPersistence/operationsController";
import type {Reception,Route} from "../../../src/qaPersistence/operationsContract";
type Handler=(r:Request)=>Promise<Response>;
export async function exerciseCloudMounted(input:{actor:string;token:string;load:string;lot:string;route:string;requestKey:string;assignment:string;reservation:string;demand:string;bucket:string;masked:Handler;reader:Handler;writer:Handler;balance:()=>string;lose:(v:boolean)=>void}){
 if(process.env.PGHOST!=="127.0.0.1"||process.env.PGDATABASE!=="aveliza_persist06_disposable"||process.env.DATABASE_URL||process.env.SUPABASE_DB_URL)throw Error("WRONG_DATABASE");
 let mode:"ro"|"rw"="ro",writes=0,reads=0,session:{actor:string;token:string}|null={actor:input.actor,token:input.token};
 const server=createServer(async(req,res)=>{
  const reply=(status:number,body:string)=>{res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end(body);};
  try{
   if(req.socket.remoteAddress!=="127.0.0.1"||req.method!=="POST"||req.headers.origin!==P06_ORIGIN||!["/read","/write"].includes(req.url??""))return reply(403,'{"ok":false,"code":"DENIED"}');
   const chunks:Buffer[]=[];let size=0;for await(const chunk of req){const b=Buffer.from(chunk);size+=b.length;if(size>65536)return reply(413,'{"ok":false,"code":"TOO_LARGE"}');chunks.push(b);}
   const headers=new Headers();for(const [k,v] of Object.entries(req.headers))if(typeof v==="string")headers.set(k,v);
   const isWrite=req.url==="/write";if(isWrite)writes++;else reads++;
   const handler=isWrite?input.writer:mode==="ro"?input.masked:input.reader;
   const result=await handler(new Request(P06_PROJECT+"/functions/v1/persist06-qa"+req.url,{method:"POST",headers,body:Buffer.concat(chunks)}));
   reply(result.status,await result.text());
  }catch{reply(503,'{"ok":false,"code":"UNCONFIRMED"}');}
 });
 await new Promise<void>((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",()=>{server.removeListener("error",reject);resolve();});});
 const local="http://127.0.0.1:"+(server.address() as AddressInfo).port;
 const fetcher:typeof fetch=async(url,options)=>{
  assert.ok(url===P06_READ_URL||url===P06_PROJECT+"/functions/v1/persist06-qa/write","fixed Cloud endpoint");
  const headers=new Headers(options?.headers);headers.set("Origin",P06_ORIGIN);
  return fetch(local+String(url).slice(String(url).lastIndexOf("/")),{...options,headers});
 };
 const dom=new JSDOM("<div id='root'></div>",{url:P06_ORIGIN});
 for(const name of ["window","document","navigator","HTMLElement","Element","Node","Event","MouseEvent"])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
 (globalThis as Record<string,unknown>).IS_REACT_ACT_ENVIRONMENT=true;
 const React=await import("react"),{createRoot}=await import("react-dom/client"),{R7ConnectedSurface}=await import("../../../src/qaPersistence/R7ConnectedSurface");
 const {act}=React;let root:ReturnType<typeof createRoot>|null=null;
 const common={origin:P06_ORIGIN,key:"sb_publishable_fixture",actor:input.actor,session:async()=>session,fetcher};
 const readonlyStorage={getItem:(_key:string)=>null,setItem:()=>{throw Error("READ_ONLY");},removeItem:()=>{throw Error("READ_ONLY");}};
 const button=(text:string)=>{const b=[...document.querySelectorAll("button")].find(x=>x.textContent===text);assert.ok(b,text);return b;};
 const mount=async(binding:Parameters<typeof R7ConnectedSurface>[0]["binding"],ro:boolean)=>{
  if(root)await act(async()=>root!.unmount());
  root=createRoot(document.getElementById("root")!);
  await act(async()=>root!.render(<R7ConnectedSurface binding={binding} mode={ro?"cloud-ro":"local"}/>));
 };
 const readOnlyButtons=()=>{for(const b of document.querySelectorAll("button"))if(/Asignar pedido|Cancelar reserva|Guardar corrección|Registrar pesada|Cerrar ticket|Confirmar ingreso|Registrar llegada|Registrar entrega|Registrar devolución|Retener para almacén|Recolocar producto|Aceptar recepción física/.test(b.textContent??""))assert.equal(b.disabled,true,b.textContent??"");};
 const refresh=async(c:{refresh:()=>Promise<void>;getState:()=>{snapshot:unknown;message:string}},label:string)=>{
  const b=button(label);assert.equal(b.disabled,false);await act(async()=>{await c.refresh();});assert.ok(c.getState().snapshot,c.getState().message);
 };
 try{
  const dispatch=createDispatchController({load:input.load,identity:input.actor,storage:readonlyStorage,send:createCloudReadTransport({...common,module:"DISPATCH",context:input.load}),newId:randomUUID});
  await mount({module:"DISPATCH",controller:dispatch},true);await refresh(dispatch,"Consultar carga");
  assert.equal(dispatch.getState().snapshot?.can_assign,false);assert.match(document.querySelector("[data-testid=capacity]")?.textContent??"",/0 \/ 10/);readOnlyButtons();
  const reception=createOperationsController({module:"RECEPTION",context:input.lot,identity:input.actor,storage:readonlyStorage,send:createCloudReadTransport({...common,module:"RECEPTION",context:input.lot}),newId:randomUUID});
  await mount({module:"RECEPTION",controller:reception},true);await refresh(reception,"Consultar datos");assert.ok(document.querySelector("[data-testid=reception-stock]"));assert.ok(Object.values((reception.getState().snapshot as Reception).permissions).every(x=>!x));readOnlyButtons();
  await act(async()=>button("Pesaje HMI").click());assert.ok(document.querySelector("[data-testid=r7-net-total]"));assert.equal(document.querySelector("input[type=file]"),null);readOnlyButtons();
  const reparto=createOperationsController({module:"REPARTO",context:input.route,identity:input.actor,storage:readonlyStorage,send:createCloudReadTransport({...common,module:"REPARTO",context:input.route}),newId:randomUUID});
  await mount({module:"REPARTO",controller:reparto},true);await refresh(reparto,"Consultar datos");assert.ok(document.querySelector("[data-testid=r7-route-summary]"));assert.equal(document.querySelector("[data-testid=r7-route-summary] .r7-evidence"),null);assert.equal(document.querySelector("input[type=file]"),null);assert.ok(Object.values((reparto.getState().snapshot as Route).permissions).every(x=>!x));readOnlyButtons();
  await act(async()=>button("Aceptación física en almacén").click());assert.equal(document.querySelector("input[aria-label=Jabas]"),null);readOnlyButtons();
  assert.equal(writes,0);assert.equal(reads,3);assert.equal(input.balance(),"10:0:10:0");
  session=null;await act(async()=>reparto.refresh());assert.equal(reparto.getState().snapshot,null);assert.equal(reads,3);
  session={actor:input.actor,token:input.token};console.log("P06_CLOUD_MOUNTED_RO_PASS: five views, real HTTP and restricted PostgreSQL TLS, zero writes");
  mode="rw";
  const storage=dom.window.sessionStorage;
  const send=createCloudFunctionalTransport({...common,module:"DISPATCH",context:input.load});
  const ids=[randomUUID(),input.requestKey,input.assignment,input.reservation,randomUUID()];
  const c=createDispatchController({load:input.load,identity:input.actor,storage,send,newId:()=>ids.shift()??randomUUID()});
  await mount({module:"DISPATCH",controller:c},false);await refresh(c,"Consultar carga");assert.equal(c.getState().snapshot?.can_assign,true);
  input.lose(true);
  await act(async()=>c.assign(input.demand,input.bucket,3));
  assert.equal(writes,1);assert.equal(input.balance(),"10:3:7:1");assert.equal(c.getState().pending?.key,input.requestKey);assert.equal(c.getState().snapshot,null);
  input.lose(false);
  const reopened=createDispatchController({load:input.load,identity:input.actor,storage,send,newId:randomUUID});
  await mount({module:"DISPATCH",controller:reopened},false);
  assert.equal(reopened.getState().pending?.key,input.requestKey);
  await act(async()=>reopened.recover());
  assert.equal(reopened.getState().pending,null);assert.equal(reopened.getState().receipt?.request_key,input.requestKey);assert.equal(reopened.getState().snapshot?.used,3);assert.equal(writes,1);assert.equal(storage.length,0);
  assert.match(document.querySelector("[data-testid=capacity]")?.textContent??"",/3 \/ 10/);
  console.log("P06_CLOUD_MOUNTED_RW_PASS: real commit, lost acknowledgement, remount, receipt recovery and updated capacity; no second write");
 }finally{
  input.lose(false);
  if(root)await act(async()=>root!.unmount());dom.window.close();
  await new Promise<void>((resolve,reject)=>{server.close(e=>e?reject(e):resolve());server.closeAllConnections();});
 }
}
