/** FUN-03: the server's verification of a site order lasts 10 minutes. Orders in use are read again before it expires. */
import type {SelectiveOrderPort} from './selectiveOrderTransport';

export const PROOF_RENEW_AFTER_MS=7*60_000;
const PARALLEL=6,ORDER_ID=/^[1-9][0-9]{0,9}$/;
const verified=new Map<string,number>();
const prefix=(actor:string,day:string)=>actor+'|'+day+'|';

/** Called for every detail read in which the server recorded its verification. */
export function noteOrderProof(actor:string,day:string,id:string,at=Date.now()){verified.set(prefix(actor,day)+id,at);}

export function verifiedOrderIds(actor:string,day:string):string[]{
 const start=prefix(actor,day);
 return [...verified.keys()].filter(k=>k.startsWith(start)).map(k=>k.slice(start.length));
}

/** Orders a session refers to: the server checks all of them before reading or changing it. */
export function referencedOrderIds(...payloads:unknown[]):string[]{
 const ids=new Set<string>(),list=(v:unknown)=>Array.isArray(v)?v as Record<string,unknown>[]:[];
 const add=(v:unknown)=>{const id=(v as {orderId?:unknown}|null|undefined)?.orderId;if(typeof id==='string'&&ORDER_ID.test(id))ids.add(id);};
 for(const payload of payloads){
  const p=(payload??{}) as {plans?:unknown;captures?:unknown;history?:unknown;gridDistribution?:{cells?:unknown}};
  list(p.plans).forEach(add);list(p.captures).forEach(add);list(p.gridDistribution?.cells).forEach(add);
  for(const h of list(p.history)){add(h?.before);add(h?.after);}
 }
 return [...ids];
}

export function staleOrderIds(actor:string,day:string,ids:readonly string[],now=Date.now()):string[]{
 return [...new Set(ids)].filter(id=>ORDER_ID.test(id)&&now-(verified.get(prefix(actor,day)+id)??-Infinity)>=PROOF_RENEW_AFTER_MS);
}

/**
 * Reads again only the orders whose verification is old or unknown. false = the source could not be consulted
 * (network, limit or server error). Any other answer is left to the server, which decides on the operation.
 */
export async function renewOrderProofs(port:Pick<SelectiveOrderPort,'invoke'>,actor:string,day:string,ids:readonly string[],signal:AbortSignal):Promise<boolean>{
 const pending=staleOrderIds(actor,day,ids);let next=0,available=true;
 await Promise.all(Array.from({length:Math.min(PARALLEL,pending.length)},async()=>{
  while(available&&!signal.aborted&&next<pending.length){
   const id=pending[next++];
   try{const reply=await port.invoke({header_id:id,delivery_date:day,scope:'site'},signal);if(reply.status===429||reply.status>=500)available=false;}
   catch{available=false;}
  }
 }));
 return available&&!signal.aborted;
}
