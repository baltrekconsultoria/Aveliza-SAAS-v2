import assert from 'node:assert/strict';
import {createServer} from 'vite';
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
try{
 const {historicOrder,withLine,resolveHistoric,parseCommercialChanges,describeChange}=await server.ssrLoadModule('/src/f2Live/historicOrders.ts');
 const day='2026-12-01',stand=historicOrder('123','456',day,'Cliente QA');
 assert.equal(stand.historic,true);assert.equal(stand.lines[0].quantity,null,'a stand-in never carries commercial values');assert.equal(stand.delivery_date,day);
 const real={id:'123',display_label:'123',customer_name:'Cliente QA',sales_status:'Anulado',delivery_date:day,delivery_date_status:'available',lines:[{id:'999',product_name:'VIVO',unit:'JABAS',quantity:1,presale_quantity:null,supplier_name:null,bird_type:null}]};
 assert.equal(withLine(real,'999'),real);assert.deepEqual(withLine(real,'456').lines.map(l=>l.id),['999','456']);
 const plans=[{id:'a',order:stand,lineId:'456'}];
 assert.equal(resolveHistoric(plans,[],day),plans,'without the order nothing changes');
 assert.equal(resolveHistoric(plans,[{...real,delivery_date:'2026-12-02'}],day),plans,'an order moved to another day keeps the stored reference');
 const resolved=resolveHistoric(plans,[real],day);assert.equal(resolved[0].order.historic,undefined);assert.equal(resolved[0].order.sales_status,'Anulado');assert.ok(resolved[0].order.lines.some(l=>l.id==='456'));
 const line={id:'456',quantity:3,male:null,female:0,unit:'JABAS',product:'VIVO'};
 const change={assignmentId:'a',orderId:'123',lineId:'456',state:'changed',original:{status:'Preventa',customer:'C',lines:[line]},current:{status:'Anulado',customer:'C',lines:[{...line,quantity:4,female:null}]}};
 assert.deepEqual(describeChange(change),['Estado: Preventa → Anulado','Línea 456: cantidad 3 → 4','Línea 456: hembra 0 → sin informar']);
 assert.equal(parseCommercialChanges({changes:[change]}).length,1);assert.equal(parseCommercialChanges({changes:[{...change,state:'otro'}]}),null);assert.equal(parseCommercialChanges(null),null);
 console.log('F2_HISTORIC_ORDERS_PASS');
}finally{await server.close();}
