// FUN-06: armado de la pesada del pedido adicional, lectura de respuestas y recuperación (lógica de pantalla).
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const server=await createServer({configFile:false,logLevel:'silent',optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
try{
 const m=await server.ssrLoadModule('/src/f2Live/additionalOrder.ts'),h=await server.ssrLoadModule('/src/f2Live/historicOrders.ts');
 assert.deepEqual(m.openTrucks(['A','B','A','C'],new Set(['B']),new Set(['C'])),['A']);
 const reading={scaleId:'BAL-01',weightKg:100,online:true,stable:true,source:'simulator'};
 const input={trailer:'T2',orderId:'',customerId:'501',product:'VIVO',bird:'M7',crate:'JC',crates:'4',tarePerCrate:7,reading,at:'2026-12-03T00:00:00.000Z'};
 const first=m.weighingInput(input);
 assert.deepEqual([first.customerId,first.orderId,first.crates,first.gross],['501',undefined,4,100]);
 assert.equal(m.weighingInput({...input,orderId:'ADC-1'}).customerId,undefined,'a saved order is continued by its identifier');
 for(const [change,text] of [[{trailer:''},'camión'],[{customerId:''},'cliente'],[{product:''},'producto'],[{crate:'SE'},'envase'],[{tarePerCrate:undefined},'envase'],[{crates:''},'jabas'],[{crates:'1.5'},'jabas'],
  [{reading:undefined},'balanza'],[{reading:{...reading,stable:false}},'balanza'],[{reading:{...reading,source:'hardware'}},'balanza'],[{crates:'15'},'tara']])
  assert.match(m.weighingInput({...input,...change}),new RegExp(text,'i'),JSON.stringify(change));
 const list={day:'2026-12-01',orders:[{id:'ADC-1',trailer:'T2',customerId:'501',customerName:'CLIENTE QA',lines:[{lineId:'ADC-1:1',product:'VIVO',bird:null}]}],availableProducts:['VIVO','VIVO']};
 assert.deepEqual(m.parseAdditionalOrders(list,'2026-12-01').availableProducts,['VIVO']);
 assert.equal(m.parseAdditionalOrders(list,'2026-12-02'),null);
 assert.equal(m.parseAdditionalOrders({...list,orders:[{...list.orders[0],id:'101'}]},'2026-12-01'),null,'a commercial identifier is never an additional order');
 const search={source:'sharepoint_customer_master',day:'2026-12-01',siteId:'s',customers:[{id:'501',name:'CLIENTE QA'}],hasMore:false};
 assert.equal(m.parseCustomers(search,'2026-12-01').customers.length,1);
 for(const bad of [{...search,source:'x'},{...search,customers:[{id:'ADC',name:'x'}]},{...search,hasMore:undefined}])assert.equal(m.parseCustomers(bad,'2026-12-01'),null);
 const rows=[{id:'1',product:'VIVO',crates:2,gross:96,net:82,annulled:false},{id:'2',product:'VIVO',crates:1,gross:50,net:43,annulled:false},{id:'3',product:'VIVO',crates:9,gross:200,net:150,annulled:true}];
 assert.deepEqual(m.summarize(rows).map(s=>[s.product,s.weighings,s.crates,s.net]),[['VIVO',2,3,125]]);
 const order=h.additionalStandIn('ADC-1','2026-12-01','CLIENTE QA',[{id:'ADC-1:1',product:'VIVO'}]);
 assert.equal(order.historic,true);assert.equal(order.lines[0].quantity,null,'no commercial quantity is invented');
 assert.equal(h.isAdditionalOrder('ADC-1'),true);assert.equal(h.isAdditionalOrder('101'),false);
 const plan=(id,orderId,extra)=>({id,orderId,trailer:'T2',product:'VIVO',crates:2,male:2,female:0,...extra});
 const merged=m.mergeAdditional([plan('p1','101'),plan('p2','ADC-1'),plan('p3','ADC-1',{crates:1,male:1}),plan('p4','ADC-1',{product:'GALLINA'}),plan('p5','101')],
  [{id:'c1',assignmentId:'p2'},{id:'c2',assignmentId:'p3'},{id:'c3',assignmentId:'p1'}],h.isAdditionalOrder);
 assert.deepEqual(merged.plans.map(x=>[x.id,x.crates]),[['p1',2],['p2',3],['p4',2],['p5',2]],'one column per additional order and product; commercial lines untouched');
 assert.deepEqual(merged.captures.map(c=>[c.id,c.assignmentId]),[['c1','p2'],['c2','p2'],['c3','p1']]);
 console.log('FUN06_ADDITIONAL_ORDER_PASS');
}finally{await server.close();}
