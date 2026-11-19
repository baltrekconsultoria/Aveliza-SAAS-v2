import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const build = resolve(process.env.QA_BOARD_BUILD || 'dist-qa-standalone');
const evidence = resolve('dist/dispatch-touch-evidence');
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
  const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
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
      if (message.error) current.reject(new Error(message.error.message));
      else current.resolve(message.result);
    }
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails);
    if (message.method === 'Network.requestWillBeSent') network.push(message.params.request);
  });

  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, { resolve, reject });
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
  const form = 'form[aria-label="Confirmar asignación al camión"]';
  const inScope = (selector, expected) => waitFor(() => evaluate(
    (selector, text) => document.querySelector(selector)?.innerText.replace(/\s+/g, ' ').includes(text), selector, expected,
  ), 'Expected ' + expected + ' in ' + selector);
  const isMissing = selector => evaluate(selector => !document.querySelector(selector), selector);
  const buttons = (scope, label) => ({ scope, label });
  async function point(query, prepare = true) {
    return evaluate((query, prepare) => {
      const element = typeof query === 'string' ? document.querySelector(query) :
        [...document.querySelectorAll(query.scope + ' button')].find(button => button.textContent.trim() === query.label);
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

  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Network.enable');
  await cdp('Page.navigate', { url: origin });
  await inScope('#dispatch-board-title', 'Tablero de despacho');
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
  await click(order(2), false);
  await inScope(detail, 'Bodega Miraflores');
  await inScope(detail, 'H 40 aves');
  await inScope(detail, 'M 50 aves');
  await screenshot('1920x1080-tablero');
  await drag(zone('Norte'), truck('02'), 'Soltar para asignar completo', { tactile: false });
  await inScope(truck('02'), '21.00 / 24.00');
  await inScope(detail, 'Chofer QA 02');
  await inScope(detail, 'QA-102');
  assert.equal(await isMissing(zone('Norte')), true);
  await click(buttons(truck('02'), 'Deshacer asignación'), false);
  await inScope(truck('02'), '0.00 / 24.00');
  console.log('PASS Chrome desktop 1920 × 1080: four columns, M/H, direct zone drop and undo');

  await view(1600, 900, true);
  await click(zone('Centro'));
  await inScope(detail, 'Jabas eq. pendientes conocidas');
  await inScope(detail, 'falta aves/jaba');
  await click('[aria-label="Filtrar pedidos de Zona Sur"]');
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
  await inScope(form, 'Máximo para este camión 2 jabas');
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
  assert.deepEqual(errors, []);
  assert.ok(network.every(request => request.url.startsWith(origin + '/') && request.method === 'GET'));
  console.log('PASS Chrome touch 1600 × 900: tap detail, R/D, touch cancel, native crates, order/line drag, keypad, capacity and undo');
} finally {
  socket?.close();
  processChrome.kill();
  server.close();
}
