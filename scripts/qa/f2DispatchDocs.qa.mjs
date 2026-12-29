import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost/'});
for(const key of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent'])Object.defineProperty(globalThis,key,{value:dom.window[key],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'),{createRoot}=await import('react-dom/client');
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
const {TicketSheet,DispatchLists}=await server.ssrLoadModule('/src/f2Live/DispatchLists.tsx');
const {TruckDispatchSheet,TruckSheetPanel}=await server.ssrLoadModule('/src/f2Live/TruckDispatchSheet.tsx');
const {deliveryGroups,pendingData,INTERNAL_NOTICE}=await server.ssrLoadModule('/src/f2Live/dispatchDocs.ts');
const {act}=React,root=createRoot(document.getElementById('root'));
const cap=(id,customer,assignmentId,over={})=>({id,assignmentId,orderId:'o-'+assignmentId,lineId:'l1',assignmentLabel:'Pedido '+assignmentId+' · REDONDOS · POLLO',customer,trailer:'Ficticio 1',crate:'C',crates:10,tarePerCrate:1.5,gross:60,net:45,scaleId:'BAL-01',capturedAt:'2026-12-01T13:00:00.000Z',source:'simulator',...over});
const captures=[cap('c1','CLIENTE B','p2',{capturedAt:'2026-12-01T13:00:00.000Z',gross:60,net:45}),cap('c2','CLIENTE A','p1',{capturedAt:'2026-12-01T13:05:00.000Z',crates:4,gross:30,net:24,bird:'M7',units:28,originLabel:'RT-1'}),cap('c3','CLIENTE B','p2',{capturedAt:'2026-12-01T13:10:00.000Z',crates:2,gross:12,net:9}),cap('c9','CLIENTE C','p9',{trailer:'Ficticio 2'})];
const slots={p1:{position:1,order:'PED-001'},p2:{position:2,order:'PED-002'}};
const slot=c=>slots[c.assignmentId]??null;
const text=()=>document.body.textContent;
const render=async el=>act(async()=>root.render(el));

// Pure model: delivery order wins over weighing order; unknown slots go last; pending lists only what is missing.
const groups=deliveryGroups(captures.slice(0,3),slot);
assert.deepEqual(groups.map(g=>[g.customer,g.position,g.orders.join(',')]),[['CLIENTE A',1,'PED-001'],['CLIENTE B',2,'PED-002']]);
assert.equal(groups[1].items.length,2);
assert.deepEqual(deliveryGroups([captures[0],captures[3]],slot).map(g=>g.customer),['CLIENTE B','CLIENTE C']);
assert.deepEqual(pendingData(captures.slice(0,3),()=>({})),['placa','chofer','aves','categoría de precio','origen']);
assert.deepEqual(pendingData([{...captures[1],unitsSource:'registered'}],()=>({category:2}),{plate:'P',driver:'D'}),[]);
assert.deepEqual(pendingData([captures[1]],()=>({category:2}),{plate:'P',driver:'D'}),['procedencia de aves'],'aves sin fuente acreditada');
assert.deepEqual(pendingData([{...captures[1],unitsSource:'registered'}],()=>({category:2,plate:'T1',driver:'T1'})),['placa','chofer'],'la placa y el chofer de la ruta T1 no cuentan');
assert.deepEqual(pendingData(captures.slice(0,1),()=>({}),{plate:'ABC-123',driver:'Chofer Z'}).slice(0,2),['aves','categoría de precio']);

// G1 · client document: internal notice, order column, pending data; nothing invented.
const list={code:'TKT-20261201-01',customer:'CLIENTE B',captureIds:['c1','c3'],closedAt:'2026-12-01T14:00:00.000Z'};
await render(React.createElement(TicketSheet,{day:'2026-12-01',list,captures,annulled:new Set(),returns:[],orderOf:c=>slots[c.assignmentId]?.order??null}));
assert.match(text(),new RegExp(INTERNAL_NOTICE));assert.match(text(),/sin validez fiscal/);
assert.match(text(),/PED-002/);assert.match(text(),/Datos pendientes de registrar: placa, chofer, aves, categoría de precio, origen\./);
assert.match(text(),/Camión: Ficticio 1 · Chofer: __________/);assert.match(text(),/ENVASES 12/);assert.match(text(),/Resumen Envases · Total 12/);
// AVZ-GUI-03A: formato real: cuadrícula, columnas, filas de control y resúmenes; sin tara, neto ni datos sin confirmar.
const ticket=document.querySelector('[data-f2-ticket]');
assert.ok(ticket.querySelectorAll('table').length>=4,'tablas con borde');assert.ok(ticket.querySelector('.f2-ticket-table'));
assert.deepEqual([...ticket.querySelectorAll('section thead tr:nth-child(2) th')].map(e=>e.textContent),['Ave','Tipo','Cant.','P. Salida','Cont. Peso']);
for(const label of ['FECHA','HORA DE LLEGADA','HORA DE PESADO','HORA DE SALIDA','CONTROL DE BALANZA','MORTALIDAD REVISADO','FIRMA','AVE','CANT. E.','UND','TIPO J.','CANT.'])assert.ok(text().includes(label),label);
assert.doesNotMatch(text(),/[Tt]ara|[Nn]eto/);assert.doesNotMatch(text(),/VENTA|F2Q-/);
// AVZ-GUI-03B: M1 es el módulo de aves vivas; el número de seis dígitos es el correlativo (provisional); la placa va en el encabezado.
assert.equal(ticket.querySelector('[data-f2-module]').textContent,'M1');assert.equal(ticket.querySelector('[data-f2-correlative]').textContent,'000001');assert.equal(ticket.querySelector('[data-f2-ticket-id]').getAttribute('data-f2-ticket-id'),'provisional');assert.match(ticket.querySelector('[data-f2-ticket-id] th').textContent,/SEDE PEND\./);assert.match(text(),/sin identificador definitivo/);
assert.equal(document.querySelector('[data-f2-plate]').textContent,'Placa pendiente');
// Sin categoría verificada no se inventa VIVO: el bloque queda pendiente.
assert.match(text(),/Categoría pendiente/);assert.doesNotMatch(text(),/VIVO \d/);assert.equal(ticket.querySelector('[data-f2-price-block]').getAttribute('data-f2-price-block'),'pending');
assert.match(ticket.querySelector('.f2-ticket-block-envases').textContent,/ENVASES\s*12/);
assert.deepEqual([...ticket.querySelectorAll('.f2-ticket-summary table')].map(t=>[...t.querySelectorAll('tbody tr')].map(r=>[...r.children].map(c=>c.textContent).join('|'))),[['REDONDOS · POLLO|12|?'],['C|12']]);

assert.doesNotMatch(text(),/RUC|SUNAT|factura|S\/|precio total/i);
await render(React.createElement(TicketSheet,{day:'2026-12-01',list,captures,annulled:new Set(['c3']),returns:[],vehicle:()=>({plate:'ABC-123',driver:'Chofer Z'}),detail:()=>({category:2,plate:'RUTA-T1',driver:'CHOFER-T1'})}));assert.doesNotMatch(text(),/RUTA-T1|CHOFER-T1/,'placa y chofer de la ruta T1 nunca se muestran');
assert.equal(document.querySelector('[data-f2-plate]').textContent,'ABC-123');assert.match(text(),/Camión: .* · Chofer: Chofer Z/);assert.doesNotMatch(text(),/Pedido<|PED-002/);assert.match(text(),/Pesadas anuladas o repesadas: 12\.00 kg/);
assert.match(text(),/Datos pendientes de registrar: aves, origen\./);

// Categorías de precio verificadas (vienen del origen): un bloque por categoría y origen; 0 no se nombra sin confirmar.
const catOf=c=>({category:{c1:1,c2:2,c3:null,c9:0}[c.id]??null});
await render(React.createElement(TicketSheet,{day:'2026-12-01',list:{...list,captureIds:['c1','c2','c3']},captures:[...captures.slice(0,3)],annulled:new Set(),returns:[],detail:catOf,vehicle:()=>({plate:'F2Q-833',driver:'Chofer Z'})}));
{const blocks=[...document.querySelectorAll('[data-f2-price-block]')].map(b=>[b.getAttribute('data-f2-price-block'),b.querySelector('.f2-ticket-block-name').textContent.split('REDONDOS')[0].trim()]);
 assert.deepEqual(blocks,[['code','Categoría 1'],['code','Categoría 2 · Ref. origen: RT-1'],['pending','Categoría pendiente']]);assert.doesNotMatch(text(),/VIVO \d/,'el código no se interpreta como VIVO n');assert.match(text(),/código original, sin homologar a VIVO/);assert.match(text(),/no lote acreditado/);
 assert.equal(document.querySelector('[data-f2-plate]').textContent,'F2Q-833');assert.match(text(),/Datos pendientes de registrar: aves, categoría de precio, origen\./);}
const {categoryCode,unitsState,unitsSummary,provisionalCorrelative,DISPATCH_MODULE}=await server.ssrLoadModule('/src/f2Live/dispatchDocs.ts');
assert.deepEqual([1,2,3,0,null,undefined,-1,1.5].map(v=>categoryCode(v).label),['Categoría 1','Categoría 2','Categoría 3','Categoría 0','Categoría pendiente','Categoría pendiente','Categoría pendiente','Categoría pendiente']);
// Aves: registradas, calculadas y desconocidas se distinguen; lo desconocido no se suma como registrado.
{const u=(id,units,unitsSource)=>({...captures[0],id,units,unitsSource});
 assert.deepEqual([u('a',10,'registered'),u('b',5,'calculated'),u('c',3),u('d',undefined)].map(unitsState),['registrada','calculada','desconocida','desconocida']);
 assert.equal(unitsSummary([u('a',10,'registered'),u('b',5,'calculated'),u('c',3),u('d',undefined)]),'10 + 5 calc. + 3 sin proc. + ?');
 assert.equal(unitsSummary([u('a',10,'registered')]),'10');assert.equal(unitsSummary([]),'');}
// Identificador compuesto entregado por el servidor: se muestra tal cual y el frontend no genera correlativos.
await render(React.createElement(TicketSheet,{day:'2026-12-01',list:{...list,captureIds:['c1','c3']},captures,annulled:new Set(),returns:[],identifier:{site:'LIM',module:'M1',correlative:'000123'}}));
{const row=document.querySelector('[data-f2-ticket-id]');assert.equal(row.getAttribute('data-f2-ticket-id'),'servidor');assert.deepEqual([...row.children].map(c=>c.textContent),['LIM','M1','000123']);assert.doesNotMatch(text(),/provisionales/);assert.match(text(),/identificador del servidor/);}
assert.equal(provisionalCorrelative('TKT-20261201-07'),'000007');assert.equal(DISPATCH_MODULE,'M1');

// Varios tickets de un cliente con selección explícita; una pesada nunca queda en dos tickets.
{
 // PES-F2 B1: un ticket es de un pedido, camión, producto y origen; las tres pesadas son de la misma asignación.
 const many=[cap('s1','CLIENTE S','s',{crates:3}),cap('s2','CLIENTE S','s',{crates:4}),cap('s3','CLIENTE S','s',{crates:5})];
 let issued=[];
 function Wrap(){const [ls,setLs]=React.useState([]);return React.createElement(DispatchLists,{day:'2026-12-01',captures:many,annulled:new Set(),lists:ls,returns:[],onClose:n=>{issued.push(n);setLs(cur=>[...cur,n]);}});}
 await render(React.createElement(Wrap));
 await act(async()=>document.querySelector('details').setAttribute('open',''));
 const boxes=()=>[...document.querySelectorAll('[data-f2-open-list="CLIENTE S"] input[type=checkbox]')];
 assert.equal(boxes().length,3);assert.ok(boxes().every(b=>b.checked));
 assert.ok([...document.querySelectorAll('button')].some(b=>b.textContent==='Cerrar lista de CLIENTE S'));
 await act(async()=>boxes()[2].click());
 const emit=()=>[...document.querySelectorAll('button')].find(b=>/^Emitir ticket de CLIENTE S con/.test(b.textContent));
 assert.match(emit().textContent,/con 2 pesada\(s\)/);
 await act(async()=>emit().click());
 assert.deepEqual(issued[0].captureIds,['s1','s2']);assert.equal(issued[0].code,'TKT-20261201-01');
 assert.match(text(),/el cliente conserva 1 pesada\(s\) abiertas/);
 assert.equal(boxes().length,1);assert.ok(boxes()[0].checked);
 await act(async()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Cerrar lista de CLIENTE S').click());
 assert.deepEqual(issued[1].captureIds,['s3']);assert.equal(issued[1].code,'TKT-20261201-02');
 assert.equal(issued.flatMap(l=>l.captureIds).length,new Set(issued.flatMap(l=>l.captureIds)).size,'ninguna pesada en dos tickets');
 // El lector rechaza un documento guardado con una pesada repetida.
 const {parseDispatchLists}=await server.ssrLoadModule('/src/f2Live/DispatchLists.tsx');
 const ids=new Set(['s1','s2','s3']);
 assert.equal(parseDispatchLists([{...issued[0]},{...issued[1],captureIds:['s2','s3']}],ids),null);
 assert.equal(parseDispatchLists(issued,ids).length,2);
 // Con todas las pesadas desmarcadas no se emite nada.
 const one=[cap('z1','CLIENTE Z','z1',{})];issued=[];
 function Wrap2(){return React.createElement(DispatchLists,{day:'2026-12-01',captures:one,annulled:new Set(),lists:[],returns:[],onClose:n=>issued.push(n)});}
 await render(React.createElement(Wrap2));await act(async()=>document.querySelector('details').setAttribute('open',''));
 await act(async()=>document.querySelector('[data-f2-open-list="CLIENTE Z"] input').click());
 const none=[...document.querySelectorAll('button')].find(b=>/^Emitir ticket de CLIENTE Z/.test(b.textContent));assert.ok(none.disabled);assert.equal(issued.length,0);
}

// Zona del cliente: solo si el origen la informa; sin zona no se imprime una línea vacía.
await render(React.createElement(TicketSheet,{day:'2026-12-01',list,captures,annulled:new Set(),returns:[],zoneOf:()=> 'VENCEDORES'}));
assert.equal(document.querySelector('.f2-ticket-zone').textContent,'VENCEDORES');
await render(React.createElement(TicketSheet,{day:'2026-12-01',list,captures,annulled:new Set(),returns:[],zoneOf:()=>null}));
assert.equal(document.querySelector('.f2-ticket-zone'),null);
// Pesada con ave y unidades: el resumen por ave muestra envases y unidades, sin neto.
await render(React.createElement(TicketSheet,{day:'2026-12-01',list:{...list,customer:'CLIENTE A',captureIds:['c2']},captures,annulled:new Set(),returns:[]}));
assert.deepEqual([...document.querySelectorAll('.f2-ticket-summary table')].map(t=>[...t.querySelectorAll('tbody tr')].map(r=>[...r.children].map(c=>c.textContent).join('|'))),[['M7|4|28 sin proc.'],['C|4']]);
assert.match(text(),/M7/);

// G2 · truck sheet: delivery order, subtotals, totals, returns, vehicle fields, open vs closed load.
const context={slot,vehicle:()=>({}),detail:undefined};
const truckCaptures=captures.filter(c=>c.trailer==='Ficticio 1');
await render(React.createElement(TruckDispatchSheet,{day:'2026-12-01',trailer:'Ficticio 1',captures,annulled:new Set(),returns:[{id:'r1',captureId:'c2',customer:'CLIENTE A',supplier:'S',product:'P',crates:1,crateType:'C',birds:7,tarePerCrate:1.5,gross:9,net:7.5,reason:'Rechazo',at:'2026-12-01T15:00:00.000Z'}],context}));
const body=text();
assert.match(body,/HOJA DE DESPACHO POR CAMIÓN/);assert.match(body,new RegExp(INTERNAL_NOTICE));assert.match(body,/Carga abierta · vista previa sin cerrar/);
assert.ok(body.indexOf('1ª entrega · CLIENTE A')>=0&&body.indexOf('1ª entrega · CLIENTE A')<body.indexOf('2ª entrega · CLIENTE B'));
assert.match(body,/Pedido PED-001/);assert.match(body,/Total camión: 2 cliente\(s\) · 16 jabas · bruto 102\.00 · tara 24\.00 · neto 78\.00 kg · aves 28 sin proc\. \+ \?/);
assert.doesNotMatch(body,/CLIENTE C/);assert.match(body,/Devolución de CLIENTE A: 1 jabas · neto 7\.50 kg · Rechazo/);
assert.match(body,/Placa: __________ · Chofer: __________/);assert.match(body,/Datos pendientes de registrar: placa, chofer, aves, categoría de precio, origen\./);
assert.match(body,/Pesador \(autorización de salida pendiente\)/);
// Vehicle and driver from a master fill the same fields without touching the document.
await render(React.createElement(TruckDispatchSheet,{day:'2026-12-01',trailer:'Ficticio 1',captures,annulled:new Set(['c3']),load:{code:'CARGA-20261201-01',trailer:'Ficticio 1',captureIds:['c1','c2','c3'],at:'2026-12-01T14:30:00.000Z'},returns:[],context:{...context,vehicle:()=>({plate:'ABC-123',driver:'Chofer Z',vehicleId:'v1'})}}));
assert.match(text(),/Placa: ABC-123 · Chofer: Chofer Z/);assert.match(text(),/Carga CARGA-20261201-01 cerrada/);assert.match(text(),/pendiente de confirmación por el Supervisor Logístico/);
assert.match(text(),/Total camión: 2 cliente\(s\) · 14 jabas/);assert.match(text(),/Pesadas anuladas o repesadas: 12\.00 kg/);assert.doesNotMatch(text(),/Datos pendientes de registrar: placa|chofer,/);
// Panel: collapsed by default; opening adds the print copy at the body level.
await render(React.createElement(TruckSheetPanel,{day:'2026-12-01',trailer:'Ficticio 1',captures,annulled:new Set(),returns:[],context}));
assert.equal(document.querySelector('[data-f2-truck-sheet]'),null);
await act(async()=>[...document.querySelectorAll('button')].find(b=>/Ver hoja de despacho de Ficticio 1/.test(b.textContent)).click());
assert.equal(document.querySelectorAll('[data-f2-truck-sheet]').length,2);assert.ok(document.querySelector('body > [data-f2-print][data-f2-print-wide]'));
assert.ok([...document.querySelectorAll('button')].some(b=>/Imprimir hoja de Ficticio 1/.test(b.textContent)));

// Printing: with a ticket and a truck sheet open together, each Imprimir marks only its own copy.
let printed=[];dom.window.print=()=>{printed.push([...document.querySelectorAll('[data-f2-printing]')].map(e=>e.getAttribute('data-f2-print')));};
await render(React.createElement('div',null,
 React.createElement(DispatchLists,{day:'2026-12-01',captures:truckCaptures,annulled:new Set(),lists:[list],onClose:()=>{},returns:[]}),
 React.createElement(TruckSheetPanel,{day:'2026-12-01',trailer:'Ficticio 1',captures,annulled:new Set(),returns:[],context})));
document.querySelectorAll('details').forEach(d=>{d.open=true;});
const press=async re=>act(async()=>[...document.querySelectorAll('button')].find(b=>re.test(b.textContent)).click());
await press(/^Ver ticket TKT-20261201-01/);await press(/Ver hoja de despacho de Ficticio 1/);
assert.deepEqual([...document.querySelectorAll('body > [data-f2-print]')].map(e=>e.getAttribute('data-f2-print')).sort(),['TKT-20261201-01','camion:Ficticio 1']);
await press(/^Imprimir ticket/);assert.deepEqual(printed.at(-1),['TKT-20261201-01']);
await press(/^Imprimir hoja de Ficticio 1/);assert.deepEqual(printed.at(-1),['camion:Ficticio 1']);
assert.equal(document.querySelectorAll('[data-f2-printing]').length,1);
dom.window.dispatchEvent(new dom.window.Event('afterprint'));assert.equal(document.querySelectorAll('[data-f2-printing]').length,0);
await act(async()=>root.unmount());await server.close();dom.window.close();console.log('F2_DISPATCH_DOCS_PASS: client document and truck sheet derive from existing records, keep delivery order and mark missing data');
