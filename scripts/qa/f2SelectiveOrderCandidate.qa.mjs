import assert from 'node:assert/strict';
import {createServer} from 'vite';
process.env.VITE_AUTH_MODE='supabase';process.env.VITE_QA_MODE='false';process.env.VITE_SUPABASE_URL='https://synthetic.example.invalid';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic_test';
globalThis.fetch=async()=>{throw Error('unexpected network')};
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
try{
 const {parseSelectiveCandidates,selectiveCandidatesRequest,selectiveDetailRequest,parseSelectiveDetail}=await server.ssrLoadModule('/src/f2Live/selectiveOrderCandidate.ts');
 const day='2026-11-05',base={source:'authorized_order_ids',delivery_date:day,complete_orders:false,coverage:'unverified',pages:1,excluded_dates:0,next_cursor:null,candidates:[{header_id:'12',sales_status:'unknown'}]};
 assert.equal(parseSelectiveCandidates(base,day).candidates[0].header_id,'12');
 for(const bad of [{...base,source:'sharepoint_date_candidates'},{...base,delivery_date:'2026-11-06'},{...base,delivery_date:null},{...base,pages:2},{...base,excluded_dates:1},{...base,complete_orders:true},{...base,candidates:[{header_id:'12',sales_status:'confirmed'}]},{...base,candidates:[...base.candidates,...base.candidates]}])assert.equal(parseSelectiveCandidates(bad,day),null);
 assert.equal(parseSelectiveCandidates(base,'2026-11-31'),null);assert.deepEqual(selectiveDetailRequest('12',day),{header_id:'12',delivery_date:day});
 assert.equal(parseSelectiveCandidates({...base,candidates:Array.from({length:101},(_,i)=>({header_id:String(i+1),sales_status:'unknown'}))},day),null);
 const page1={...base,next_cursor:'opaque-cursor',candidates:[{header_id:'10',sales_status:'unknown'},{header_id:'12',sales_status:'unknown'}]};assert.equal(parseSelectiveCandidates(page1,day).nextCursor,'opaque-cursor');
 assert.deepEqual(selectiveCandidatesRequest(day),{delivery_date:day});assert.deepEqual(selectiveCandidatesRequest(day,'opaque-cursor'),{delivery_date:day,cursor:'opaque-cursor'});assert.equal(selectiveCandidatesRequest(day,''),null);assert.equal(selectiveCandidatesRequest('2026-11-31'),null);
 assert.equal(parseSelectiveCandidates({...base,candidates:[{header_id:'2',sales_status:'unknown'}]},day,'12').candidates[0].header_id,'2');
 assert.equal(parseSelectiveCandidates({...base,candidates:[{header_id:'11',sales_status:'unknown'}]},day,'12'),null);assert.equal(parseSelectiveCandidates({...base,next_cursor:''},day),null);assert.equal(parseSelectiveCandidates({...base,next_cursor:42},day),null);
 for(const id of ['',0,'0','12x','00012'])assert.equal(selectiveDetailRequest(id,day),null);
 const order={source:'sharepoint_live',complete:true,consulted_at:'2026-12-01T12:00:00Z',order:{id:'12',display_label:null,customer_name:null,sales_status:'Confirmado',delivery_date:day,delivery_date_status:'available',lines:[{id:'l',product_name:null,unit:'JABAS',supplier_name:null,bird_type:null,quantity:null,presale_quantity:null,male_quantity:2,female_quantity:null}]}};
 assert.equal(parseSelectiveDetail(order,'12',day).order.lines[0].quantity,null);
 assert.equal(parseSelectiveDetail(order,'13',day),null);assert.equal(parseSelectiveDetail(order,'12','2026-11-06'),null);
 assert.equal(parseSelectiveDetail({...order,complete:false},'12',day),null);assert.equal(parseSelectiveDetail({...order,order:{...order.order,delivery_date_status:'ambiguous'}},'12',day),null);
 const {male_quantity,...missing}=order.order.lines[0];assert.equal(parseSelectiveDetail({...order,order:{...order.order,lines:[missing]}},'12',day),null);assert.equal(parseSelectiveDetail({...order,order:{...order.order,lines:[{...order.order.lines[0],female_quantity:'0'}]}},'12',day),null);
 assert.equal(parseSelectiveDetail({...order,order:{...order.order,lines:[order.order.lines[0],order.order.lines[0]]}},'12',day),null);
 console.log('F2_SELECTIVE_ORDER_CANDIDATE_PASS: date, identity and completeness; synthetic DTO only');
}finally{await server.close()}
