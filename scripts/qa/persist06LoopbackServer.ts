/** Disposable CI HTTP adapter. Never use as a hosted server or connect it to
 * real Auth. Session issued exclusively from fixture memory. No remote bind.
 */
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,join} from "node:path";
import type {AddressInfo} from "node:net";
export async function startPersistenceLoopback({buildDir,createHandler,session}:{buildDir:string;createHandler:(origin:string)=>(r:Request)=>Promise<Response>;session:()=>{token:string;actor:string;load:string}|{token:string;actor:string;module:"RECEPTION"|"REPARTO";context:string}}){
 if(process.env.PGHOST!=="127.0.0.1"||process.env.PGDATABASE!=="aveliza_persist06_disposable"||process.env.DATABASE_URL||process.env.SUPABASE_DB_URL)throw Error("WRONG_DATABASE");
 let origin="",handler:(r:Request)=>Promise<Response>;
 const base=resolve(buildDir);
 const server=createServer(async(req,res)=>{
  const send=(status:number,type:string,body:string|Buffer)=>{res.writeHead(status,{"Content-Type":type,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});res.end(body);};
  try{
   if(req.headers.host!==new URL(origin).host||req.socket.remoteAddress!=="127.0.0.1"||req.headers["sec-fetch-site"]==="cross-site"||(req.headers.origin&&req.headers.origin!==origin)){send(403,"application/json",'{"ok":false,"code":"ORIGIN_DENIED"}');return;}
   const path=req.url??"";
   if(req.method==="GET"&&path==="/qa-session"){send(200,"application/json",JSON.stringify(session()));return;}
   if(req.method==="POST"&&path==="/qa-command"){
    const chunks:Buffer[]=[];let size=0;
    for await(const chunk of req){const b=Buffer.from(chunk);size+=b.length;if(size>65536){send(413,"application/json",'{"ok":false,"code":"TOO_LARGE"}');return;}chunks.push(b);}
    const headers=new Headers();for(const [k,v] of Object.entries(req.headers))if(typeof v==="string")headers.set(k,v);
    const reply=await handler(new Request(origin+path,{method:"POST",headers,body:Buffer.concat(chunks)}));
    send(reply.status,"application/json",await reply.text());return;
   }
   if(req.method==="GET"&&(path==="/"||path==="/qa-persistence.html"||/^\/assets\/[A-Za-z0-9_.-]+\.(js|css)$/.test(path))){
    const file=path==="/"||path==="/qa-persistence.html"?"qa-persistence.html":path.slice(1);
    send(200,file.endsWith(".html")?"text/html; charset=utf-8":file.endsWith(".js")?"text/javascript; charset=utf-8":"text/css; charset=utf-8",await readFile(join(base,file)));return;
   }
   send(404,"application/json",'{"ok":false,"code":"NOT_FOUND"}');
  }catch{if(!res.headersSent)send(503,"application/json",'{"ok":false,"code":"UNCONFIRMED"}');else res.end();}
 });
 server.requestTimeout=10000;server.headersTimeout=5000;
 await new Promise<void>((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",()=>{server.removeListener("error",reject);resolve();});});
 origin="http://127.0.0.1:"+ (server.address() as AddressInfo).port;
 handler=createHandler(origin);
 return {origin,close:()=>new Promise<void>((resolve,reject)=>{server.close(e=>e?reject(e):resolve());server.closeAllConnections();})};
}
