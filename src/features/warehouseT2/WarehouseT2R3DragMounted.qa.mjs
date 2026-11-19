import assert from 'node:assert/strict';
import net from 'node:net'; import http from 'node:http'; import https from 'node:https'; import dns from 'node:dns'; import dgram from 'node:dgram'; import {syncBuiltinESMExports} from 'node:module'; import {JSDOM} from 'jsdom';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'}),w=dom.window,attempts=[]; const block=n=>()=>{attempts.push(n);throw Error('blocked')};
globalThis.fetch=block('fetch');net.Socket.prototype.connect=block('socket');http.request=http.get=block('http');https.request=https.get=block('https');dns.lookup=block('dns');dgram.Socket.prototype.send=block('udp');syncBuiltinESMExports();
for(const k of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent'])Object.defineProperty(globalThis,k,{value:w[k],configurable:true});globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'),{act}=React,{createRoot}=await import('react-dom/client');
const {WarehouseT2SharedDispatchBoard}=await import('./WarehouseT2SharedDispatchBoard.tsx');const {createBoardLedger}=await import('./warehouseT2BoardLedger.ts');const {INITIAL_DISPATCH_BOARD_ORDERS}=await import('./warehouseT2DispatchBoardModel.ts');const {initialDispatchBoardSequence,dispatchZoneAccent}=await import('./warehouseT2DispatchSequenceModel.ts');
let ledger,setLedger,seq;function Harness(){const [l,sl]=React.useState(createBoardLedger),[s,ss]=React.useState(()=>initialDispatchBoardSequence(INITIAL_DISPATCH_BOARD_ORDERS));ledger=l;setLedger=sl;seq=s;return React.createElement(WarehouseT2SharedDispatchBoard,{session:{ledger:l,setLedger:sl},sequence:s,onSequenceChange:ss,onRestoreSequence:()=>{}})}
const root=createRoot(document.getElementById('root'));await act(async()=>root.render(React.createElement(Harness)));

const truck = id => document.querySelector(`[data-assignment-truck="mock-t2-${id}"]`);
const order = id => document.querySelector(`[data-board-drag-id="mock-order-00${id}"]`);
const header = id => order(id)?.querySelector('[aria-label^="Arrastrar MOCK"]');
const zone = name => document.querySelector(`[aria-label="Arrastrar encabezado de Zona ${name} a camión"]`);
const line = supplier => order(2).querySelector(`[aria-label^="Arrastrar línea de Proveedor ${supplier}"]`);
const form = () => document.querySelector('form[aria-label="Confirmar asignación al camión"]');
const button = (text, scope) => {
  const result = [...scope.querySelectorAll('button')].find(item => item.textContent.trim() === text);
  assert(result, text);
  return result;
};
const click = async element => act(async () => element.click());
const field = async (element, value) => {
  assert(element);
  const select = element.tagName === 'SELECT';
  const prototype = select ? w.HTMLSelectElement.prototype : w.HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, value);
    element.dispatchEvent(new w.Event(select ? 'change' : 'input', { bubbles: true }));
  });
};
const quantity = value => field(form().querySelector('input'), value);
const submit = () => click(button('Confirmar asignación', form()));
const cancel = () => click(button('Cancelar asignación', form()));
const undo = id => click(button('Deshacer asignación', truck(id)));

function touchStart(element, contacts = 1) {
  const event = new w.Event('touchstart', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'touches', { value: Array(contacts).fill({}) });
  element.dispatchEvent(event);
  return event.defaultPrevented;
}
let target = null;
document.elementFromPoint = () => target;
function pointer(type, element) {
  return act(async () => {
    const event = new w.MouseEvent(type, { bubbles: true, button: 0 });
    Object.defineProperties(event, { pointerId: { value: 1 }, pointerType: { value: 'mouse' } });
    element.dispatchEvent(event);
  });
}
async function drag(source, truckId, verdict, releaseOnTruck = true) {
  assert(source);
  source.setPointerCapture = () => {};
  source.hasPointerCapture = () => false;
  target = truck(truckId);
  await pointer('pointerdown', source);
  await pointer('pointermove', source);
  assert.match(target.textContent, verdict);
  if (!releaseOnTruck) target = null;
  await pointer('pointerup', source);
}

try {
  const initialSequence = structuredClone(seq);
  for (const source of [zone('Norte'), header(1), line('A')]) {
    assert.equal(touchStart(source), true);
    assert.equal(touchStart(source, 2), false);
  }
  assert.equal(touchStart(truck('01')), false);
  const complete = /Soltar para asignar completo/;
  const partial = /Soltar para asignar en parte/;
  await drag(zone('Norte'), '02', complete, false);
  assert.equal(ledger.allocations.length, 0);
  await drag(zone('Norte'), '02', complete);
  assert.equal(form(), null);
  assert.deepEqual(ledger.allocations.map(entry => entry.quantity), [96, 40, 50]);
  assert.match(truck('02').textContent, /21\.00 \/ 24\.00.*Disponible: 3\.00/);
  assert.equal(zone('Norte'), null);
  await undo('02');
  assert.equal(ledger.allocations.length, 0);
  assert(zone('Norte'));
  console.log('R4-01 complete zone, cancel and atomic undo PASS');

  await drag(header(1), '01', complete);
  assert.equal(form(), null);
  assert.equal(ledger.allocations[0].quantity, 96);
  assert.equal(header(1), undefined);
  await undo('01');
  assert.match(order(1).textContent, /Pendiente 96 aves/);
  console.log('R4-02 complete order and undo PASS');

  await drag(zone('Norte'), '01', partial);
  assert.equal(form().closest('[data-assignment-truck]'), truck('01'));
  assert.equal(ledger.allocations.length, 0);
  assert.equal(form().querySelector('[aria-label="Línea a asignar"]').options.length, 3);
  await field(form().querySelector('[aria-label="Línea a asignar"]'), '2');
  assert.match(form().textContent, /Proveedor B QA/);
  await cancel();
  await drag(header(1), '01', complete);
  await drag(header(2), '01', partial);
  assert.equal(ledger.allocations.length, 1);
  await quantity('90');
  await submit();
  assert.equal(ledger.allocations.length, 1);
  assert(form().querySelector('[role="alert"]'));
  assert(![...form().querySelectorAll('button')].some(item => item.textContent.includes('Asignar igual')));
  await cancel();
  console.log('R4-03 insufficient zone and order capacity, no override PASS');

  await drag(line('A'), '01', partial);
  assert.match(form().textContent, /Proveedor A QA.*Pollo QA.*Pendiente 40 aves/);
  assert.doesNotMatch(form().textContent, /Proveedor B/);
  await drag(line('B'), '01', partial);
  assert.match(form().textContent, /Proveedor B QA.*Pollo seleccionado QA.*Pendiente 50 aves/);
  assert.doesNotMatch(form().textContent, /Proveedor A/);
  assert.equal(touchStart(button('Cancelar asignación', form())), false);
  assert.equal(form().querySelector('[aria-label="Línea a asignar"]'), null);
  await field(form().querySelector('[aria-label="Unidad de asignación"]'), 'jabas');
  await quantity('1.5');
  await submit();
  assert.match(form().querySelector('[role="alert"]').textContent, /entero positivo/);
  assert.equal(ledger.allocations.length, 1);
  const keypad = form().querySelector('[data-qa-touch-pad]');
  assert.equal(keypad.getAttribute('aria-label'), 'Teclado táctil · cantidad en jabas');
  assert.equal(touchStart(button('Limpiar', keypad)), false);
  for (const key of ['Limpiar', '3', '9', 'Borrar']) await click(button(key, keypad));
  assert.equal(form().querySelector('input').value, '3');
  assert(form().querySelector('select[aria-label^=Unidad]').disabled);
  await drag(line('A'), '02', partial);
  assert.match(form().textContent, /Proveedor B QA/);
  assert.equal(form().querySelector('input').value, '3', 'another drag cannot discard the draft');
  const submissions = [];
  form().addEventListener('submit', event => submissions.push(event.submitter.textContent));
  await submit();
  assert.deepEqual(submissions, ['Confirmar asignación']);
  assert.equal(ledger.allocations.length, 2);
  assert.equal(form(), null);
  assert.match(truck('01').textContent, /15\.00 \/ 20\.00.*Disponible: 5\.00.*Proveedor B QA/);
  assert.match(line('A').textContent, /40 aves/);
  assert.match(line('B').textContent, /20 aves/);
  console.log('R4-04/R4-05 isolated provider lines and whole-crate validation PASS');

  const providerB = ledger.allocations[1];
  await click(truck('01').querySelector('[aria-label^="Ajustar MOCK-PED-002"]'));
  const reduction = truck('01').querySelector('form[data-allocation-id]');
  assert.match(reduction.textContent, /Proveedor B QA/);
  const reductionPad = reduction.querySelector('[data-qa-touch-pad]');
  assert.equal(reductionPad.getAttribute('aria-label'), 'Teclado táctil · aves que quedan');
  await click(button('Limpiar', reductionPad));
  await click(button('9', reductionPad));
  await click(button('9', reductionPad));
  await click(button('Reducir', reductionPad));
  assert(reduction.querySelector('[role="alert"]'), 'over-reduction still uses the form validator');
  assert.equal(ledger.allocations.find(entry => entry.id === providerB.id).quantity, 30);
  for (const key of ['Limpiar', '2', '0', 'Reducir']) await click(button(key, reductionPad));
  assert.equal(ledger.allocations.find(entry => entry.id === providerB.id).quantity, 20);
  assert.match(truck('01').textContent, /14\.00 \/ 20\.00.*Disponible: 6\.00/);
  assert.match(line('A').textContent, /40 aves/);
  assert.match(line('B').textContent, /30 aves/);
  await undo('01');
  assert.match(truck('01').textContent, /12\.00 \/ 20\.00.*Disponible: 8\.00/);
  assert.match(line('B').textContent, /50 aves/);
  await drag(line('B'), '01', partial);
  await submit();
  assert.equal(line('B'), null);
  await drag(header(2), '01', partial);
  assert.equal(form().querySelector('input').value, '30');
  await submit();
  assert.match(truck('01').textContent, /20\.00 \/ 20\.00.*Disponible: 0\.00/);
  await drag(header(2), '01', /Sin cantidad asignable/);
  assert(button('Confirmar asignación', form()).disabled);
  assert.equal(ledger.allocations.reduce((n, entry) => n + entry.quantity, 0), 176);
  await cancel();
  await drag(header(3), '02', /Sin cantidad asignable/);
  assert.match(form().textContent, /Falta el dato aves\/jaba/);
  assert(button('Confirmar asignación', form()).disabled);
  await cancel();
  console.log('R4-06 adjust, undo, repeated drop, capacity and absent density PASS');

  const press = (element, key, shiftKey = false) => act(async () => element.dispatchEvent(new w.KeyboardEvent('keydown', { key, shiftKey, bubbles: true })));
  const details = document.querySelector('[aria-labelledby="dispatch-detail-title"]');
  await click(header(2));
  assert.match(details.textContent, /Bodega Miraflores.*Proveedor A QA.*H 40 aves.*Proveedor B QA.*M 50 aves/);
  assert.equal(document.querySelector('[data-board-choices]'), null);
  assert.doesNotMatch(document.body.textContent, /Elegir camión/);
  await press(header(2), 'Enter', true);
  assert.equal(document.activeElement, truck('01').querySelector('[data-dispatch-truck-select]'));
  await press(document.activeElement, 'ArrowUp');
  assert.equal(document.activeElement, truck('03').querySelector('[data-dispatch-truck-select]'));
  await click(document.activeElement);
  assert.equal(form(), null);
  assert.equal(header(2), undefined);
  assert.match(truck('03').textContent, /MOCK-PED-002 · 10 aves/);
  assert.deepEqual(seq, initialSequence);
  assert.match(dispatchZoneAccent('Zona Norte').stripe, /sky/);
  assert.match(dispatchZoneAccent('Zona Centro').stripe, /emerald/);
  assert.deepEqual(attempts, []);
  console.log('R4-07 detail selection, keyboard drop, focus, sequence and isolation PASS');
} finally {
  await act(async () => root.unmount());
  dom.window.close();
}
