import {isOperationalDate} from './operationalDay';

/** Candidate F56 transport contract. It does not create an endpoint or authorize writes. */
type Session={actor:string;token:string};
export type F56ProgramInput={id:string;expected:number;distributions:unknown[]};
export type F56ReceiptItem={program:string;revision:number};
export type F56Receipt={items:F56ReceiptItem[];replayed:boolean};
export type F56Port={enabled:boolean;actor:string;session:()=>Promise<Session|null>;invoke:(kind:'save'|'receipt'|'load',payload:Record<string,unknown>,signal:AbortSignal)=>Promise<{status:number;data:unknown}>};
export type F56Result={ok:true;receipt:F56Receipt}|{ok:false;reason:'disabled'|'invalid'|'denied'|'conflict'|'rejected'|'cancelled'|'unknown'};
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const fail=(reason:Extract<F56Result,{ok:false}>['reason']):F56Result=>({ok:false,reason});
const record=(x:unknown):x is Record<string,unknown>=>typeof x==='object'&&x!==null&&!Array.isArray(x);
function parseReceipt(data:unknown,expected:Map<string,number>):F56Receipt|null{
 if(!record(data)||!Array.isArray(data.items)||data.items.length!==expected.size||typeof data.replayed!=='boolean')return null;
 const seen=new Set<string>(),items:F56ReceiptItem[]=[];
 for(const row of data.items){
  if(!record(row)||!uuid(row.program)||!Number.isSafeInteger(row.revision)||typeof row.revision!=='number')return null;
  const id=row.program.toLowerCase(),revision=expected.get(id);
  if(revision===undefined||seen.has(id)||row.revision!==revision+1)return null;
  seen.add(id);items.push({program:row.program,revision:row.revision});
 }
 return {items,replayed:data.replayed};
}
/** Retain requestId and expected revisions across reload; query receipt after any unknown outcome. */
export async function invokeF56(port:F56Port,kind:'save'|'receipt',day:string,requestId:string,items:F56ProgramInput[],signal:AbortSignal):Promise<F56Result>{
 if(!port.enabled)return fail('disabled');
 if(!isOperationalDate(day)||!uuid(requestId)||!Array.isArray(items)||items.length<1||items.length>20)return fail('invalid');
 const expected=new Map<string,number>();
 for(const item of items){
  if(!record(item)||!uuid(item.id)||!Number.isSafeInteger(item.expected)||typeof item.expected!=='number'||item.expected<0||!Array.isArray(item.distributions)||item.distributions.length>100)return fail('invalid');
  const id=item.id.toLowerCase();if(expected.has(id))return fail('invalid');expected.set(id,item.expected);
 }
 let sent=false;
 try{
  const before=await port.session();if(signal.aborted)return fail('cancelled');
  if(!before||before.actor!==port.actor||!before.token)return fail('denied');
  const payload=kind==='save'?{p_request:requestId,p_day:day,p_items:items}:{p_request:requestId,p_day:day};
  sent=true;const response=await port.invoke(kind,payload,signal);
  if(signal.aborted)return fail('unknown');
  const after=await port.session();if(signal.aborted||!after||after.actor!==before.actor||after.token!==before.token)return fail('unknown');
  if(response.status===401||response.status===403)return fail('denied');
  if(response.status===409)return fail('conflict');
  if(response.status===422)return fail('rejected');
  if(response.status!==200)return fail('unknown');
  const receipt=parseReceipt(response.data,expected);return receipt?{ok:true,receipt}:fail('unknown');
 }catch{return fail(sent?'unknown':signal.aborted?'cancelled':'denied');}
}

export type F56ProgramSnapshot={program:string;day:string;revision:number;distributions:unknown[]};
export type F56LoadResult={ok:true;snapshot:F56ProgramSnapshot}|{ok:false;reason:'disabled'|'invalid'|'denied'|'cancelled'|'unknown'};
/** A future certified port may load a revision; no RPC is mounted here. */
export async function loadF56Program(port:F56Port,day:string,program:string,signal:AbortSignal):Promise<F56LoadResult>{
 if(!port.enabled)return {ok:false,reason:'disabled'};
 if(!isOperationalDate(day)||!uuid(program))return {ok:false,reason:'invalid'};
 try{
  const before=await port.session();if(signal.aborted)return {ok:false,reason:'cancelled'};
  if(!before||before.actor!==port.actor||!before.token)return {ok:false,reason:'denied'};
  const reply=await port.invoke('load',{p_day:day,p_program:program},signal);
  if(signal.aborted)return {ok:false,reason:'cancelled'};
  const after=await port.session();if(signal.aborted)return {ok:false,reason:'cancelled'};
  if(!after||after.actor!==before.actor||after.token!==before.token)return {ok:false,reason:'denied'};
  if(reply.status===401||reply.status===403)return {ok:false,reason:'denied'};
  const x=reply.data;
  if(reply.status!==200||!record(x)||!uuid(x.program)||x.program.toLowerCase()!==program.toLowerCase()||x.day!==day||typeof x.revision!=='number'||!Number.isSafeInteger(x.revision)||x.revision<1||!Array.isArray(x.distributions))return {ok:false,reason:'unknown'};
  return {ok:true,snapshot:{program:x.program,day,revision:x.revision,distributions:x.distributions}};
 }catch{return {ok:false,reason:signal.aborted?'cancelled':'unknown'};}
}
