import assert from 'node:assert/strict';import {createServer} from 'vite';
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
try{
 const React=await import('react');const {renderToStaticMarkup}=await import('react-dom/server');
 const {SalesDemandGrid,filterLoadedOrders}=await server.ssrLoadModule('/src/f2Live/SalesDemandGrid.tsx');
 const line={id:'synthetic-line',product_name:'PRODUCTO SINTÉTICO',supplier_name:'PROVEEDOR SINTÉTICO',unit:'JABAS',quantity:null,male_quantity:3,female_quantity:null,presale_quantity:99,bird_type:'AVE SINTÉTICA'};
 const order={id:'synthetic-order',display_label:'PEDIDO SINTÉTICO',customer_name:'CLIENTE SINTÉTICO',sales_status:'Confirmado',verified_at:'2026-01-01T00:00:00Z',lines:[line]};
 const html=renderToStaticMarkup(React.createElement(SalesDemandGrid,{orders:[order],date:'2026-01-01'}));
 assert.match(html,/PROVEEDOR SINTÉTICO/);assert.match(html,/PRODUCTO SINTÉTICO/);assert.match(html,/value="3"/);assert.doesNotMatch(html,/No acreditado|value="99"/);assert.match(html,/Sin asignar/);assert.match(renderToStaticMarkup(React.createElement(SalesDemandGrid,{orders:[order],date:"2026-01-01",distributed:new Map([[order.id+"|"+order.lines[0].id,{crates:2,male:2,female:0,trailers:["T-QA"]}]])})),/2 jabas.*T-QA/);assert.match(html,/Zona no consultada/);
 assert.match(html,/Filtrar pedidos cargados/);
 for(const q of ['cliente sintético','pedido sintético','confirmado'])assert.equal(filterLoadedOrders([order],q).length,1);
 assert.equal(filterLoadedOrders([order],'inexistente').length,0);assert.equal(filterLoadedOrders([order],'').length,1);assert.equal(filterLoadedOrders([{...order,customer_name:null,display_label:null,sales_status:null}],'cliente').length,0);
 const empty=renderToStaticMarkup(React.createElement(SalesDemandGrid,{orders:[],date:'2026-01-01'}));assert.match(empty,/ausencia no acredita/);
 // Balance y distribucion entre proveedores sin cambiar el pedido.
 const {lineCells,parseGrid,emptyGrid,supplierKey}=await server.ssrLoadModule('/src/f2Live/SalesDemandGrid.tsx');
 const {planningCrates}=await server.ssrLoadModule('/src/f2Live/crateEquivalence.ts');
 assert.equal(planningCrates(13,'UND','Gallina Doble'),3);assert.equal(planningCrates(11,'UND','Gallina Roja'),2);assert.equal(planningCrates(11,'UND','Pollo'),null);assert.equal(planningCrates(7,'JABAS','Pollo'),7);
 assert.equal(supplierKey('Santa Elena S.A.C.'),supplierKey('SANTA ELENA'));
 const moved={cells:[{orderId:order.id,lineId:line.id,supplier:'OTRO',part:'male',amount:2}],sequence:[]};
 assert.deepEqual(lineCells(moved,order.id,line).map(c=>c.amount),[2]);assert.deepEqual(lineCells(emptyGrid(),order.id,line).map(c=>[c.supplier,c.part,c.amount]),[['PROVEEDOR SINTÉTICO','male',3]]);assert.equal(line.male_quantity,3);
 const balance=renderToStaticMarkup(React.createElement(SalesDemandGrid,{orders:[order],date:'2026-01-01',supply:[{id:'r',route:'R',supplier:'PROVEEDOR SINTÉTICO',product:'Pollo Macho',crates:10}]}));
 assert.match(balance,/aria-label="Diferencia PROVEEDOR SINTÉTICO M"[^>]*>7</);
 assert.equal(parseGrid({cells:[{orderId:'a',lineId:'b',supplier:'c',part:'male',amount:-1}],sequence:[]}),null);assert.deepEqual(parseGrid(undefined),emptyGrid());
 console.log('F2_SALES_DEMAND_GRID_PASS: real-field projection, unknowns and session distribution');
}finally{await server.close();}
