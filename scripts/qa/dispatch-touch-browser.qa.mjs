import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { runB3BBrowser } from './dispatch-b3b-browser-steps.mjs';

const build = resolve(process.env.QA_BOARD_BUILD || 'dist-qa-standalone');
const evidence = resolve(process.env.QA_BOARD_EVIDENCE || 'dist/dispatch-touch-evidence');
const profile = await mkdtemp(join(tmpdir(), 'aveliza-dispatch-touch-'));
await mkdir(evidence, { recursive: true });

const contentTypes = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (request, response) => {
  const route = new URL(request.url, 'http://localhost').pathname;
  const path = resolve(build, route === '/' ? 'index.html' : '.' + route);
  if (!path.startsWith(build + sep)) return response.writeHead(404).end();
  try {
    const data = await readFile(path);
    response.writeHead(200, { 'Content-Type': contentTypes[extname(path)] ?? 'application/octet-stream' }).end(data);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const chrome = process.env.QA_CHROME_PATH ?? join(process.env.ProgramFiles, 'Google', 'Chrome', 'Application', 'chrome.exe');
const processChrome = spawn(chrome, [
  '--headless=new', '--disable-background-networking', '--no-first-run', '--disable-sync',
  '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
  '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
], { stdio: 'ignore', windowsHide: true });
let spawnError;
processChrome.on('error', error => { spawnError = error; });

async function waitFor(action, description) {
  let lastError;
  for (let attempt = 0; attempt < 100; attempt++) {
    try { const result = await action(); if (result) return result; } catch (error) { lastError = error; }
    await delay(80);
  }
  throw new Error(description, { cause: lastError ?? spawnError });
}

let socket;
try {
  const port = await waitFor(async () => (
    await readFile(join(profile, 'DevToolsActivePort'), 'utf8')
  ).split(/\r?\n/)[0], 'Chrome DevTools did not open');
  const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list', { signal: AbortSignal.timeout(5000) })).json();
  socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Chrome did not open the DevTools connection')), 5000);
    socket.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
    socket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('Chrome DevTools connection failed')); }, { once: true });
    socket.addEventListener('close', () => { clearTimeout(timer); reject(new Error('Chrome closed the DevTools connection')); }, { once: true });
  });

  let sequence = 0;
  const pending = new Map();
  const errors = [];
  const network = [];
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.id && pending.has(message.id)) {
      const current = pending.get(message.id);
      pending.delete(message.id);
      clearTimeout(current.timer);
      if (message.error) current.reject(new Error(message.error.message));
      else current.resolve(message.result);
    }
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails);
    if (message.method === 'Network.requestWillBeSent') network.push(message.params.request);
  });
  socket.addEventListener('close', () => {
    for (const current of pending.values()) {
      clearTimeout(current.timer);
      current.reject(new Error('Chrome closed during ' + current.method));
    }
    pending.clear();
  });

  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error('Chrome timed out during ' + method)); }, 12000);
    pending.set(id, { resolve, reject, timer, method });
    socket.send(JSON.stringify({ id, method, params }));
  });
  async function evaluate(fn, ...args) {
    const reply = await cdp('Runtime.evaluate', {
      expression: '(' + fn.toString() + ')(...' + JSON.stringify(args) + ')',
      returnByValue: true, awaitPromise: true,
    });
    if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text);
    return reply.result.value;
  }

  const truck = id => '[data-assignment-truck="mock-t2-' + id + '"]';
  const order = id => '[data-board-drag-id="mock-order-00' + id + '"] > div > button[aria-pressed]';
  const zone = name => '[aria-label="Arrastrar encabezado de Zona ' + name + ' a camión"]';
  const detail = '[aria-labelledby="dispatch-detail-title"]';
  const orders = '[aria-labelledby="customers-title"]';
  const form = 'form[aria-label="Confirmar asignación al camión"]';
  const inScope = (selector, expected) => waitFor(() => evaluate(
    (selector, text) => document.querySelector(selector)?.innerText.replace(/\s+/g, ' ').includes(text), selector, expected,
  ), 'Expected ' + expected + ' in ' + selector);
  const isMissing = selector => evaluate(selector => !document.querySelector(selector), selector);
  const buttons = (scope, label) => ({ scope, label });
  async function point(query, prepare = true) {
    return evaluate((query, prepare) => {
      const element = typeof query === 'string' ? document.querySelector(query) :
        [...document.querySelector(query.scope).querySelectorAll(query.control || 'button')]
          .find(control => control.textContent.trim() === query.label);
      if (!element) throw new Error('Missing control: ' + JSON.stringify(query));
      if (prepare) element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const { left, top, width, height } = element.getBoundingClientRect();
      const x = Math.round(left + width / 2);
      const y = Math.round(top + height / 2);
      if (!element.contains(document.elementFromPoint(x, y))) throw new Error('Control not visible: ' + JSON.stringify(query));
      return { x, y };
    }, query, prepare);
  }
  async function touch(type, point) {
    await cdp('Input.dispatchTouchEvent', { type, touchPoints: point ? [{ ...point, id: 1 }] : [] });
  }
  async function mouse(type, point) {
    await cdp('Input.dispatchMouseEvent', { type, ...point, button: 'left',
      buttons: type === 'mouseReleased' ? 0 : 1, clickCount: type === 'mouseMoved' ? 0 : 1 });
  }
  async function click(query, tactile = true) {
    const center = await point(query);
    if (tactile) {
      await touch('touchStart', center);
      await touch('touchEnd');
    } else {
      await mouse('mousePressed', center);
      await mouse('mouseReleased', center);
    }
  }
  async function drag(source, target, verdict, { tactile = true, cancel = false } = {}) {
    await point(source);
    const to = await point(target + ' [data-dispatch-truck-select]');
    const from = await point(source, false);
    if (tactile) await touch('touchStart', from);
    else await mouse('mousePressed', from);
    for (const fraction of [.14, .3, .5, .7, .86, 1]) {
      const current = { x: Math.round(from.x + (to.x - from.x) * fraction), y: Math.round(from.y + (to.y - from.y) * fraction) };
      if (tactile) await touch('touchMove', current);
      else await mouse('mouseMoved', current);
    }
    try {
      await inScope(target, verdict);
    } catch (error) {
      const observed = await evaluate((selector, x, y) => ({
        notice: document.querySelector('[aria-labelledby="dispatch-board-title"] [role=status]')?.innerText,
        header: document.querySelector(selector)?.innerText.split('\n').slice(0, 5),
        hit: document.elementFromPoint(x, y)?.closest('[data-assignment-truck]')?.getAttribute('data-assignment-truck'),
        pointerEvents: window.dispatchQaPointerEvents.slice(-12),
      }), target, to.x, to.y);
      throw new Error(error.message + ' · ' + JSON.stringify(observed), { cause: error });
    }
    if (tactile) await touch(cancel ? 'touchCancel' : 'touchEnd');
    else await mouse('mouseReleased', to);
  }
  async function view(width, height, tactile) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: tactile, maxTouchPoints: 1 });
    await evaluate(async () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const layout = await evaluate(() => {
      const columns = [...document.querySelectorAll('.dispatch-board-lane')];
      return { headings: columns.map(column => column.querySelector('h3').innerText),
        x: columns.map(column => column.getBoundingClientRect().left),
        y: columns.map(column => column.getBoundingClientRect().top), width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth };
    });
    assert.deepEqual(layout.headings, ['Zona', 'Pedido', 'Camión', 'Detalle']);
    assert.ok(layout.x.every((left, index, values) => index === 0 || left > values[index - 1]));
    assert.ok(layout.y.every(top => top === layout.y[0]));
    assert.equal(layout.width, width);
    assert.equal(layout.height, height);
    assert.ok(layout.scrollWidth <= width);
    assert.equal(await evaluate(() => /Elegir camión/.test(document.body.innerText)), false);
  }
  async function screenshot(name) {
    await evaluate(async () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const { data } = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(join(evidence, name + '.png'), Buffer.from(data, 'base64'));
  }
  async function assertZoneFilter(name, expected) {
    const snapshot = await evaluate(scope => {
      const lane = document.querySelector(scope);
      const controls = [...document.querySelectorAll('[aria-label^="Filtrar pedidos de Zona "]')];
      const selectedHeaders = [...document.querySelectorAll('[aria-label^="Arrastrar encabezado de Zona "][aria-pressed="true"]')];
      return {
        orders: [...lane.querySelectorAll('[data-board-drag-kind="order"]')].map(row => [row.dataset.boardDragId, row.dataset.boardDragZone]),
        count: lane.querySelector('header [aria-live="polite"]').innerText,
        activeFilters: controls.filter(button => button.getAttribute('aria-pressed') === 'true').map(button => button.ariaLabel),
        activeHeaders: selectedHeaders.map(button => button.ariaLabel),
        highlighted: selectedHeaders.every(button => button.closest('article').classList.contains('bg-cyan-50')),
        canClear: [...lane.querySelectorAll('header button')].some(button => button.innerText === 'Ver todos'),
      };
    }, orders);
    assert.deepEqual(snapshot.orders, expected.map(([id, orderZone]) => [`mock-order-00${id}`, `Zona ${orderZone}`]));
    assert.equal(snapshot.count, `${name ? `Zona ${name} · ` : ''}${expected.length} ${expected.length === 1 ? 'pendiente' : 'pendientes'}`);
    assert.deepEqual(snapshot.activeFilters, name ? [`Filtrar pedidos de Zona ${name}`] : []);
    assert.deepEqual(snapshot.activeHeaders, name ? [`Arrastrar encabezado de Zona ${name} a camión`] : []);
    assert.equal(snapshot.highlighted, true);
    assert.equal(snapshot.canClear, Boolean(name));
  }

  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Network.enable');
  await cdp('Page.navigate', { url: origin });
  await inScope('#dispatch-board-title', 'Tablero de despacho');
  await runB3BBrowser({ cdp, evaluate, click, inScope, point, screenshot, view, isMissing,
    experimental: process.env.QA_DISPATCH_EXPERIMENT === '1' });
  await evaluate(() => {
    window.dispatchQaPointerEvents = [];
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture']) {
      document.addEventListener(type, event => window.dispatchQaPointerEvents.push([
        type, event.pointerType, event.clientX, event.clientY, event.buttons,
        event.target instanceof Element ? event.target.closest('button')?.getAttribute('aria-label') : null,
      ]), { capture: true });
    }
  });
  await view(1920, 1080, false);
  const allOrders = [[1, 'Norte'], [2, 'Norte'], [3, 'Centro'], [4, 'Centro'], [5, 'Sur']];
  await click(zone('Sur'), false);
  await assertZoneFilter('Sur', [[5, 'Sur']]);
  await screenshot('filtro-zona-sur');
  await click(zone('Norte'), false);
  await assertZoneFilter('Norte', [[1, 'Norte'], [2, 'Norte']]);
  await screenshot('filtro-zona-norte');
  await click('[aria-label="Bajar pedido MOCK-PED-001"]', false);
  await assertZoneFilter('Norte', [[2, 'Norte'], [1, 'Norte']]);
  await click(buttons('[aria-labelledby="dispatch-board-title"]', 'Restaurar orden'), false);
  await click('[aria-label="Filtrar pedidos de Zona Centro"]', false);
  await assertZoneFilter('Centro', [[3, 'Centro'], [4, 'Centro']]);
  await screenshot('filtro-zona-centro');
  await click('[aria-label="Filtrar pedidos de Zona Centro"]', false);
  await assertZoneFilter(null, allOrders);
  await click(zone('Norte'), false);
  await click(order(2), false);
  await inScope(detail, 'Bodega Miraflores');
  await inScope(detail, 'H 40 aves');
  await inScope(detail, 'M 50 aves');
  await assertZoneFilter('Norte', [[1, 'Norte'], [2, 'Norte']]);
  await click(buttons(orders, 'Ver todos'), false);
  await assertZoneFilter(null, allOrders);
  await screenshot('filtro-todas-las-zonas');
  console.log('PASS Chrome desktop: Sur → Norte → Centro, counts, highlights, order sorting and both clear controls');
  await screenshot('1920x1080-tablero');
  await drag(zone('Norte'), truck('02'), 'Soltar para asignar completo', { tactile: false });
  await inScope(truck('02'), '21.00 / 24.00');
  await inScope(detail, 'Chofer QA 02');
  await inScope(detail, 'QA-102');
  assert.equal(await isMissing(zone('Norte')), true);
  await click(buttons(truck('02'), 'Deshacer asignación'), false);
  await inScope(truck('02'), '0.00 / 24.00');
  console.log('PASS Chrome desktop 1920 × 1080: four columns, M/H, direct zone drop and undo');

  await click(zone('Norte'), false);
  await drag(order(1), truck('01'), 'Soltar para asignar completo', { tactile: false });
  assert.equal(await isMissing(form), true);
  await inScope(truck('01'), '12.00 / 20.00');
  await assertZoneFilter('Norte', [[2, 'Norte']]);
  await screenshot('asignacion-completa');

  const acceptOverload = { scope: form, label: 'Acepto la sobrecarga', control: 'label' };
  const confirmEnabled = () => evaluate(scope =>
    !document.querySelector(scope + ' button[type="submit"]').disabled, form);
  await drag(order(2), truck('01'), 'Soltar para asignar en parte', { tactile: false });
  await inScope(form, 'Sobrecarga de 1.00 jabas eq.');
  assert.equal(await confirmEnabled(), false);
  await inScope(truck('01'), '12.00 / 20.00');
  await assertZoneFilter('Norte', [[2, 'Norte']]);
  await screenshot('sobrecarga-pide-confirmacion');
  await click(acceptOverload, false);
  assert.equal(await confirmEnabled(), true);
  await click(buttons(form, 'Cancelar asignación'), false);
  assert.equal(await isMissing(form), true);
  await inScope(truck('01'), '12.00 / 20.00');
  await assertZoneFilter('Norte', [[2, 'Norte']]);
  await screenshot('sobrecarga-cancelada');

  await drag(order(2), truck('01'), 'Soltar para asignar en parte', { tactile: false });
  assert.equal(await confirmEnabled(), false);
  await click(acceptOverload, false);
  await click(buttons(form, 'Confirmar asignación'), false);
  assert.equal(await isMissing(form), true);
  await inScope(truck('01'), '21.00 / 20.00');
  await inScope(truck('01'), 'Sobrecarga: 1.00 jabas eq.');
  assert.equal(await isMissing(order(2)), true);
  await screenshot('sobrecarga-confirmada');
  await click(buttons(truck('01'), 'Deshacer asignación'), false);
  await inScope(truck('01'), '12.00 / 20.00');
  await inScope('[data-board-drag-id="mock-order-002"]', 'Pendiente 90 aves');
  await assertZoneFilter('Norte', [[2, 'Norte']]);
  await screenshot('sobrecarga-deshecha');
  console.log('PASS Chrome desktop: direct order drop, overload acknowledgement, cancel and atomic undo under active zone filter');

  await click(zone('Centro'), false);
  const centerOrder = '[data-board-drag-id="mock-order-004"]';
  await click('[aria-label="Asignar parte de MOCK-PED-004"]', false);
  await inScope(centerOrder, 'Asignación parcial · elegir camión');
  await screenshot('asignar-parte-elegir-camion');
  await click(buttons(centerOrder, 'T2-MOCK-03'), false);
  await inScope(form, 'Asignación parcial · T2-MOCK-03');
  await inScope(form, 'Pendiente 84 aves');
  await inScope(truck('03'), '0.00 / 18.00');
  await click(buttons(form, '7'), false);
  await point(buttons(form, 'Confirmar asignación'));
  await screenshot('asignar-parte-contextual');
  await click(buttons(form, 'Confirmar asignación'), false);
  await inScope(truck('03'), '1.00 / 18.00');
  await inScope(centerOrder, 'Pendiente 77 aves');
  await screenshot('asignar-parte-confirmada');
  await click(buttons(truck('03'), 'Deshacer asignación'), false);
  await inScope(truck('03'), '0.00 / 18.00');
  await inScope(centerOrder, 'Pendiente 84 aves');
  console.log('PASS Chrome desktop: explicit Assign part, chosen truck, source balance and undo');

  await click(buttons(truck('01'), 'Cancelar asignación del camión'), false);
  await inScope(truck('01'), '0.00 / 20.00');
  await view(1600, 900, true);
  await click(zone('Centro'));
  await assertZoneFilter('Centro', [[3, 'Centro'], [4, 'Centro']]);
  await inScope(detail, 'Jabas eq. pendientes conocidas');
  await inScope(detail, 'falta aves/jaba');
  await click('[aria-label="Filtrar pedidos de Zona Sur"]');
  await assertZoneFilter('Sur', [[5, 'Sur']]);
  await click(order(5));
  await inScope(detail, 'Distribuidora Sur');
  await inScope(detail, '14.00');
  await inScope(detail, 'R 2 jabas');
  await inScope(detail, 'D 1 jaba');
  await screenshot('1600x900-detalle-gallinas');
  const hens = '[aria-label="Arrastrar línea de Proveedor A QA en MOCK-PED-005 · R"]';
  await drag(hens, truck('01'), 'Soltar para asignar en parte', { cancel: true });
  assert.equal(await isMissing(form), true);
  await inScope(truck('01'), '0.00 / 20.00');
  await drag(hens, truck('01'), 'Soltar para asignar en parte');
  await inScope(form, 'Pendiente 2 jabas');
  for (const key of ['Limpiar', '1', 'Confirmar asignación']) await click(buttons(form, key));
  await inScope(truck('01'), '1.00 / 20.00');
  await click(buttons(truck('01'), 'Deshacer asignación'));
  await inScope(truck('01'), '0.00 / 20.00');
  await click(buttons('[aria-labelledby="customers-title"]', 'Ver todos'));
  await drag(order(1), truck('01'), 'Soltar para asignar completo');
  await inScope(truck('01'), '12.00 / 20.00');
  const line = '[aria-label="Arrastrar línea de Proveedor B QA en MOCK-PED-002 · M"]';
  await drag(line, truck('01'), 'Soltar para asignar en parte');
  await inScope(form, 'Asignación parcial · T2-MOCK-01');
  await inScope(form, 'Proveedor B QA');
  assert.equal(await evaluate((form, truck) => document.querySelector(truck).contains(document.querySelector(form)), form, truck('01')), true);
  for (const key of ['Limpiar', '3', '0']) await click(buttons(form, key));
  await point(buttons(form, 'Confirmar asignación'));
  await screenshot('1600x900-parcial-tactil');
  await click(buttons(form, 'Confirmar asignación'));
  await inScope(truck('01'), '15.00 / 20.00');
  await inScope(line, '20 aves');
  await click(buttons(truck('01'), 'Deshacer asignación'));
  await inScope(truck('01'), '12.00 / 20.00');
  await inScope(line, '50 aves');
  const experimentToggle = buttons('#dispatch-b3-control', 'Asignación parcial experimental · MOCK');
  const hasExperiment = await evaluate(label => [...document.querySelectorAll('#dispatch-b3-control button')]
    .some(button => button.textContent.trim() === label), experimentToggle.label);
  assert.equal(hasExperiment, process.env.QA_DISPATCH_EXPERIMENT === '1');
  if (hasExperiment) {
    const experiment = '#dispatch-b3-experiment';
    const experimentalForm = experiment + ' form';
    const input = '[aria-label="Cantidad experimental solicitada"]';
    const reservations = '[aria-label="Reservas experimentales activas"]';
    const confirmMock = buttons(experimentalForm, 'Confirmar reserva MOCK');
    const cancelMock = buttons(experimentalForm, 'Cancelar borrador');
    const choose = (index, id) => evaluate((scope, index, value) => {
      const select = document.querySelectorAll(scope + ' select')[index];
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }, experiment, index, id);
    const blocked = () => evaluate(scope => document.querySelector(scope + ' button[type="submit"]').disabled, experimentalForm);
    const amount = () => evaluate(selector => document.querySelector(selector).value, input);
    const acceptMock = { scope: experimentalForm, control: 'label', label: 'Acepto la sobrecarga experimental' };
    const captureExperiment = async name => {
      await evaluate(scope => document.querySelector(scope).scrollIntoView({ block: 'center' }), experiment);
      await screenshot(name);
    };
    await view(1920, 1080, false);
    const stageA = await evaluate(() => ({
      orders: document.querySelector('[aria-labelledby="customers-title"]').innerText,
      trucks: document.querySelector('[aria-labelledby="trucks-title"]').innerText,
    }));
    await click(experimentToggle, false);
    await inScope(experiment, 'Total: 6 · Hembra: 6');
    await inScope(experiment, '1 componente acreditado');
    await click(buttons(experimentalForm, '4'), false);
    await inScope(experiment, 'Saldo suficiente');
    await inScope(experimentalForm, 'Sobrecarga de 1.00 jabas eq.');
    assert.equal(await blocked(), true);
    await captureExperiment('b3-a-escritorio-sobrecarga');
    await click(acceptMock, false);
    await click(confirmMock, false);
    assert.equal(await blocked(), true);
    await inScope(experiment, 'Pendiente del pedido 2 JABAS');
    await inScope(reservations, 'B3-MOCK-01 · 4 JABAS');
    assert.equal(await evaluate(scope => document.querySelectorAll(scope + ' li').length, reservations), 1);
    await choose(0, 'B3-MOCK-02');
    await click(buttons(experimentalForm, '4'), false);
    await inScope(experiment, 'Disponibilidad simulada 2 JABAS · Saldo insuficiente');
    assert.equal(await amount(), '4');
    assert.equal(await blocked(), true);
    await captureExperiment('b3-a-escritorio-saldo-insuficiente');
    await click(buttons(reservations, 'Deshacer reserva'), false);
    await inScope(experiment, 'Disponibilidad simulada 6 JABAS');
    await inScope(experiment, 'Cambió la versión del saldo');
    assert.equal(await amount(), '4');
    await click(buttons(experiment, 'Revisar saldos'), false);
    assert.equal(await amount(), '4');
    await click(buttons(experiment, 'Simular reserva de otro pedido'), false);
    await inScope(experiment, 'Disponibilidad simulada 5 JABAS');
    await inScope(experiment, 'Cambió la versión del saldo');
    assert.equal(await blocked(), true);
    await captureExperiment('b3-a-escritorio-version-cambiada');
    await click(cancelMock, false);
    assert.equal(await amount(), '');
    await inScope(experiment, 'Disponibilidad simulada 5 JABAS');
    await click(buttons(reservations, 'Deshacer reserva'), false);
    await inScope(experiment, 'Disponibilidad simulada 6 JABAS');
    for (const [id, expected] of [
      ['04', 'Saldo desconocido'], ['05', 'Hay más de una correspondencia para el proveedor'],
      ['06', 'Hay más de una correspondencia para el producto'], ['07', 'Equivalencia sin acreditar'], ['08', 'Saldo cero'],
    ]) {
      await choose(0, 'B3-MOCK-' + id);
      await click(buttons(experimentalForm, '1'), false);
      await inScope(experiment, expected);
      assert.equal(await blocked(), true);
      if (id === '04') await captureExperiment('b3-a-escritorio-saldo-desconocido');
    }
    await choose(0, 'B3-MOCK-03');
    await inScope(experiment, '2 componentes acreditados');
    await choose(1, 'B3-LÍNEA-03/maleQuantity');
    await inScope(experiment, 'Pendiente del pedido 5 UND');
    await choose(1, 'B3-LÍNEA-03/femaleQuantity');
    await inScope(experiment, 'Pendiente del pedido 4 UND');
    await choose(2, 'B3-CAMIÓN-02');
    await inScope(experimentalForm, 'Carga actual 0.00 / 8.00');
    await view(1600, 900, true);
    await click(buttons(experimentalForm, '2'));
    await captureExperiment('b3-a-tactil-particion-hembra');
    await click(confirmMock);
    await inScope(experiment, 'Pendiente del pedido 2 UND');
    await inScope(reservations, 'B3-MOCK-03 · 2 UND · B3-CAMIÓN-02');
    await click(buttons(reservations, 'Deshacer reserva'));
    await inScope(experiment, 'Pendiente del pedido 4 UND');
    assert.equal(await isMissing(reservations), true);
    assert.deepEqual(await evaluate(() => ({
      orders: document.querySelector('[aria-labelledby="customers-title"]').innerText,
      trucks: document.querySelector('[aria-labelledby="trucks-title"]').innerText,
    })), stageA);
    console.log('PASS Chrome B3-A: desktop and touch, atomic reserve/undo, insufficient/unknown/zero, ambiguity, stale version, partitions and stage A isolation');

    await choose(0, 'B3-MOCK-01');
    await click(buttons(experimentalForm, '1'));
    await click(confirmMock);
    await inScope(reservations, 'B3-MOCK-01 · 1 JABAS');
    assert.deepEqual(await evaluate(async () => ({
      local: Object.keys(localStorage),
      session: Object.keys(sessionStorage),
      databases: (await indexedDB.databases()).map(database => database.name),
      caches: await caches.keys(),
      workers: (await navigator.serviceWorker.getRegistrations()).map(worker => worker.scope),
      cookies: document.cookie,
    })), { local: [], session: [], databases: [], caches: [], workers: [], cookies: '' });

    await click('[role="tab"][aria-controls="warehouse-t2-sheet-view"]');
    assert.equal(await isMissing('#dispatch-b3-control'), true);
    await click('[role="tab"][aria-controls="warehouse-t2-dispatch-view"]');
    await click(experimentToggle);
    await inScope(experiment, 'Disponibilidad simulada 6 JABAS');
    assert.equal(await isMissing(reservations), true);
    await inScope(truck('01'), '12.00 / 20.00');
    await click(buttons(experimentalForm, '1'));
    await click(confirmMock);
    await inScope(reservations, 'B3-MOCK-01 · 1 JABAS');
    await cdp('Page.reload');
    await inScope('#dispatch-board-title', 'Tablero de despacho');
    await waitFor(() => isMissing(experiment), 'Experimental editor did not close on reload');
    await click(experimentToggle);
    await inScope(experiment, 'Disponibilidad simulada 6 JABAS');
    assert.equal(await isMissing(reservations), true);
    await captureExperiment('b3-a-reinicio-mock');
    console.log('PASS Chrome B3-A: no persistent storage, tab reset preserves stage A and reload restores fixtures');
  }
  assert.deepEqual(errors, []);
  assert.ok(network.every(request => request.url.startsWith(origin + '/') && request.method === 'GET'));
  console.log('PASS Chrome touch 1600 × 900: tap detail, R/D, touch cancel, native crates, order/line drag, keypad, capacity and undo');
} finally {
  socket?.close();
  processChrome.kill();
  server.close();
}
