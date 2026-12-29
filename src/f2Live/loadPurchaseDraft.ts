import {isOperationalDate} from './operationalDay';
import {parseDraftPurchasePage,joinDraftPurchasePages,type DraftPurchaseItem} from './purchaseDraftContract';

type Session={actor:string;role:string;isAnonymous:boolean;accessToken:string}|null;
type Port={session:()=>Promise<Session>;readPage:(date:string,offset:number,signal:AbortSignal)=>Promise<{status:number;data:unknown}>};
export type DraftPurchaseLoadResult=
 |{status:'ready';items:DraftPurchaseItem[];coverage:'partial'|'unverified';has_more:boolean;route_allocation:'authorized_routes_only';receipt:'not_accredited';date_conflicts:number;purchases_without_items:number}
 |{status:'denied'|'cancelled'|'error'};
/** Isolated draft. Its port has no backend binding; each request is independently authorized. */
export async function loadDraftPurchaseScope(actor:string,date:string,port:Port,signal:AbortSignal):Promise<DraftPurchaseLoadResult>{
 if(!isOperationalDate(date))return {status:'error'};
 const valid=async()=>{const s=await port.session();return !!s&&s.actor===actor&&s.role==='authenticated'&&!s.isAnonymous&&!!s.accessToken};
 const pages=[];try{
  for(let offset=0;offset<=180;offset+=20){
   if(signal.aborted)return {status:'cancelled'};if(!await valid())return {status:'denied'};if(signal.aborted)return {status:'cancelled'};
   const result=await port.readPage(date,offset,signal);
   if(signal.aborted)return {status:'cancelled'};if(!await valid())return {status:'denied'};if(signal.aborted)return {status:'cancelled'};
   if(result.status===401||result.status===403)return {status:'denied'};if(result.status!==200)return {status:'error'};
   const page=parseDraftPurchasePage(result.data,date,offset);if(!page||offset>0&&page.items.length===0)return {status:'error'};pages.push(page);
   if(!page.has_more||page.navigation_limit_reached)break;
  }
  const result=joinDraftPurchasePages(pages);return result?{status:'ready',...result}:{status:'error'};
 }catch{return {status:signal.aborted?'cancelled':'error'};}
}
