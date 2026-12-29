
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
const w = dom.window;
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node']) {
  Object.defineProperty(globalThis, name, { value: w[name], configurable: true });
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { WarehouseT2DispatchSheet } = await import('./WarehouseT2DispatchSheet.tsx');
const root = createRoot(document.getElementById('root'));
const { act } = React;

const edit = column => document.querySelector(`button[aria-label^="Editar cantidad ${column} de Proveedor demo A para QA-PED-001"]`);
const input = () => document.querySelector('[data-sheet-row] input');
const pad = () => document.querySelector('[data-qa-touch-pad]');
const button = name => [...pad().querySelectorAll('button')].find(b => b.textContent.trim() === name);
const click = async element => {
  assert(element);
  await act(async () => element.click());
};
const press = async (key, shiftKey = false) => {
  await act(async () => document.activeElement.dispatchEvent(new w.KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true })));
};
const type = async value => {
  const element = input();
  await act(async () => {
    Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set.call(element, value);
    element.dispatchEvent(new w.Event('input', { bubbles: true }));
  });
};

try {
  await act(async () => root.render(React.createElement(WarehouseT2DispatchSheet)));
  assert.equal(pad(), null);
  await click(edit('M'));
  assert.equal(input(), document.activeElement);
  const row = input().closest('tr');
  assert.equal(pad().closest('tr').previousElementSibling, row);
  assert.match(pad().closest('aside').textContent, /Editar columna M · QA-PED-001.*Proveedor demo A · Original: 20/s);
  assert.equal(document.querySelectorAll('[data-qa-touch-pad]').length, 1);
  assert(document.querySelector('button[aria-label^="Arrastrar zona"]').disabled);
  assert(edit('H').disabled);
  await click(button('Limpiar'));
  assert.equal(input().value, '');
  assert(button('Confirmar').disabled);
  await click(button('2'));
  await click(button('7'));
  await click(button('Borrar'));
  await click(button('4'));
  assert.equal(input().value, '24');
  assert.match(pad().closest('aside').textContent, /Original: 20/);
  await click(edit('H'));
  assert.equal(input().value, '24');
  await click(button('Cancelar'));
  assert.equal(pad(), null);
  assert.equal(edit('M').textContent, '20');
  assert.equal(document.activeElement, edit('M'));

  await click(edit('M'));
  for (const key of ['Limpiar', '2', '4', 'Confirmar']) await click(button(key));
  assert.equal(edit('M').textContent, '24');
  assert.equal(document.activeElement, edit('M'));

  await click(edit('M'));
  await type('1.5');
  await press('Enter');
  assert(input());
  assert(button('Confirmar').disabled);
  await type('25');
  await press('Tab');
  assert.match(input().getAttribute('aria-label'), /^Cantidad H/);
  await type('12');
  await press('Tab', true);
  assert.equal(input().value, '25');
  await type('31');
  await press('Escape');
  assert.equal(edit('M').textContent, '25');
  assert.equal(edit('H').textContent, '12');
  await click(edit('M'));
  await type('26');
  await press('Enter');
  assert.equal(edit('M').textContent, '26');

  const zones = () => [...document.querySelectorAll('[data-zone-block]')].map(node => node.dataset.zoneBlock);
  const firstZones = zones();
  await click(document.querySelector('button[aria-label="Bajar zona Zona demo Norte"]'));
  assert.notDeepEqual(zones(), firstZones);
  await click([...document.querySelectorAll('button')].find(item => item.textContent.trim() === 'Restaurar orden'));
  assert.deepEqual(zones(), firstZones);
  const rows = () => [...document.querySelectorAll('[data-zone-row="zone-north"]')].map(node => node.dataset.sheetRow);
  const firstRows = rows();
  await click(document.querySelector('button[aria-label="Bajar fila QA-PED-001"]'));
  assert.deepEqual(rows(), firstRows.toReversed());
  console.log('Hoja táctil PASS · editor único por fila, borrador, cancelar, confirmar, Enter, Escape, Tab, Shift+Tab y orden');
} finally {
  await act(async () => root.unmount());
  dom.window.close();
}
