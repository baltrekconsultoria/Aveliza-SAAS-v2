import assert from 'node:assert/strict';

export async function runB3BBrowser({ cdp, evaluate, click, inScope, point, screenshot, view, isMissing, experimental }) {
  const panel = '#dispatch-b3b-experiment';
  const toggle = { scope: '#dispatch-b3b-control', label: 'Ciclo de despacho B3-B · MOCK' };
  assert.equal(await isMissing('#dispatch-b3b-control'), !experimental);
  if (!experimental) return;
  const button = label => ({ scope: panel, label });
  const press = (label, tactile = false) => click(button(label), tactile);
  const choose = (label, value) => evaluate((label, value) => {
    const select = document.querySelector('select[aria-label="' + label + '"]');
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }, label, value);
  const isDisabled = label => evaluate((scope, label) => [...document.querySelectorAll(scope + ' button')]
    .find(item => item.textContent.trim() === label)?.disabled, panel, label);
  const amount = () => evaluate(() => document.querySelector('[aria-label="Cantidad solicitada B3-B"]')?.value);
  const setText = async (label, value, tactile = false) => {
    await click('[aria-label="' + label + '"]', tactile);
    await evaluate(label => document.querySelector('input[aria-label="' + label + '"]').select(), label);
    await cdp('Input.insertText', { text: value });
  };
  const check = (label, tactile = false) => click({ scope: panel, control: 'label', label }, tactile);
  const balance = async (physical, reserved, net) => {
    const values = await evaluate(() => [...document.querySelectorAll('[data-b3b-inventory] dd')].map(item => item.textContent));
    assert.deepEqual(values, [physical, reserved, net].map(value => value + ' UND'));
  };
  const stageA = () => evaluate(() => [...document.querySelectorAll('.dispatch-board-lane')]
    .map(lane => lane.innerText.replace(/\s+/g, ' ')));

  await view(1920, 1080, false);
  const baselineA = await stageA();
  await click(toggle, false);
  await choose('Modalidad B3-B', 'whole');
  await inScope(panel, '3 jabas');
  await inScope(panel, '12 aves/jaba');
  await press('Confirmar reserva B3-B');
  await inScope(panel, 'En preparación');
  await balance(30, 25, 5);
  await choose('Pedido B3-B', 'B3B-02');
  await setText('Cantidad solicitada B3-B', '6');
  await inScope(panel, 'Saldo insuficiente');
  await balance(30, 25, 5);
  assert.equal(await isDisabled('Confirmar reserva B3-B'), true);
  assert.equal(await amount(), '6');
  await choose('Pedido B3-B', 'B3B-01');
  await point(button('Cerrar carga'));
  await screenshot('b3b-escritorio-reserva');
  await press('Cerrar carga');
  await inScope(panel, 'Carga cerrada');
  assert.equal(await isDisabled('Autorizar salida'), true);
  await check('Aplicar permiso de salida MOCK');
  await press('Autorizar salida');
  await inScope(panel, 'El deshacer simple se bloqueó');
  assert.equal(await evaluate(scope => [...document.querySelectorAll(scope + ' button')]
    .some(element => element.textContent.trim() === 'Deshacer reserva B3-B'), panel), false);
  await press('Reintentar última transición');
  await inScope(panel, 'Reintento idempotente');
  await balance(30, 25, 5);
  await point(button('Registrar salida física'));
  await screenshot('b3b-escritorio-autorizada');
  await press('Registrar salida física');
  await inScope(panel, 'Salida física registrada');
  await balance(5, 0, 5);
  await setText('Cantidad a devolver B3-B', '26');
  await setText('Motivo de devolución B3-B', 'Cliente simulado');
  await press('Registrar devolución parcial');
  await inScope(panel, 'La devolución supera la cantidad despachada');
  await balance(5, 0, 5);
  await setText('Cantidad a devolver B3-B', '3');
  await press('Registrar devolución parcial');
  await inScope(panel, 'Pendiente de recepción');
  await balance(5, 0, 5);
  await point(button('Acreditar recepción física'));
  await screenshot('b3b-escritorio-devolucion-registrada');
  await press('Acreditar recepción física');
  await inScope(panel, 'Recibida físicamente');
  await balance(8, 0, 8);
  await screenshot('b3b-escritorio-devolucion-recibida');
  await choose('Pedido B3-B', 'B3B-02');
  await setText('Cantidad solicitada B3-B', '9');
  await inScope(panel, 'Saldo insuficiente');
  assert.equal(await isDisabled('Confirmar reserva B3-B'), true);
  await press('Simular recepción de 12 UND');
  await balance(20, 0, 20);
  await inScope(panel, 'Cambió la versión del saldo');
  assert.equal(await amount(), '9');
  assert.equal(await isDisabled('Confirmar reserva B3-B'), true);
  await press('Revisar saldos B3-B');
  assert.equal(await isDisabled('Confirmar reserva B3-B'), false);
  await choose('Pedido B3-B', 'B3B-03');
  await inScope(panel, 'Pollo Hembra');
  await choose('Línea B3-B', 'L04');
  await inScope(panel, 'Jabas nativas');
  assert.deepEqual(await stageA(), baselineA);
  console.log('PASS Chrome B3-B desktop: pedido completo, flota, autorización, salida, devolución, competencia, recepción y versiones');

  await cdp('Page.reload');
  await inScope('#dispatch-board-title', 'Tablero de despacho');
  await view(1600, 900, true);
  await click(toggle);
  await balance(30, 0, 30);
  await choose('Camión y chofer B3-B', 'QA-B3B-UNIDAD-1');
  await press('2', true);
  await press('5', true);
  assert.equal(await amount(), '25');
  await inScope(panel, 'Sobrecarga de 1 jaba');
  assert.equal(await isDisabled('Confirmar reserva B3-B'), true);
  await evaluate(() => document.querySelector('[aria-label="Teclado táctil B3-B"]').scrollIntoView({ block: 'center' }));
  await screenshot('b3b-tactil-sobrecarga');
  await press('Cancelar borrador B3-B', true);
  assert.equal(await amount(), '');
  await balance(30, 0, 30);
  await press('2', true);
  await press('5', true);
  await check('Acepto la sobrecarga B3-B', true);
  await press('Confirmar reserva B3-B', true);
  await balance(30, 25, 5);
  await press('Cerrar carga', true);
  await press('Deshacer reserva B3-B', true);
  await balance(30, 0, 30);
  await press('Cancelar carga', true);
  await inScope(panel, 'Carga cancelada');
  await screenshot('b3b-tactil-carga-cancelada');
  const persisted = await evaluate(async () => ({
    local: localStorage.length, session: sessionStorage.length, cookies: document.cookie,
    databases: (await indexedDB.databases()).length, caches: (await window.caches.keys()).length,
  }));
  assert.deepEqual(persisted, { local: 0, session: 0, cookies: '', databases: 0, caches: 0 });
  assert.deepEqual(await stageA(), baselineA);
  console.log('PASS Chrome B3-B touch: teclado, sobrecarga explícita, cancelación, deshacer e independencia de etapa A');
  await cdp('Page.reload');
  await inScope('#dispatch-board-title', 'Tablero de despacho');
  await view(1920, 1080, false);
}
