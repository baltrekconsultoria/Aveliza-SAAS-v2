// A3 source only. No deployment until SQL session binding and recovery are certified.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const OPS=new Set(["READ","ARRIVAL","RECEIVE","MOVE","RESERVE","UNDO","AUTHORIZE","DEPART","RETURN_REQUEST","RETURN_ACCEPT"]);
type Identity={actor:string;session:string};
type Command={operation:string;request_key:string;payload:Record<string,unknown>};
export function createHandler(d:{enabled:boolean;allowedActors:Set<string>;allowedOrigins:Set<string>;authenticate:(jwt:string)=>Promise<Identity|null>;execute:((identity:Identity,command:Command)=>Promise<boolean|{snapshot:Record<string,unknown>}>)|null}){
 return async (r:Request):Promise<Response>=>{
  const cors:Record<string,string>={};
  const reply=(status:number,code:string,request_id?:string,snapshot?:Record<string,unknown>)=>new Response(JSON.stringify({ok:status===200,code,...(request_id?{request_id}:{}),...(snapshot?{snapshot}:{})}),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...cors}});
  const origin=r.headers.get("Origin");
  if(!origin||!d.allowedOrigins.has(origin))return reply(403,"ORIGIN_NOT_ALLOWED");
  Object.assign(cors,{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization, apikey, content-type","Vary":"Origin"});
  if(r.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  if(!d.enabled)return reply(404,"PILOT_DISABLED");
  if(r.method!=="POST")return reply(405,"METHOD_NOT_ALLOWED");
  if(!d.execute||!d.allowedActors.size)return reply(503,"SERVER_NOT_CONFIGURED");
  const bearer=r.headers.get("Authorization")??"";
  if(!/^Bearer [^ ]+$/.test(bearer))return reply(401,"UNAUTHORIZED");
  let identity:Identity|null;
  try{identity=await d.authenticate(bearer.slice(7));}catch{return reply(503,"AUTH_UNAVAILABLE");}
  if(!identity||!UUID.test(identity.actor)||!UUID.test(identity.session))return reply(401,"UNAUTHORIZED");
  if(!d.allowedActors.has(identity.actor.toLowerCase()))return reply(403,"FORBIDDEN");
  if(!(r.headers.get("Content-Type")??"").toLowerCase().startsWith("application/json"))return reply(415,"INVALID_CONTENT_TYPE");
  let command:Command;
  try{
   const reader=r.body?.getReader();if(!reader)return reply(400,"INVALID_BODY");
   const chunks:Uint8Array[]=[];let total=0;
   while(true){const part=await reader.read();if(part.done)break;total+=part.value.length;if(total>16384){await reader.cancel();return reply(413,"PAYLOAD_TOO_LARGE");}chunks.push(part.value);}
   const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
   const b=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
   if(!b||typeof b!=="object"||Array.isArray(b)||Object.keys(b).sort().join(",")!=="operation,payload,request_key"||!OPS.has(b.operation)||typeof b.request_key!=="string"||!UUID.test(b.request_key)||!b.payload||typeof b.payload!=="object"||Array.isArray(b.payload))return reply(400,"INVALID_COMMAND");
   command=b;
  }catch{return reply(400,"INVALID_BODY");}
  const requestId=crypto.randomUUID();
  try{const result=await d.execute(identity,command);return typeof result==="object"?reply(200,"SYNTHETIC_READ_OK",requestId,result.snapshot):result?reply(200,"SYNTHETIC_COMMAND_OK",requestId):reply(403,"COMMAND_DENIED",requestId);}
  catch{return reply(503,"COMMAND_UNAVAILABLE",requestId);}
 };
}
