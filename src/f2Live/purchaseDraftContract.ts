import {isOperationalDate} from './operationalDay';

/** Projection of the individually authorized NET-09 purchase read. */
export type DraftPurchaseItem={
 purchase_id:string;purchase_code:string;dispatch_date:string;supplier_id:string;supplier_name:string;
 purchase_status:string;commercial_version:number|null;synced_commercial_version:number|null;
 purchase_item_id:string;product_id:string;product_code:string;product_name:string;
 planned_crates:number|null;planned_birds_per_crate:number|null;
 authorized_route_line_count:number;assigned_crates_in_authorized_routes:number|null;assignment_scope:'authorized_routes_only';global_assignment_status:'unverified';
 received_crates:null;received_status:'not_accredited';
};
export type DraftPurchasePage={
 items:DraftPurchaseItem[];limit:20;offset:number;has_more:boolean;navigation_limit_reached:boolean;
 date_conflicts:number;purchases_without_items:number;coverage:'partial'|'unverified';
};
const obj=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v);
const uid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const text=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0;
const uint=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const nullableInt=(v:unknown)=>v===null||uint(v);
const nullableNumber=(v:unknown)=>v===null||(typeof v==='number'&&Number.isFinite(v)&&v>=0);
export function parseDraftPurchasePage(value:unknown,date:string,offset:number):DraftPurchasePage|null{
 if(!isOperationalDate(date)||!Number.isInteger(offset)||offset<0||offset>180||offset%20!==0||!obj(value))return null;
 if(value.limit!==20||value.offset!==offset||typeof value.has_more!=='boolean'||typeof value.navigation_limit_reached!=='boolean'||value.navigation_limit_reached!==(value.has_more&&offset===180)||!uint(value.date_conflicts)||!uint(value.purchases_without_items)||!['partial','unverified'].includes(String(value.coverage))||!Array.isArray(value.items)||value.items.length>20||(value.has_more&&value.items.length!==20))return null;
 const valid=(x:unknown)=>obj(x)&&uid(x.purchase_id)&&uid(x.purchase_item_id)&&uid(x.supplier_id)&&uid(x.product_id)&&text(x.purchase_code)&&x.dispatch_date===date&&text(x.supplier_name)&&text(x.purchase_status)&&nullableInt(x.commercial_version)&&nullableInt(x.synced_commercial_version)&&text(x.product_code)&&text(x.product_name)&&nullableInt(x.planned_crates)&&nullableNumber(x.planned_birds_per_crate)&&uint(x.authorized_route_line_count)&&nullableInt(x.assigned_crates_in_authorized_routes)&&x.assignment_scope==='authorized_routes_only'&&x.global_assignment_status==='unverified'&&(x.authorized_route_line_count===0?x.assigned_crates_in_authorized_routes===null:x.assigned_crates_in_authorized_routes!==null)&&x.received_crates===null&&x.received_status==='not_accredited';
 if(!value.items.every(valid)||new Set(value.items.map(x=>x.purchase_item_id)).size!==value.items.length)return null;
 return value as DraftPurchasePage;
}
/** Never treats a lack of visible routes as proof that a purchase line is unassigned. */
export function joinDraftPurchasePages(pages:readonly DraftPurchasePage[]){
 if(!pages.length||pages[0].offset!==0)return null;
 const items:DraftPurchaseItem[]=[],seen=new Set<string>(),versions=new Map<string,string>();let selectedDate:string|null=null;const conflictCount=pages[0].date_conflicts,missingCount=pages[0].purchases_without_items;
 for(let i=0;i<pages.length;i++){
  const page=pages[i];if(page.offset!==i*20||i>0&&!pages[i-1].has_more||page.date_conflicts!==conflictCount||page.purchases_without_items!==missingCount)return null;
  for(const item of page.items){if(seen.has(item.purchase_item_id)||selectedDate!==null&&selectedDate!==item.dispatch_date)return null;selectedDate=item.dispatch_date;const version=JSON.stringify([item.purchase_code,item.supplier_id,item.commercial_version,item.synced_commercial_version]);if(versions.has(item.purchase_id)&&versions.get(item.purchase_id)!==version)return null;versions.set(item.purchase_id,version);seen.add(item.purchase_item_id);items.push(item);}
 }
 return {items,coverage:pages.some(p=>p.coverage==='partial')?'partial' as const:'unverified' as const,has_more:pages[pages.length-1].has_more,date_conflicts:conflictCount,purchases_without_items:missingCount,route_allocation:'authorized_routes_only' as const,receipt:'not_accredited' as const};
}
