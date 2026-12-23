import assert from 'node:assert/strict';
import {createServer} from 'vite';
process.env.VITE_SUPABASE_URL='https://synthetic.example.invalid';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic_test';
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
try {
const {createSiteOrderPort}=await server.ssrLoadModule('/src/f2Live/siteOrderPort.ts');
const {readSelectiveOrders}=await server.ssrLoadModule('/src/f2Live/selectiveOrderTransport.ts');
const day='2050-01-05',site='5a000000-0000-4000-8000-000000000001',calls=[],ids=Array.from({length:205},(_,i)=>String(i+1));let diagnostic;
const base={enabled:true,actor:'actor',session:async()=>({actor:'actor',token:'synthetic'}),invoke:async(body)=>{calls.push(body);if(body.list==='site-day')return {status:200,data:{source:'sharepoint_site_date_candidates',delivery_date:day,site_id:site,unknown_site_count:2,complete_orders:false,pages:3,excluded_dates:0,coverage:'partial',candidates:ids.map(header_id=>({header_id,sales_status:'presale'}))}};return {status:200,data:{source:'sharepoint_live',logistics_proof:'unavailable',consulted_at:'2050-01-05T12:00:00Z',complete:true,order:{id:body.header_id,delivery_date:day,delivery_date_status:'available',display_label:'QA',customer_name:'QA',zone:'ATE',sales_status:'Preventa',lines:[{id:'1',product_name:'VIVO',unit:'JABAS',quantity:0,male_quantity:3,female_quantity:null,presale_quantity:999,supplier_name:'QA',bird_type:'POLLO'}]}}};}};
const port=createSiteOrderPort(base,x=>diagnostic=x),signal=new AbortController().signal;
const page1=await port.invoke({delivery_date:day},signal);assert.equal(page1.data.candidates.length,100);assert.equal(page1.data.coverage,'partial');
const page2=await port.invoke({delivery_date:day,cursor:page1.data.next_cursor},signal);assert.equal(page2.data.candidates.length,100);
const page3=await port.invoke({delivery_date:day,cursor:page2.data.next_cursor},signal);assert.equal(page3.data.candidates.length,5);assert.equal(page3.data.next_cursor,null);assert.equal(calls.filter(x=>x.list==='site-day').length,1);assert.deepEqual(diagnostic,{siteId:site,unknownSiteCount:2,partial:true});
assert.equal((await port.invoke({delivery_date:day,cursor:'999'},signal)).status,400);
const result=await readSelectiveOrders(createSiteOrderPort(base),day,signal,20,undefined,null,[],undefined,2,2);
assert.equal(result.ok,true);assert.equal(result.orders.length,2);assert.equal(result.coverage,'partial');assert.ok(calls.filter(x=>x.header_id).every(x=>x.scope==='site'));assert.equal(result.orders[0].lines[0].quantity,0);assert.equal(result.orders[0].lines[0].female_quantity,null);assert.equal(result.orders[0].lines[0].presale_quantity,999);assert.equal(result.orders[0].logistics_proof,'unavailable');
const denied=createSiteOrderPort({...base,invoke:async()=>({status:403,data:null})});assert.equal((await denied.invoke({delivery_date:day},signal)).status,403);
console.log('FUN03_SITE_ORDER_PORT_PASS');
} finally { await server.close(); }
