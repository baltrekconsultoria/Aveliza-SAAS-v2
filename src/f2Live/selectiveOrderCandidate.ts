/** Candidate DTO adaptation only; not a transport, permission, or enabled source. */
import {isOperationalDate} from './operationalDay';
import {parseDateCandidates} from './AutomaticVerifiedOrders';
import {parseVerifiedOrder} from './VerifiedSalesCandidates';

const numericId=(id:unknown):id is string=>typeof id==='string'&&/^[1-9][0-9]{0,9}$/.test(id);

/** Cursor is opaque and belongs to the same day and session, enforced by the caller/server. */
export function selectiveCandidatesRequest(day:unknown,cursor:unknown=null):{delivery_date:string;cursor?:string}|null{
 if(!isOperationalDate(day))return null;
 if(cursor===null)return {delivery_date:day};
 return typeof cursor==='string'&&cursor.length>0?{delivery_date:day,cursor}:null;
}

/** P07 candidate response must explicitly echo the requested civil day. */
export function parseSelectiveCandidates(value:unknown,day:unknown,afterHeaderId:string|null=null){
 if(!isOperationalDate(day)||!value||typeof value!=='object'||Array.isArray(value))return null;
 const response=value as Record<string,unknown>;
 if(response.delivery_date!==day||response.pages!==1||response.excluded_dates!==0||!Array.isArray(response.candidates)||response.candidates.length>100)return null;
 if(response.next_cursor!==null&&(typeof response.next_cursor!=='string'||response.next_cursor.length===0))return null;
 if(afterHeaderId!==null&&!numericId(afterHeaderId))return null;
 const parsed=parseDateCandidates(value,'authorized_order_ids');if(!parsed)return null;
 let previous=afterHeaderId;
 for(const candidate of parsed.candidates){if(previous!==null&&candidate.header_id<=previous)return null;previous=candidate.header_id;}
 return {...parsed,nextCursor:response.next_cursor as string|null};
}

/** Construct only the proposed selective request; never send it from this module. */
export function selectiveDetailRequest(headerId:unknown,day:unknown):{header_id:string;delivery_date:string}|null{
 return numericId(headerId)&&isOperationalDate(day)?{header_id:headerId,delivery_date:day}:null;
}

/** Reject complete responses whose identity or verified day differs. */
export function parseSelectiveDetail(value:unknown,headerId:unknown,day:unknown){
 const request=selectiveDetailRequest(headerId,day);if(!request)return null;
 const result=parseVerifiedOrder(value,request.header_id);
 if(!result||result.order.delivery_date!==request.delivery_date||result.order.delivery_date_status!=='available')return null;
 const validComponent=(value:unknown)=>value===null||typeof value==='number'&&Number.isFinite(value);
 return result.order.lines.every(line=>validComponent(line.male_quantity)&&validComponent(line.female_quantity))?result:null;
}
