/** Server-only review artifact, not deployed Edge Function.
 * authenticate must verify this exact JWT with trusted Auth (e.g. getUser).
 * Decoding a token is NOT authentication; fixture test uses a real signed JWT.
 */
import {parseSnapshot} from "../../src/qaPersistence/dispatchContract.ts";
import {parseOperationsSnapshot,type Module} from "../../src/qaPersistence/operationsContract.ts";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const id=(v:unknown):v is string=>typeof v==="string"&&UUID.test(v);
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const ops:Record<string,readonly string[]>={DISPATCH:["ASSIGN","CANCEL","REASSIGN","READ","SNAPSHOT"],RECEPTION:["CORRECT","RECORD","CLOSE","RECEIVE","READ","SNAPSHOT"],REPARTO:["ARRIVE","DELIVER","RETURN","RELOCATE","HANDOFF","ACCEPT","READ","SNAPSHOT"]};
type User={id:string;is_anonymous:boolean};
export type Assertion={actor:string;session:string;module:string;operation:string;requestKey:string;body:string;expiry:number;signature:string};
export type BoundaryDeps={enabled:boolean;issuer:string;origins:ReadonlySet<string>;authenticate:(token:string)=>Promise<User|null>;sign:(message:string)=>Promise<string>;invoke:(assertion:Assertion)=>Promise<unknown>;now?:()=>number;channel?:"write"};
function claims(token:string):Record<string,unknown>|null{
 try{const parts=token.split(".");if(parts.length!==3||!parts.every(p=>/^[A-Za-z0-9_-]+$/.test(p)))return null;
 const raw=atob(parts[1].replace(/-/g,"+").replace(/_/g,"/"));const decoded=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(raw,c=>c.charCodeAt(0))));
 return object(decoded)?decoded:null;}catch{return null;}
}
export function createPersistenceHttpBoundary(d:BoundaryDeps){
 return async (req:Request):Promise<Response>=>{
 const origin=req.headers.get("origin"),headers:Record<string,string>={"Cache-Control":"no-store","Content-Type":"application/json","X-Content-Type-Options":"nosniff","Vary":"Origin"};
 const reply=(status:number,code:string,result?:unknown)=>new Response(JSON.stringify({ok:status===200,code,...(status===200?{result}:{})}),{status,headers});
 if(origin&&!d.origins.has(origin))return reply(403,"ORIGIN_DENIED");
 if(origin){headers["Access-Control-Allow-Origin"]=origin;headers["Access-Control-Allow-Methods"]="POST, OPTIONS";headers["Access-Control-Allow-Headers"]="authorization, content-type, apikey, x-client-info";}
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(!d.enabled)return reply(404,"PILOT_DISABLED");
 if(req.method!=="POST")return reply(405,"METHOD_DENIED");
 if(!d.issuer||!d.origins.size)return reply(503,"NOT_CONFIGURED");
 const bearer=req.headers.get("authorization")??"";
 if(!/^Bearer [A-Za-z0-9_.-]{1,16384}$/.test(bearer))return reply(401,"UNAUTHORIZED");
 const token=bearer.slice(7);
 let user:User|null;try{user=await d.authenticate(token);}catch{return reply(503,"AUTH_UNAVAILABLE");}
 if(!user||!id(user.id)||user.is_anonymous!==false)return reply(401,"UNAUTHORIZED");
 const c=claims(token),now=d.now??(()=>Math.floor(Date.now()/1000)),n=now();
 if(!c||!id(c.sub)||c.sub.toLowerCase()!==user.id.toLowerCase()||!id(c.session_id)||c.iss!==d.issuer||c.aud!=="authenticated"||c.role!=="authenticated"||c.is_anonymous!==false||typeof c.exp!=="number"||!Number.isSafeInteger(c.exp)||c.exp<=n||(c.nbf!==undefined&&(typeof c.nbf!=="number"||!Number.isSafeInteger(c.nbf)||c.nbf>n)))return reply(401,"UNAUTHORIZED");
 let parsed:unknown;
 try{
 const length=req.headers.get("content-length");if(length!==null&&(!/^\d+$/.test(length)||Number(length)>65536))return reply(413,"TOO_LARGE");
 const reader=req.body?.getReader();if(!reader)return reply(400,"INVALID_BODY");
 const chunks:Uint8Array[]=[];let total=0;
 for(;;){const r=await reader.read();if(r.done)break;total+=r.value.byteLength;if(total>65536){await reader.cancel();return reply(413,"TOO_LARGE");}chunks.push(r.value);}
 const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 parsed=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
 }catch{return reply(400,"INVALID_BODY");}
 if(!object(parsed)||Object.keys(parsed).sort().join(",")!=="module,operation,payload,request_key"||typeof parsed.module!=="string"||!Object.prototype.hasOwnProperty.call(ops,parsed.module)||typeof parsed.operation!=="string"||!ops[parsed.module].includes(parsed.operation)||!id(parsed.request_key)||!object(parsed.payload))return reply(400,"INVALID_COMMAND");
 if(d.channel==="write"&&(parsed.operation==="READ"||parsed.operation==="SNAPSHOT"))return reply(403,"CHANNEL_DENIED");
 const forbidden=new Set(["actor","actor_id","actor_profile_id","recorded_by","session_id","scope","scope_id","role","user_metadata","app_metadata"]);
 const stack:unknown[]=[parsed.payload];while(stack.length){const x=stack.pop();if(Array.isArray(x))stack.push(...x);else if(object(x)){for(const [k,v] of Object.entries(x)){if(forbidden.has(k))return reply(400,"IDENTITY_FIELD_DENIED");stack.push(v);}}}
 if(parsed.operation==="READ"&&Object.keys(parsed.payload).length)return reply(400,"INVALID_COMMAND");
 const snapshotField=parsed.module==="DISPATCH"?"load_id":parsed.module==="RECEPTION"?"lot_id":"route_id";
 if(parsed.operation==="SNAPSHOT"&&(Object.keys(parsed.payload).join(",")!==snapshotField||!id(parsed.payload[snapshotField])||String(parsed.payload[snapshotField])!==String(parsed.payload[snapshotField]).toLowerCase()))return reply(400,"INVALID_COMMAND");
 const actor=user.id.toLowerCase(),session=c.session_id.toLowerCase(),module=parsed.module,operation=parsed.operation,requestKey=parsed.request_key.toLowerCase(),body=JSON.stringify(parsed.payload),current=now(),expiry=Math.min(current+20,c.exp-1);
 if(expiry<=current)return reply(401,"UNAUTHORIZED");
 try{
 const signature=await d.sign([d.channel==="write"?"P06W-v1":"P06B-v1",actor,session,module,operation,requestKey,expiry,body].join(":"));
 const r=await d.invoke({actor,session,module,operation,requestKey,body,expiry,signature});
 if(operation==="SNAPSHOT"){const snap=module==="DISPATCH"?parseSnapshot(r,String(parsed.payload[snapshotField]),requestKey):parseOperationsSnapshot(r,module as Module,String(parsed.payload[snapshotField]),requestKey);return snap?reply(200,"SNAPSHOT",{...snap,ok:true,operation:"SNAPSHOT",request_key:requestKey}):reply(503,"UNCONFIRMED");}
 if(r===null&&operation==="READ")return reply(200,"RECEIPT_UNKNOWN",null);
 if(!object(r)||r.ok!==true||r.request_key!==requestKey||typeof r.operation!=="string"||!ops[module].includes(r.operation)||r.operation==="READ"||r.operation==="SNAPSHOT"||(operation!=="READ"&&r.operation!==operation)||typeof r.replayed!=="boolean")return reply(503,"UNCONFIRMED");
 // Explicit output projection; no error text, tokens, SQL or arbitrary fields.
 const allowed=module==="DISPATCH"?["assignment_id","reservation_id"]:module==="RECEPTION"?["lot_id","business_id"]:["route_id","line_id"];
 const result:Record<string,unknown>={ok:true,request_key:requestKey,operation:r.operation,replayed:r.replayed};
 for(const field of allowed){if(!id(r[field])&&!(field==="line_id"&&r[field]===null))return reply(503,"UNCONFIRMED");result[field]=r[field];}
 return reply(200,"CONFIRMED",result);
 }catch{return reply(503,"UNCONFIRMED");}
 };
}
