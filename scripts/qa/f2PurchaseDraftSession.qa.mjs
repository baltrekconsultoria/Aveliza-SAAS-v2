import assert from 'node:assert/strict';import {createServer} from 'vite';
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
try{
 const {loadDraftPurchaseScope}=await server.ssrLoadModule('/src/f2Live/loadPurchaseDraft.ts');
 const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const row=n=>({purchase_id:uid(1),purchase_code:'SINT',dispatch_date:'2026-12-02',supplier_id:uid(2),supplier_name:'SINT',purchase_status:'scheduled',commercial_version:1,synced_commercial_version:1,purchase_item_id:uid(100+n),product_id:uid(3),product_code:'P',product_name:'SINT',planned_crates:10,planned_birds_per_crate:5,authorized_route_line_count:1,assigned_crates_in_authorized_routes:4,assignment_scope:'authorized_routes_only',global_assignment_status:'unverified',received_crates:null,received_status:'not_accredited'});
 const page=offset=>({items:offset===0?Array.from({length:20},(_,i)=>row(i)):[row(20)],limit:20,offset,has_more:offset===0,navigation_limit_reached:false,date_conflicts:0,purchases_without_items:0,coverage:offset===0?'partial':'unverified'});
 let current={actor:'actor',role:'authenticated',isAnonymous:false,accessToken:'a'},calls=0;
 const port={session:async()=>current,readPage:async(date,offset)=>{calls++;current={...current,accessToken:'renewed'};return {status:200,data:page(offset)}}};
 let result=await loadDraftPurchaseScope('actor','2026-12-02',port,new AbortController().signal);assert.equal(result.status,'ready');assert.equal(result.items.length,21);assert.equal(result.route_allocation,'authorized_routes_only');assert.equal(calls,2);
 result=await loadDraftPurchaseScope('actor','2026-12-02',{...port,readPage:async(date,offset)=>offset?{status:403,data:null}:{status:200,data:page(0)}},new AbortController().signal);assert.deepEqual(result,{status:'denied'});
 result=await loadDraftPurchaseScope('actor','2026-12-02',{...port,readPage:async(date,offset)=>({status:200,data:offset?{...page(20),items:[]} :page(0)})},new AbortController().signal);assert.deepEqual(result,{status:'error'});
 result=await loadDraftPurchaseScope('actor','2026-12-02',{...port,readPage:async()=>{current={...current,actor:'other'};return {status:200,data:page(0)}}},new AbortController().signal);assert.deepEqual(result,{status:'denied'});
 current={actor:'actor',role:'authenticated',isAnonymous:false,accessToken:'a'};const ctrl=new AbortController();result=await loadDraftPurchaseScope('actor','2026-12-02',{...port,readPage:async()=>{ctrl.abort();return {status:200,data:page(0)}}},ctrl.signal);assert.deepEqual(result,{status:'cancelled'});
 current={...current,isAnonymous:true};result=await loadDraftPurchaseScope('actor','2026-12-02',port,new AbortController().signal);assert.deepEqual(result,{status:'denied'});
 console.log('F2_DRAFT_PURCHASE_SESSION_PASS: renewal, revocation, identity change, cancellation and anonymous denial');
}finally{await server.close();}
