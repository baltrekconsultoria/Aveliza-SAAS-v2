import assert from 'node:assert/strict';import {createServer} from 'vite';
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
try{
 const React=await import('react');const {renderToStaticMarkup}=await import('react-dom/server');
 const {SalesDemandGrid,filterLoadedOrders}=await server.ssrLoadModule('/src/f2Live/SalesDemandGrid.tsx');
 const line={id:'synthetic-line',product_name:'PRODUCTO SINTÉTICO',supplier_name:'PROVEEDOR SINTÉTICO',unit:'JABAS',quantity:null,male_quantity:3,female_quantity:null,presale_quantity:99,bird_type:'AVE SINTÉTICA'};
 const order={id:'synthetic-order',display_label:'PEDIDO SINTÉTICO',customer_name:'CLIENTE SINTÉTICO',sales_status:'Confirmado',verified_at:'2026-01-01T00:00:00Z',lines:[line]};
 const html=renderToStaticMarkup(React.createElement(SalesDemandGrid,{orders:[order],date:'2026-01-01'}));
 assert.match(html,/PROVEEDOR SINTÉTICO/);assert.match(html,/PRODUCTO SINTÉTICO/);assert.match(html,/M: 3 JABAS/);assert.match(html,/H: No acreditado/);assert.doesNotMatch(html,/99/);assert.match(html,/Sin distribuir/);assert.match(renderToStaticMarkup(React.createElement(SalesDemandGrid,{orders:[order],date:"2026-01-01",distributed:new Map([[order.id+"|"+order.lines[0].id,{crates:2,male:2,female:0,trailers:["T-QA"]}]])})),/2 jabas.*T-QA.*Pendiente: 1 jabas/);assert.match(html,/Zona y hora comprometida: no acreditadas/);
 assert.match(html,/Tipo de ave: AVE SINTÉTICA/);assert.match(html,/Filtrar pedidos cargados/);
 for(const q of ['cliente sintético','pedido sintético','confirmado'])assert.equal(filterLoadedOrders([order],q).length,1);
 assert.equal(filterLoadedOrders([order],'inexistente').length,0);assert.equal(filterLoadedOrders([order],'').length,1);assert.equal(filterLoadedOrders([{...order,customer_name:null,display_label:null,sales_status:null}],'cliente').length,0);
 const empty=renderToStaticMarkup(React.createElement(SalesDemandGrid,{orders:[],date:'2026-01-01'}));assert.match(empty,/ausencia no acredita/);
 console.log('F2_SALES_DEMAND_GRID_PASS: real-field projection, unknowns and session distribution');
}finally{await server.close();}
