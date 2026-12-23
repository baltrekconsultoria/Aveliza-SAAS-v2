type DateCandidate={header_id:string;sales_status:'confirmed'|'presale'|'unknown'};
export function parseDateCandidates(value:unknown,source:'sharepoint_date_candidates'|'sharepoint_site_date_candidates'|'authorized_order_ids'='sharepoint_date_candidates'):{candidates:DateCandidate[];coverage:'partial'|'unverified'}|null{
 if(!value||typeof value!=='object')return null;const v=value as Record<string,unknown>;
 if(v.source!==source||v.complete_orders!==false||!['partial','unverified'].includes(String(v.coverage))||!Number.isInteger(v.pages)||Number(v.pages)<0||Number(v.pages)>(source==='sharepoint_site_date_candidates'?20:3)||!Number.isInteger(v.excluded_dates)||Number(v.excluded_dates)<0||!Array.isArray(v.candidates)||v.candidates.length>(source==='sharepoint_site_date_candidates'?2000:300))return null;
 const entries=v.candidates as Record<string,unknown>[];
 if(entries.some(x=>!x||typeof x!=='object'||typeof x.header_id!=='string'||!/^[1-9][0-9]{0,9}$/.test(x.header_id)||!['confirmed','presale','unknown'].includes(String(x.sales_status))||(source==='authorized_order_ids'&&x.sales_status!=='unknown'))||new Set(entries.map(x=>x.header_id)).size!==entries.length)return null;
 return {candidates:entries as DateCandidate[],coverage:v.coverage as 'partial'|'unverified'};
}

