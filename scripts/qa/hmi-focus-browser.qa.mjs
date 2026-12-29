
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const phase = process.argv[2] ?? 'candidate';
const build = resolve(process.env.QA_HMI_BUILD ?? 'dist-qa-standalone');
const hardware = resolve(process.env.QA_HMI_HARDWARE ?? 'dist-qa-hardware');
const evidence = resolve(process.env.QA_HMI_EVIDENCE ?? 'dist/hmi-focus-evidence');
const profile = await mkdtemp(join(tmpdir(), 'aveliza-hmi-focus-'));
await mkdir(evidence, { recursive: true });

const contentTypes = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (request, response) => {
  const raw = new URL(request.url, 'http://localhost').pathname;
  const hw = raw.startsWith('/qa-hardware/');
  const root = hw ? hardware : build;
  const route = raw.slice(hw ? '/qa-hardware'.length : 0);
  const path = resolve(root, route === '/' ? 'index.html' : '.' + route);
  if (!path.startsWith(root + sep)) return response.writeHead(404).end();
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
  for (let attempt = 0; attempt < 110; attempt++) {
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
  const connector = 'http://127.0.0.1:18768/api/pesos';
  let intercepted = 0;
  let hardwareFixtureActive = false;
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
    if (message.method === 'Fetch.requestPaused') {
      const { requestId, request } = message.params;
      if (request.url === connector) intercepted++;
      if (request.url === connector && hardwareFixtureActive) {
        const now = Date.now();
        const balanzas = [[1, 'COM5', 5003], [2, 'COM3', 5005], [3, 'COM13', 5013]].map(([balanza, com, tcp]) => ({
          balanza, com, tcp, estabilidadVerificada: false, fresco: balanza !== 3,
          conexion: balanza === 3 ? 'desconectado' : 'conectado', estadoVisual: 'recibiendo', pesoActualKg: 93.2,
          ultimaLectura: new Date(now - (balanza === 2 ? 6500 : 0)).toISOString(), edadMs: balanza === 2 ? 6500 : 0,
        }));
        void cdp('Fetch.fulfillRequest', { requestId, responseCode: 200,
          responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: origin }],
          body: Buffer.from(JSON.stringify({ ok: true, modo: 'REAL_SOLO_LECTURA_LABORATORIO', balanzas })).toString('base64'),
        });
      } else {
        // Block intercepted traffic before Chrome sends anything to the connector.
        void cdp('Fetch.failRequest', { requestId, errorReason: 'Aborted' });
      }
    }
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

  const scopes = {
    hmi: '[aria-label="Mesa de pesaje QA"]',
    scales: '[aria-label="Balanzas y datos rápidos"]',
    tickets: '[aria-label="Siete posiciones de tickets QA"]',
    keyboard: '[aria-label="Teclado táctil numérico QA"]',
  };
  async function measure() {
    return evaluate((scopes) => {
      const root = document.documentElement;
      function dimensions(node) {
        if (!node) return null;
        const { x, top, bottom, width, height } = node.getBoundingClientRect();
        return Object.fromEntries(Object.entries({ x, top, bottom, width, height, scrollHeight: node.scrollHeight, clientHeight: node.clientHeight, scrollWidth: node.scrollWidth, clientWidth: node.clientWidth })
          .map(([name, value]) => [name, Math.round(value)]));
      }
      const one = (selector) => dimensions(document.querySelector(selector));
      return {
        width: innerWidth, height: innerHeight, dpr: devicePixelRatio, scrollWidth: root.scrollWidth, scrollHeight: root.scrollHeight,
        banner: one('.warehouse-t2-qa > header'), modeBar: one('.hmi-mode-bar'),
        modules: one('[aria-label="Módulos QA"]'), navigation: one('[aria-label="Vistas de Warehouse T2"]'),
        pageHeader: one('.warehouse-t2-qa > main > section > header'),
        panel: one('#warehouse-t2-weighing-view'), workspace: one(scopes.hmi), scales: one(scopes.scales),
        scaleCards: [...document.querySelectorAll(scopes.scales + ' article')].map(dimensions),
        data: one('[aria-label="Editar datos numéricos QA"]'),
        products: one('[aria-label="Comandos rápidos"]'), crates: one('[aria-label="Envases"]'),
        context: one('[aria-label="Contexto operativo QA"]'), providers: one('[aria-label="Proveedores módulos y contexto QA"]'),
        keyboard: one(scopes.keyboard), tickets: one(scopes.tickets),
        lists: [...document.querySelectorAll(scopes.tickets + ' article')].map(dimensions),
      };
    }, scopes);
  }
  const inScope = (selector, expected) => waitFor(() => evaluate(
    (selector, text) => document.querySelector(selector)?.innerText.replace(/\s+/g, ' ').includes(text), selector, expected,
  ), 'Expected ' + expected + ' in ' + selector);
  const settle = () => evaluate(async () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  async function viewport(width, height, dpr = 1) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: false });
    await settle();
  }
  async function click(label, scope = 'body', touch = false, prefix = false) {
    const point = await evaluate((label, scope, touch, prefix) => {
      const button = [...document.querySelectorAll(scope + ' button')].find(button =>
        (prefix ? button.innerText.trim().toLowerCase().startsWith(label.toLowerCase()) : button.innerText.trim().toLowerCase() === label.toLowerCase()) && button.getClientRects().length,
      );
      if (!button || button.disabled) throw new Error('Missing or disabled button: ' + label);
      if (!touch) { button.click(); return null; }
      const { left, top, width, height } = button.getBoundingClientRect();
      const point = { x: Math.round(left + width / 2), y: Math.round(top + height / 2) };
      if (!button.contains(document.elementFromPoint(point.x, point.y))) throw new Error('Touch target not accessible: ' + label);
      return point;
    }, label, scope, touch, prefix);
    if (point) {
      await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    await settle();
  }
  async function screenshot(name) {
    await settle();
    const { data } = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(join(evidence, name + '.png'), Buffer.from(data, 'base64'));
  }

  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Network.enable');
  await cdp('Fetch.enable', { patterns: [{ urlPattern: 'http://127.0.0.1:18768/*' }] });
  await viewport(1920, 1080);
  await cdp('Page.navigate', { url: origin + '/' });
  await inScope('[aria-label="Vistas de Warehouse T2"]', 'Pesaje HMI');
  await click('Pesaje HMI', '[aria-label="Vistas de Warehouse T2"]');
  await inScope(scopes.scales, 'BAL-03');
  await delay(350);

  const results = {};
  if (phase === 'baseline') {
    for (const [width, height] of [[1920, 1080], [1600, 900]]) {
      await viewport(width, height);
      await evaluate(() => {
        window.scrollTo(0, 0);
        document.querySelector('#warehouse-t2-weighing-view > div').scrollTop = 0;
      });
      results[width + 'x' + height] = await measure();
      await screenshot('antes-normal-' + width + 'x' + height);
    }
    await writeFile(join(evidence, 'mediciones-antes.json'), JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results, null, 2));
  } else {

    const focus = '[data-weighing-focus="active"]';
    const tabs = '[aria-label="Vistas de Warehouse T2"]';
    const balance = n => scopes.scales + ' article:nth-child(' + n + ')';
    const list = n => 'article[aria-label^="Lista ' + n + ':"]';
    const detail = '[aria-labelledby="warehouse-t2-ticket-detail-title"]';
    const reweigh = '[aria-labelledby="warehouse-t2-reweighing-title"]';
    const history = '[aria-labelledby="warehouse-t2-closed-history-title"]';
    const tray = '[aria-labelledby="warehouse-t2-capture-tray-title"]';
    const products = '[aria-label="Comandos rápidos"]';
    const summary = '[aria-label="Resumen descriptivo de sesión QA"]';
    const cratePicker = '[aria-label="Selección de envases QA"]';
    const shown = selector => evaluate(selector => Boolean(document.querySelector(selector)?.getClientRects().length), selector);
    const pendingCaptureCount = () => evaluate(selector => Number(document.querySelector(selector + ' dd')?.textContent), summary);
    const birds = () => evaluate(() => document.querySelector('output[aria-label^="Aves reales:"]')?.textContent);
    async function escape() {
      await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await settle();
    }
    async function assertFit(name) {
      const layout = await measure();
      results[name] = layout;
      assert.ok(layout.scrollHeight <= layout.height, name + ' vertical document scroll: ' + JSON.stringify(layout));
      assert.ok(layout.scrollWidth <= layout.width, name + ' horizontal document scroll');
      assert.equal(layout.navigation.height, 0);
      assert.equal(layout.lists.length, 7);
      assert.equal(layout.scaleCards.length, 3);
      const required = [...layout.scaleCards, ...layout.lists, layout.data, layout.products, layout.crates, layout.providers];
      if (layout.keyboard) required.push(layout.keyboard);
      for (const box of required) {
        assert.ok(box.width > 0 && box.height > 0 && box.top >= 0 && box.bottom <= layout.height && box.x >= 0 &&
          box.x + box.width <= layout.width, name + ' component out of viewport ' + JSON.stringify(box));
      }
      assert.ok(layout.lists.every(card => card.top === layout.lists[0].top));
      assert.equal(await evaluate((selectors) => selectors.every(selector => {
        const node = document.querySelector(selector);
        const { left, top, width, height } = node.getBoundingClientRect();
        return node.contains(document.elementFromPoint(left + width / 2, top + height / 2));
      }), ['.hmi-mode-bar button', ...[1, 2, 3].map(n => balance(n) + ' button'),
        ...[1, 2, 3, 4, 5, 6, 7].map(n => list(n) + ' button'), summary + ' button']), true, name + ' control clipped');
      if (layout.keyboard) assert.ok(layout.keyboard.bottom <= layout.lists[0].top);
    }

    assert.equal(await shown(focus), false);
    await click('Entrar en Modo Pesaje');
    await inScope(focus, 'Salir del Modo Pesaje');
    assert.equal(await shown(tabs), false);
    await inScope(focus, 'Sin pedidos de compra T1 disponibles.');
    await assertFit('1920x1080');
    await screenshot('modo-pesaje-1920x1080');
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await click('Envase JA', cratePicker, true, true);
    await click('M6', products, true, true);
    const original = await birds();
    await click('Editar Aves reales', scopes.scales, true);
    await click('7', scopes.keyboard, true);
    assert.equal(await birds(), original);
    assert.equal(await evaluate(selector => [...document.querySelectorAll(selector + ' article button')].every(button => button.disabled), scopes.scales), true);
    await assertFit('1920x1080-keyboard');
    await screenshot('teclado-1920x1080');
    await click('Cancelar', scopes.keyboard, true);
    assert.equal(await shown(scopes.keyboard), false);
    assert.equal(await birds(), original);
    await click('Editar Aves reales', scopes.scales, true);
    await click('8', scopes.keyboard, true);
    await click('Confirmar', scopes.keyboard, true);
    assert.equal(await shown(scopes.keyboard), false);
    assert.equal(await birds(), '8');

    await click('Editar Aves reales', scopes.scales, true);
    await escape();
    assert.equal(await shown(scopes.keyboard), false);
    assert.equal(await shown(focus), true);
    await escape();
    assert.equal(await shown(focus), false);
    assert.equal(await shown(tabs), true);
    assert.equal(await birds(), '8');
    await click('Entrar en Modo Pesaje', 'body', true);
    await click('Salir del Modo Pesaje', focus, true);
    await click('Tablero de despacho', tabs);
    assert.equal(await shown(focus), false);
    await click('Pesaje HMI', tabs);
    await click('Entrar en Modo Pesaje', 'body', true);
    assert.equal(await birds(), '8');
    assert.equal(await evalCaptureDisabled(2), true);
    async function evalCaptureDisabled(n) {
      return evaluate(selector => document.querySelector(selector + ' button').disabled, balance(n));
    }

    await click('Crear ticket', list(1), true);
    await click('Capturar', balance(1), true);
    assert.equal(await pendingCaptureCount(), 1);
    assert.equal(await evalCaptureDisabled(1), true); // same source cannot immediately recapture after scene advance
    await click('Ver detalles', list(1));
    await click('Repesar', detail);
    await click('Confirmar Repesar', reweigh);
    await inScope(detail, 'ANULADA');
    await click('Volver a listas', detail);
    await click('Continuar repesaje', focus);
    await click('Capturar', balance(2), true);
    assert.equal(await pendingCaptureCount(), 2);
    await click('Ver detalles', list(1));
    await inScope(detail, 'Reemplazada por');
    await click('Cerrar ticket', detail);
    await click('Confirmar cierre', detail);
    await inScope(list(1), 'Libre');
    await click('Historial cerrados (1)', summary, true);
    await inScope(history, 'ANULADA');
    await click('Cerrar', history);
    await click('Revisar capturas QA (2)', summary, true);
    await inScope(tray, 'REGISTROS DE SESIÓN QA');
    await click('Preparar registro QA', tray);
    await evaluate(selector => {
      const field = document.querySelector(selector + ' select');
      field.selectedIndex = 1;
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }, tray);
    await click('Confirmar registro QA', tray);
    await inScope(tray, 'Registro de prueba confirmado en memoria.');
    await click('Cerrar', tray);
    await click('Sin jabas / unidades', scopes.scales, true);
    await inScope('[aria-label="Envases"]', 'ENVASE SE');
    assert.equal(await evaluate(selector => [...document.querySelectorAll(selector + ' button')].every(button => button.disabled), cratePicker), true);
    await click('Con jabas', scopes.scales, true);
    await click('Envase JA', cratePicker, true, true);
    await click('M6', products, true, true);

    await viewport(1600, 900);
    await assertFit('1600x900');
    await screenshot('modo-pesaje-1600x900');
    await click('Editar Aves reales', scopes.scales, true);
    await click('9', scopes.keyboard, true);
    await assertFit('1600x900-keyboard');
    await click('Cancelar', scopes.keyboard, true);

    await click('Crear ticket', list(2), true);
    for (let i = 0; i < 32; i++) {
      const available = await evaluate(selector => [...document.querySelectorAll(selector + ' article button')].findIndex(button => !button.disabled) + 1, scopes.scales);
      assert.ok(available, 'No stable simulated scale for capture ' + i);
      await click('Capturar', balance(available));
    }
    await assertFit('1600x900-ticket-dense');
    assert.equal(await evaluate(selector => {
      const node = document.querySelector(selector + ' .hmi-ticket-entries');
      return node.scrollHeight > node.clientHeight;
    }, list(2)), true, 'A populated list must scroll internally');
    await screenshot('siete-listas-1600x900');
    console.log('QA functional: layout, touch editor, blocking, capture, tickets, reweigh, registration and history PASS');

    await viewport(1536, 864, 1.25);
    await assertFit('1536x864-dpr125');
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    await viewport(1920, 1080);
    hardwareFixtureActive = true;
    await cdp('Page.navigate', { url: origin + '/qa-hardware/' });
    await inScope(tabs, 'Pesaje HMI');
    await click('Pesaje HMI', tabs);
    await inScope(balance(1), 'ONLINE · ESTABILIDAD NO COMPROBADA');
    await click('Entrar en Modo Pesaje');
    await inScope(focus, 'BALANZAS REALES / SOLO LECTURA');
    await inScope(balance(2), 'OFFLINE');
    await inScope(balance(3), 'OFFLINE');
    for (const n of [1, 2, 3]) assert.equal(await evalCaptureDisabled(n), true);
    assert.ok(intercepted > 0);
    await assertFit('hw01-1920x1080');
    await screenshot('hw01-solo-lectura-1920x1080');
    hardwareFixtureActive = false;
    await inScope(balance(1), 'OFFLINE');
    assert.equal(await evaluate(selector => document.querySelector(selector + ' p').innerText, balance(1)), '—');
    for (const n of [1, 2, 3]) assert.equal(await evalCaptureDisabled(n), true);
    assert.deepEqual(errors, []);
    assert.ok(network.every(request => request.method === 'GET' && (request.url.startsWith(origin + '/') || request.url === connector)));
    await writeFile(join(evidence, 'mediciones-modo-pesaje.json'), JSON.stringify(results, null, 2));
    console.log('HW01 intercepted fixture: online, stale/offline, unplugged and all capture controls disabled PASS');
  }
} finally {
  socket?.close();
  processChrome.kill();
  server.close();
}
