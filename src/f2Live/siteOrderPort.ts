/** Site-scoped P07 adapter for the existing verified-order transport. The server decides authorization. */
import type {SelectiveOrderPort} from './selectiveOrderTransport';
import {parseDateCandidates} from './dateCandidates';
export type SiteDayDiagnostic={siteId:string;unknownSiteCount:number;partial:boolean};
export function createSiteOrderPort(base:SelectiveOrderPort,onDiagnostic?:(value:SiteDayDiagnostic)=>void):SelectiveOrderPort{
 let cached:{day:string;ids:string[];coverage:'partial'|'unverified'}|null=null;
 return {...base,invoke:async(body,signal)=>{
  if(body.header_id)return base.invoke({...body,scope:'site'},signal);
  const day=body.delivery_date;if(!day)return {status:400,data:null};
  if(!cached||cached.day!==day){
   const response=await base.invoke({delivery_date:day,list:'site-day'},signal);if(response.status!==200)return response;
   const v=response.data as Record<string,unknown>|null,parsed=parseDateCandidates(v,'sharepoint_site_date_candidates');
   if(!v||v.delivery_date!==day||typeof v.site_id!=='string'||!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v.site_id)||!Number.isSafeInteger(v.unknown_site_count)||Number(v.unknown_site_count)<0||!parsed)return {status:502,data:null};
   cached={day,ids:parsed.candidates.map(x=>x.header_id).sort(),coverage:parsed.coverage};
   onDiagnostic?.({siteId:v.site_id,unknownSiteCount:Number(v.unknown_site_count),partial:parsed.coverage==='partial'});
  }
  const cursor=body.cursor;let start=0;if(cursor){const found=cached.ids.indexOf(cursor);if(found<0)return {status:400,data:null};start=found+1;}
  const ids=cached.ids.slice(start,start+100),next=start+ids.length<cached.ids.length?ids.at(-1)??null:null;
  return {status:200,data:{source:'authorized_order_ids',delivery_date:day,complete_orders:false,pages:1,excluded_dates:0,coverage:cached.coverage,next_cursor:next,candidates:ids.map(header_id=>({header_id,sales_status:'unknown'}))}};
 }};
}
