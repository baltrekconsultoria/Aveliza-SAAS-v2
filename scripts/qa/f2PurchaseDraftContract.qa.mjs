import assert from 'node:assert/strict';import {createServer} from 'vite';
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
try{
 const {parseDraftPurchasePage,joinDraftPurchasePages}=await server.ssrLoadModule('/src/f2Live/purchaseDraftContract.ts');
 const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const item=n=>({purchase_id:id(1),purchase_code:'SINT',dispatch_date:'2026-12-02',supplier_id:id(2),supplier_name:'PROVEEDOR SINTETICO',purchase_status:'scheduled',commercial_version:1,synced_commercial_version:1,purchase_item_id:id(100+n),product_id:id(3),product_code:'P-SINT',product_name:'PRODUCTO SINTETICO',planned_crates:10,planned_birds_per_crate:5,authorized_route_line_count:1,assigned_crates_in_authorized_routes:4,assignment_scope:'authorized_routes_only',global_assignment_status:'unverified',received_crates:null,received_status:'not_accredited'});
 const page=(offset,items,more,coverage)=>({items,limit:20,offset,has_more:more,navigation_limit_reached:false,date_conflicts:0,purchases_without_items:0,coverage});
 const first=parseDraftPurchasePage(page(0,Array.from({length:20},(_,i)=>item(i)),true,'partial'),'2026-12-02',0),second=parseDraftPurchasePage(page(20,[item(20)],false,'unverified'),'2026-12-02',20);assert.ok(first&&second);
 const result=joinDraftPurchasePages([first,second]);assert.equal(result.items.length,21);assert.equal(result.coverage,'partial');assert.equal(result.route_allocation,'authorized_routes_only');assert.equal(result.receipt,'not_accredited');
 assert.equal(parseDraftPurchasePage(page(0,[item(0),item(0)],false,'unverified'),'2026-12-02',0),null);
 assert.equal(parseDraftPurchasePage(page(0,[{...item(0),assignment_scope:'global'}],false,'unverified'),'2026-12-02',0),null);
 assert.equal(parseDraftPurchasePage(page(0,[{...item(0),authorized_route_line_count:0,assigned_crates_in_authorized_routes:4}],false,'unverified'),'2026-12-02',0),null);
 assert.equal(parseDraftPurchasePage(page(0,[{...item(0),received_crates:1}],false,'unverified'),'2026-12-02',0),null);
 assert.equal(parseDraftPurchasePage(page(0,[item(0)],false,'unverified'),'2026-12-03',0),null);
 assert.equal(parseDraftPurchasePage(page(0,[item(0)],false,'unverified'),'2026-12-02',1),null);
 assert.equal(joinDraftPurchasePages([first,{...second,items:[item(0)]}]),null);
 assert.equal(joinDraftPurchasePages([first,{...second,date_conflicts:1}]),null);
 assert.equal(joinDraftPurchasePages([first,{...second,items:[{...item(20),commercial_version:2}]}]),null);
 assert.equal(joinDraftPurchasePages([first,{...second,items:[{...item(20),dispatch_date:'2026-12-03'}]}]),null);
 const React=await import('react'),{renderToStaticMarkup}=await import('react-dom/server');const {PurchaseBalanceDraft}=await server.ssrLoadModule('/src/f2Live/PurchaseBalanceDraft.tsx');const html=renderToStaticMarkup(React.createElement(PurchaseBalanceDraft,{pages:[first,second]}));assert.match(html,/Jabas previstas: 10/);assert.match(html,/Asignacion global o falta de asignacion: No acreditada/);assert.match(html,/Recepcion: No acreditada/);assert.match(html,/no representa toda la jornada/);
 assert.equal((html.match(/Compra SINT/g)||[]).length,1);assert.equal((html.match(/Jabas previstas: 10/g)||[]).length,21);
 const twoPurchases=parseDraftPurchasePage(page(0,[item(0),{...item(1),purchase_id:id(4),purchase_code:'SINT-2'}],false,'unverified'),'2026-12-02',0);assert.ok(twoPurchases);
 const twoHtml=renderToStaticMarkup(React.createElement(PurchaseBalanceDraft,{pages:[twoPurchases]}));assert.equal((twoHtml.match(/Compra SINT/g)||[]).length,2);
 const changedName=parseDraftPurchasePage(page(0,[item(0),{...item(1),supplier_name:'OTRO ROTULO SINTETICO'}],false,'unverified'),'2026-12-02',0);assert.ok(changedName);
 const nameHtml=renderToStaticMarkup(React.createElement(PurchaseBalanceDraft,{pages:[changedName]}));assert.match(nameHtml,/PROVEEDOR SINTETICO/);assert.match(nameHtml,/OTRO ROTULO SINTETICO/);
 console.log('F2_DRAFT_PURCHASE_CONTRACT_PASS: identities, pages, duplicates, date, coverage, receipt and unknown allocation');
}finally{await server.close();}
