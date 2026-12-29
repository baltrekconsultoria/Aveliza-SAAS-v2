import assert from 'node:assert/strict';
import net from 'node:net'; import http from 'node:http'; import https from 'node:https'; import dns from 'node:dns'; import dgram from 'node:dgram'; import { syncBuiltinESMExports } from 'node:module'; import { JSDOM } from 'jsdom';
const attempts=[]; const block=n=>()=>{ attempts.push(n); throw Error('blocked '+n); };
globalThis.fetch=block('fetch'); net.Socket.prototype.connect=block('socket'); http.request=http.get=block('http'); https.request=https.get=block('https'); dns.lookup=block('dns'); dgram.Socket.prototype.send=block('udp'); syncBuiltinESMExports();
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'}); const w=dom.window;
for(const k of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent']) Object.defineProperty(globalThis,k,{value:w[k],configurable:true});
for(const k of ['XMLHttpRequest','WebSocket','EventSource']) globalThis[k]=w[k]=class { constructor(){ block(k)(); } };
for(const k of ['localStorage','sessionStorage','indexedDB']) Object.defineProperty(w,k,{get:block(k),configurable:true}); Object.defineProperty(w.navigator,'serviceWorker',{get:block('serviceWorker'),configurable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'); const {act}=React; const {createRoot}=await import('react-dom/client');
const {WarehouseT2SharedDispatchBoard}=await import('./WarehouseT2SharedDispatchBoard.tsx');
const {createBoardLedger}=await import('./warehouseT2BoardLedger.ts');
const {INITIAL_DISPATCH_BOARD_ORDERS}=await import('./warehouseT2DispatchBoardModel.ts');
const {initialDispatchBoardSequence}=await import('./warehouseT2DispatchSequenceModel.ts');
let ledger; let setLedger; function Harness(){const [l,setL]=React.useState(createBoardLedger); const [s,setS]=React.useState(()=>initialDispatchBoardSequence(INITIAL_DISPATCH_BOARD_ORDERS)); ledger=l;setLedger=setL; return React.createElement(WarehouseT2SharedDispatchBoard,{sequence:s,onSequenceChange:setS,onRestoreSequence:()=>setS(initialDispatchBoardSequence(INITIAL_DISPATCH_BOARD_ORDERS)),session:{ledger:l,setLedger:setL}});}
const root=createRoot(document.getElementById('root')); await act(async()=>root.render(React.createElement(Harness)));
const button=(text,scope=document)=>{const el=[...scope.querySelectorAll('button')].find(x=>x.textContent.trim()===text);assert(el,text);return el};
const click=async el=>act(async()=>el.dispatchEvent(new w.MouseEvent('click',{bubbles:true})));
const field=async (label,value)=>{const el=document.querySelector(`[aria-label="${label}"]`);const proto=el.tagName==='SELECT'?w.HTMLSelectElement.prototype:w.HTMLInputElement.prototype;await act(async()=>{Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value);el.dispatchEvent(new w.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));});};
const order = id => document.querySelector(`[data-board-drag-id="mock-order-00${id}"]`);
const truck = id => document.querySelector(`[data-assignment-truck="mock-t2-${id}"]`);
const drop = async (id, truckId) => {
  const source = order(id).querySelector('[aria-label^="Arrastrar MOCK"]');
  source.setPointerCapture = () => {};
  source.hasPointerCapture = () => false;
  document.elementFromPoint = () => truck(truckId);
  for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
    await act(async () => {
      const event = new w.MouseEvent(type, { bubbles: true, button: 0, clientX: type === 'pointerdown' ? 10 : 500 });
      Object.defineProperties(event, { pointerId: { value: 1 }, pointerType: { value: 'mouse' } });
      source.dispatchEvent(event);
    });
  }
};
const edit = (id, truckId) => truck(truckId).querySelector(`[aria-label^="Ajustar MOCK-PED-00${id} en T2-MOCK-${truckId}"]`);
const zoneHeader = name => document.querySelector(`[aria-label="Arrastrar encabezado de Zona ${name} a camión"]`);
const filter = name => document.querySelector(`[aria-label="Filtrar pedidos de Zona ${name}"]`);
const ordersLane = document.querySelector('[aria-labelledby="customers-title"]');
const visibleIds = () => [...ordersLane.querySelectorAll('[data-board-drag-kind="order"]')].map(row => row.dataset.boardDragId);
const assertFilter = (name, ids) => {
  assert.deepEqual(visibleIds(), ids.map(id => `mock-order-00${id}`));
  assert.equal(ordersLane.querySelector('header [aria-live="polite"]').textContent, `${name ? `Zona ${name} · ` : ''}${ids.length} ${ids.length === 1 ? 'pendiente' : 'pendientes'}`);
  for (const zone of ['Norte', 'Centro', 'Sur']) {
    assert.equal(zoneHeader(zone).getAttribute('aria-pressed'), String(name === zone));
    assert.equal(filter(zone).getAttribute('aria-pressed'), String(name === zone));
  }
};

try {
  const trucksBeforeFiltering = document.querySelector('[aria-labelledby="trucks-title"]').textContent;
  const ledgerBeforeFiltering = ledger;
  await click(zoneHeader('Sur'));
  assertFilter('Sur', [5]);
  await click(zoneHeader('Norte'));
  assertFilter('Norte', [1, 2]);
  await click(order(2).querySelector('[aria-label^="Arrastrar MOCK"]'));
  assertFilter('Norte', [1, 2]);
  await click(filter('Centro'));
  assertFilter('Centro', [3, 4]);
  await click(filter('Centro'));
  assertFilter(null, [1, 2, 3, 4, 5]);
  await click(zoneHeader('Sur'));
  await click(button('Ver todos', ordersLane));
  assertFilter(null, [1, 2, 3, 4, 5]);
  assert.equal(document.querySelector('[aria-labelledby="trucks-title"]').textContent, trucksBeforeFiltering);
  assert.equal(ledger, ledgerBeforeFiltering);
  console.log('Zone filter: selection, switching, counts, detail selection, clear and ledger isolation PASS');

  await click(zoneHeader('Norte'));
  await drop(1, '01');
  assert.equal(ledger.allocations[0].quantity, 96);
  assertFilter('Norte', [2]);
  await click(button('Ver todos', ordersLane));
  assertFilter(null, [2, 3, 4, 5]);
  assert.equal(ledger.allocations[0].quantity, 96);
  assert.match(truck('01').textContent, /12\.00 \/ 20\.00 jabas eq/);
  await click(edit(1, '01'));
  const form = truck('01').querySelector('[data-allocation-id]');
  const id = ledger.allocations[0].id;
  await field(`Reducir ${id}`, '32');
  await click(button('Reducir', form));
  assert.equal(ledger.allocations[0].quantity, 32);
  assert.match(order(1).textContent, /Pendiente 64 aves/);
  assert.match(truck('01').textContent, /4\.00 \/ 20\.00 jabas eq/);
  await drop(1, '02');
  assert.match(truck('02').textContent, /MOCK-PED-001 · 64 aves/);
  assert.equal(order(1), null);
  assert(ledger.lines.every(line => !('assignedTruckId' in line)));
  await click(edit(1, '02'));
  await click(button('Retirar', truck('02')));
  assert.match(order(1).textContent, /Pendiente 64 aves/);
  assert.match(truck('02').textContent, /Disponible: 24\.00/);
  console.log('Shared ledger: full drag-and-drop, inline reduction, split and withdrawal PASS');

  const before = structuredClone(ledger);
  await drop(3, '02');
  assert.deepEqual(ledger, before);
  await click(document.querySelector('[aria-label="Bajar zona Zona Norte"]'));
  await click(document.querySelector('[aria-label="Bajar pedido MOCK-PED-001"]'));
  assert.deepEqual(ledger, before);
  for (const [id, shouldFit] of [['01', false], ['02', true], ['03', false]]) {
    await act(async () => setLedger(createBoardLedger()));
    await drop(1, id);
    const snapshot = structuredClone(ledger);
    await drop(2, id);
    assert.equal(ledger.allocations.length, shouldFit ? 3 : 1);
    if (!shouldFit) assert.deepEqual(ledger, snapshot);
  }
  assert.deepEqual(attempts, []);
  console.log('Shared ledger: all truck capacities, density, reordering and isolation PASS');
} finally {
  await act(async () => root.unmount());
  dom.window.close();
}
