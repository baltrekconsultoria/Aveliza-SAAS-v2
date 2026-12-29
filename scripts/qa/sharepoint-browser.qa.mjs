import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile, mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const fakeProject = "https://qa-auth.example.test";
const contentTypes = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const fixtureDir = resolve("dist-qa-sharepoint");
const liveDir = resolve("dist-qa-sharepoint-live");
const restrictedDir = process.argv.includes("--restricted") ? resolve("dist-qa-sharepoint-restricted") : null;
const integrated = process.env.QA_INTEGRATED_SMOKE_URL;
if (integrated) assert.match(integrated, /^http:\/\/127\.0\.0\.1:\d+$/);
const evidence = resolve("evidence-qa-sharepoint");
await mkdir(evidence, { recursive: true });

function serve(directory) {
  const server = createServer((req, res) => {
    const route = new URL(req.url, "http://localhost").pathname;
    const asset = route.startsWith("/qa-sharepoint/assets/") ? route.slice("/qa-sharepoint".length) : route;
    const path = resolve(directory, "." + (asset.endsWith("/") ? asset + "index.html" : asset));
    if (!path.startsWith(directory + sep)) return res.writeHead(404).end();
    // Only read files in this local, unauthenticated test fixture server.
    readFile(path).then(
      (body) => res.writeHead(200, { "Content-Type": contentTypes[extname(path)] || "application/octet-stream", "Cache-Control": "no-store" }).end(body),
      () => res.writeHead(404).end(),
    );
  });
  return new Promise((accept) => server.listen(0, "127.0.0.1", () => accept(server)));
}

async function eventually(action) {
  let lastError;
  for (let attempt = 0; attempt < 120; attempt++) {
    try { const result = await action(); if (result) return result; } catch (error) { lastError = error; }
    await delay(75);
  }
  throw lastError ?? new Error("Expected browser state was never reached");
}

const [fixtures, live] = await Promise.all([serve(fixtureDir), serve(liveDir)]);
const restricted = restrictedDir ? await serve(restrictedDir) : null;
const origin = (server) => "http://127.0.0.1:" + server.address().port;
const fixtureUrl = origin(fixtures) + "/qa-sharepoint/";
const liveUrl = origin(live) + "/qa-sharepoint/";
const localOrigins = [origin(fixtures), origin(live), restricted && origin(restricted), integrated];
const profile = await mkdtemp(join(tmpdir(), "aveliza-sharepoint-qa-"));
const chrome = process.env.QA_CHROME_PATH || join(process.env.ProgramFiles, "Google", "Chrome", "Application", "chrome.exe");
const child = spawn(chrome, [
  "--headless=new", "--disable-background-networking", "--no-first-run", "--disable-sync",
  "--remote-debugging-port=0", "--user-data-dir=" + profile,
  "--host-resolver-rules=MAP qa-auth.example.test ~NOTFOUND", "about:blank",
], { stdio: "ignore", windowsHide: true });
let spawnError;
child.on("error", (error) => { spawnError = error; });

let socket;
try {
  const debugPort = await eventually(async () => {
    if (spawnError) throw spawnError;
    return (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split(/\r?\n/)[0];
  });
  const pages = await (await fetch("http://127.0.0.1:" + debugPort + "/json/list", { signal: AbortSignal.timeout(10_000) })).json();
  socket = new WebSocket(pages.find((page) => page.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
    AbortSignal.timeout(10_000).addEventListener("abort", () => reject(new Error("Opening the browser control socket timed out.")), { once: true });
  });
  let nextId = 0;
  const pending = new Map();
  const requests = [];
  const errors = [];
  const mockFailures = [];
  let liveStatus = 504;
  let liveCoverage = "complete";
  let profileStatus = "active";
  let identity = "qa-test-only";
  let deferRead = false;
  let pausedRead;
  const reads = [];
  const loginAttempts = [];
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const task = pending.get(message.id);
      if (!task) return;
      pending.delete(message.id);
      clearTimeout(task.timer);
      if (message.error) task.reject(new Error(message.error.message));
      else task.resolve(message.result);
    }
    if (message.method === "Network.requestWillBeSent") requests.push(message.params.request);
    if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails);
    if (message.method === "Fetch.requestPaused") void fulfill(message.params).catch((error) => mockFailures.push(error));
  });

  function cdp(method, params = {}) {
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error("Browser command timed out: " + method));
      }, 15_000);
      pending.set(id, { resolve, reject, timer });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async function browser(fn, ...args) {
    const result = await cdp("Runtime.evaluate", {
      expression: "(" + fn.toString() + ")(..." + JSON.stringify(args) + ")",
      returnByValue: true, awaitPromise: true,
    });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  }
  async function click(prefix) {
    await browser((text) => {
      const button = [...document.querySelectorAll("button")].find((entry) => entry.textContent.trim().startsWith(text));
      if (!button || button.disabled) throw new Error("Button unavailable: " + text);
      button.click();
    }, prefix);
  }
  const content = () => browser(() => document.body.innerText);
  async function waitText(value) {
    try {
      await eventually(async () => (await content()).includes(value));
    } catch {
      if (mockFailures.length) throw mockFailures[0];
      throw new Error("Expected text " + value + ". Browser showed: " + await content());
    }
  }
  const waitLoginReady = () => eventually(() => browser(() =>
    !document.querySelector(".login form button")?.disabled && !!document.querySelector(".login form")));
  async function input(selector, value) {
    await browser((field, text) => {
      const entry = document.querySelector(field);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(entry, text);
      entry.dispatchEvent(new Event("input", { bubbles: true }));
    }, selector, value);
  }
  const quantity = '[aria-label="Cantidad Confirmado"]';
  async function values(row) {
    return browser((selector) => [...document.querySelectorAll(".line-card " + selector + " td")].slice(0, 6).map((cell) => cell.textContent), row);
  }
  async function screenshot(name, width, height) {
    await cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    await browser(async () => {
      window.scrollTo(0, 0);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    assert.equal(await browser(() => document.documentElement.scrollWidth <= innerWidth), true);
    const { data } = await cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    const file = join(evidence, name + ".png");
    await writeFile(file, Buffer.from(data, "base64"));
    assert.equal(await browser(() => innerWidth), width);
    assert.equal(await browser(() => innerHeight), height);
  }

  const header = (request, name) => Object.entries(request.headers).find(([key]) => key.toLowerCase() === name)?.[1];
  const mockToken = (id) => "signed-test-auth-" + id;
  async function fulfill({ requestId, request }, released = false) {
    const url = new URL(request.url);
    if (localOrigins.includes(url.origin)) return cdp("Fetch.continueRequest", { requestId });
    if (url.origin !== fakeProject) {
      await cdp("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" });
      throw new Error("Unexpected network origin " + url.origin);
    }
    assert.equal(url.origin, fakeProject);
    const cors = {
      "access-control-allow-origin": origin(live),
      "access-control-allow-headers": header(request, "access-control-request-headers") ?? "authorization,apikey",
      "access-control-allow-methods": "GET,POST,OPTIONS",
      "content-type": "application/json",
      "cache-control": "no-store",
    };
    let status = 200;
    let body;
    if (request.method === "OPTIONS") {
      status = 204;
    } else if (url.pathname === "/auth/v1/token") {
      assert.equal(request.method, "POST");
      assert.equal(url.searchParams.get("grant_type"), "password");
      const fields = JSON.parse(request.postData);
      loginAttempts.push(fields.email);
      if (fields.password === "wrong-test-password") {
        status = 400;
        body = { code: "invalid_credentials", msg: "private-upstream-diagnostic" };
      } else {
        assert.equal(fields.password, "test-only-password");
        assert.ok(fields.email.endsWith("@qa.example.test"));
        identity = fields.email.split("@")[0];
        body = { access_token: mockToken(identity), refresh_token: "mock-refresh", token_type: "bearer",
          expires_in: 600, user: { id: identity, role: "authenticated", aud: "authenticated" } };
      }
    } else if (url.pathname === "/auth/v1/logout") {
      assert.equal(request.method, "POST");
      assert.equal(url.searchParams.get("scope"), "local");
      status = 204;
    } else if (url.pathname === "/rest/v1/profiles") {
      assert.equal(request.method, "GET");
      assert.equal(url.searchParams.get("id"), "eq." + identity);
      assert.equal(header(request, "authorization"), "Bearer " + mockToken(identity));
      body = profileStatus === "missing" ? [] : [{
        id: identity, display_name: "Perfil de prueba", is_active: profileStatus !== "inactive",
        role: profileStatus === "viewer" ? "qa_viewer" : "administrator",
      }];
    } else {
      assert.equal(url.pathname, "/functions/v1/warehouse-t2-sharepoint-qa-read");
      assert.equal(request.method, "GET");
      assert.equal(url.search, "");
      assert.equal(request.postData, undefined);
      assert.equal(header(request, "apikey"), "sb_publishable_synthetic_only");
      if (!released) {
        assert.equal(header(request, "authorization"), "Bearer " + mockToken(identity));
        reads.push(request);
        if (deferRead) {
          pausedRead = { requestId, request };
          return;
        }
      }
      const label = header(request, "authorization") === "Bearer " + mockToken("qa-second")
        ? "Pedido de segunda identidad simulada" : "Pedido de endpoint simulado";
      status = liveStatus;
      body = status === 200 ? { snapshot: {
        source: "sharepoint", coverage: liveCoverage, queriedAt: new Date().toISOString(),
        diagnostics: liveCoverage === "partial" ? [{
          code: "pilot_detail_limit", headerId: "157", message: "Lectura parcial. Límite de líneas del piloto.",
        }] : [],
        orders: [{ externalId: "157", displayLabel: label, customerName: "Cliente de prueba", salesStatus: "Confirmado", lines: [{
          externalLineId: "201", displayLabel: label, customerName: "Cliente de prueba",
          productName: "Producto corregible", birdType: null, supplierName: null, unit: "UND",
          quantity: 18, femaleQuantity: 0, maleQuantity: null, presaleQuantity: 7,
          presaleFemaleQuantity: null, presaleMaleQuantity: 3,
        }, {
          externalLineId: "202", displayLabel: label, customerName: "Cliente de prueba",
          productName: "Producto de prueba", birdType: null, supplierName: null, unit: "UND",
          quantity: null, femaleQuantity: 0, maleQuantity: null, presaleQuantity: 7,
          presaleFemaleQuantity: null, presaleMaleQuantity: null, invalidFields: { cantidad: '"0"' },
        }] }],
      } } : {
        code: status === 504 ? "timeout" : status === 502 ? "graph_projection_violation" : "forbidden",
        internal: "private-upstream-diagnostic",
      };
    }
    await cdp("Fetch.fulfillRequest", {
      requestId, responseCode: status,
      responseHeaders: Object.entries(cors).map(([name, value]) => ({ name, value })),
      ...(body && { body: Buffer.from(JSON.stringify(body)).toString("base64") }),
    });
  }

  await cdp("Page.enable");
  await cdp("Runtime.enable");
  await cdp("Network.enable");
  await cdp("Fetch.enable", { patterns: [{ urlPattern: "http://*" }, { urlPattern: "https://*" }] });
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await cdp("Page.navigate", { url: fixtureUrl });
  await waitText("Fixture QA");
  await screenshot("1920x1080-consulta", 1920, 1080);
  const original = ["18", "0", "null", "7", "null", "3"];
  assert.deepEqual(await values("tbody tr:first-child"), original);
  await click("Editar");
  await input(quantity, "incorrecto");
  await click("Guardar corrección QA");
  await waitText("Ingresa números finitos");
  await input(quantity, "26,5");
  await click("Diagnósticos");
  await waitText("Diagnósticos de asociaciones");
  await click("Pedidos");
  assert.equal(await browser((selector) => document.querySelector(selector).value, quantity), "26,5");
  await click("Guardar corrección QA");
  await waitText("CORRECCIÓN SIMULADA");
  assert.deepEqual(await values("tbody tr:first-child"), original);
  assert.deepEqual(await values(".comparison"), ["26.5", "0", "null", "7", "null", "3"]);
  await screenshot("1600x900-comparacion", 1600, 900);
  const { targetId: anotherTab } = await cdp("Target.createTarget", { url: "about:blank" });
  await cdp("Target.activateTarget", { targetId: anotherTab });
  await cdp("Target.activateTarget", { targetId: pages.find((page) => page.type === "page").id });
  await cdp("Target.closeTarget", { targetId: anotherTab });
  assert.deepEqual(await values(".comparison"), ["26.5", "0", "null", "7", "null", "3"]);
  await click("Diagnósticos");
  await click("Pedidos");
  assert.deepEqual(await values(".comparison"), ["26.5", "0", "null", "7", "null", "3"]);
  await click("Editar");
  await input(quantity, "99");
  await click("Cancelar");
  assert.deepEqual(await values(".comparison"), ["26.5", "0", "null", "7", "null", "3"]);
  await click("Restaurar original");
  assert.deepEqual(await values(".comparison"), []);
  await click("PV QA Title duplicado");
  await waitText("Sin asociación acreditada");
  assert.deepEqual(await values("tbody tr:first-child"), []);
  await click("PV QA Confirmado");
  await click("Editar");
  await input(quantity, "0");
  await click("Guardar corrección QA");
  await waitText("CORRECCIÓN SIMULADA");
  assert.deepEqual(await browser(async () => [localStorage.length, sessionStorage.length, (await indexedDB.databases()).length, document.cookie]), [0, 0, 0, ""]);
  assert.ok(requests.every((request) => request.method === "GET" && request.url.startsWith(origin(fixtures))));
  await cdp("Page.reload", { ignoreCache: true });
  await eventually(async () => (await content()).includes("Fixture QA") && !(await content()).includes("CORRECCIÓN SIMULADA"));
  assert.deepEqual(await values("tbody tr:first-child"), original);
  console.log("Fixture browser: edit, validation, tab state, cancel, restore, reload, original, no writes or storage PASS");

  async function login(id = "qa-first", password = "test-only-password") {
    await waitLoginReady();
    await input('input[type="email"]', id + "@qa.example.test");
    await input('input[type="password"]', password);
    await click("Iniciar sesión");
  }
  async function assertCleanStorage() {
    assert.deepEqual(await browser(async () => [
      localStorage.length, sessionStorage.length, (await indexedDB.databases()).length,
      document.cookie, (await caches.keys()).length, (await navigator.serviceWorker.getRegistrations()).length,
    ]), [0, 0, 0, "", 0, 0]);
  }
  async function assertLogin() {
    await waitText("Sesión requerida");
    const page = await content();
    assert.doesNotMatch(page, /Fixture QA|SharePoint real|Pedido de endpoint|CORRECCIÓN SIMULADA|private-upstream-diagnostic|signed-test-auth|test-only-password/);
    assert.equal(await browser(() => document.querySelector(".workspace") === null), true);
  }

  await cdp("Page.navigate", { url: liveUrl });
  await assertLogin();
  assert.equal(loginAttempts.length, 0);
  assert.equal(reads.length, 0);
  await screenshot("1920x1080-login", 1920, 1080);
  await screenshot("1600x900-login", 1600, 900);

  await login("qa-first", "wrong-test-password");
  await waitText("No se pudo iniciar sesión");
  await assertLogin();
  assert.equal(await browser(() => document.querySelector('input[type="password"]').value), "");
  for (const status of ["missing", "inactive", "viewer"]) {
    profileStatus = status;
    await login();
    await waitText("Se requiere un perfil de administrador activo");
    await assertLogin();
  }
  assert.equal(reads.length, 0);

  profileStatus = "active";
  await login();
  await waitText("Consultar pedidos autorizados");
  assert.equal(reads.length, 0);
  await click("Consultar pedidos autorizados");
  await waitText("superó el tiempo de espera");
  assert.doesNotMatch(await content(), /SharePoint real|private-upstream-diagnostic/);

  liveStatus = 403;
  await click("Consultar pedidos autorizados");
  await waitText("El servidor denegó el acceso");
  await assertLogin();
  await screenshot("1600x900-403-simulado", 1600, 900);
  liveStatus = 401;
  await login();
  await waitText("Consultar pedidos autorizados");
  await click("Consultar pedidos autorizados");
  await waitText("La sesión no está autorizada o ha vencido");
  await assertLogin();

  liveStatus = 200;
  await login();
  await waitText("Consultar pedidos autorizados");
  await click("Consultar pedidos autorizados");
  await waitText("Pedido de endpoint simulado");
  await waitText('Inválido · "0"');
  await waitText("Completa dentro del alcance");
  assert.deepEqual(await browser(() => [...document.querySelectorAll(".line-actions button")].map(button => button.disabled)), [false, true]);
  assert.ok((await content()).includes("Autorizado por el servidor"));
  await screenshot("1920x1080-lectura-simulada", 1920, 1080);
  const requestCount = requests.length;
  await click("Editar");
  await input(quantity, "26,5");
  await click("Guardar corrección QA");
  await waitText("CORRECCIÓN SIMULADA");
  assert.deepEqual(await values(".comparison"), ["26.5", "0", "null", "7", "null", "3"]);
  await screenshot("1600x900-correccion-simulada", 1600, 900);
  await assertCleanStorage();
  assert.equal(requests.length, requestCount, "Editing must not send network traffic");

  liveCoverage = "partial";
  await click("Volver a consultar");
  await waitText("Lectura parcial");
  assert.doesNotMatch(await content(), /Completa dentro del alcance|CORRECCIÓN SIMULADA/);
  await click("Diagnósticos");
  await waitText("pilot_detail_limit");
  assert.doesNotMatch(await content(), /Completa dentro del alcance/);

  liveStatus = 502;
  await click("Volver a consultar");
  await waitText("Graph devolvió campos fuera de la proyección autorizada");
  assert.doesNotMatch(await content(), /Pedido de endpoint simulado|private-upstream-diagnostic|Completa dentro del alcance/);
  assert.equal(await browser(() => document.querySelector(".workspace") === null), true);

  liveStatus = 200;
  liveCoverage = "complete";
  await cdp("Page.reload", { ignoreCache: true });
  await assertLogin();
  await login();
  await waitText("Consultar pedidos autorizados");
  await click("Consultar pedidos autorizados");
  await waitText("Pedido de endpoint simulado");
  assert.deepEqual(await values(".comparison"), []);

  // Cross expiry while the document stays mounted. A new query must be rejected locally.
  const readCount = reads.length;
  await browser(() => {
    const now = Date.now.bind(Date);
    Date.now = () => now() + 610_000;
  });
  await click("Volver a consultar");
  await waitText("La sesión ha vencido");
  assert.equal(reads.length, readCount);
  await assertLogin();
  await cdp("Page.reload", { ignoreCache: true });

  // Keep a first identity's response in flight while signing in as a second identity.
  await login();
  await waitText("Consultar pedidos autorizados");
  deferRead = true;
  await click("Consultar pedidos autorizados");
  await eventually(() => pausedRead);
  await click("Cerrar sesión");
  await assertLogin();
  deferRead = false;
  await login("qa-second");
  await waitText("Consultar pedidos autorizados");
  await click("Consultar pedidos autorizados");
  await waitText("Pedido de segunda identidad simulada");
  await fulfill(pausedRead, true).catch((error) => assert.match(error.message, /Invalid InterceptionId|Invalid state/i));
  assert.doesNotMatch(await content(), /Pedido de endpoint simulado|CORRECCIÓN SIMULADA/);
  await click("Cerrar sesión");
  await assertLogin();
  await assertCleanStorage();
  assert.ok(reads.every((request) => request.method === "GET" && !request.postData));
  if (restricted) {
    const readCount = reads.length;
    const loginCount = loginAttempts.length;
    await cdp("Page.navigate", { url: origin(restricted) + "/qa-sharepoint/" });
    await waitText("El acceso SharePoint requiere la configuración");
    await assertLogin();
    assert.equal(await browser(() => document.querySelector("form") === null), true);
    assert.equal(await browser(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]').content), "connect-src 'none'");
    assert.equal(loginAttempts.length, loginCount);
    assert.equal(reads.length, readCount);
    await screenshot("1600x900-configuracion-ausente", 1600, 900);
  }
  if (integrated) {
    await cdp("Page.navigate", { url: integrated + "/" });
    await waitText("DATOS SINTÉTICOS / QA");
    await waitText("Tablero de despacho");
    await screenshot("1920x1080-r7-funcional", 1920, 1080);
    await screenshot("1600x900-r7-funcional", 1600, 900);
    await cdp("Page.navigate", { url: integrated + "/qa-hardware/" });
    await waitText("HW01 · SOLO LECTURA");
    await click("Pesaje HMI");
    await waitText("OFFLINE");
    assert.deepEqual(await browser(() => [...document.querySelectorAll("button")]
      .filter(button => button.textContent.trim() === "Capturar").map(button => button.disabled)), [true, true, true]);
    await screenshot("1920x1080-hw01-solo-lectura", 1920, 1080);
    await screenshot("1600x900-hw01-solo-lectura", 1600, 900);
    await cdp("Page.navigate", { url: integrated + "/qa-sharepoint/" });
    await assertLogin();
    assert.equal(await browser(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]').content), "connect-src " + fakeProject);
    console.log("Integrated browser: synthetic dispatch, HW01 offline with capture disabled, and protected SharePoint entry PASS");
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(mockFailures, []);
  console.log("Live browser with intercepted Auth and Edge: invalid login, profile gates, 401/403/504, honest partial coverage, projection rejection, expiry, logout, identity change, reload, no storage or correction traffic PASS");
} finally {
  socket?.close();
  child.kill();
  fixtures.close();
  live.close();
  restricted?.close();
}
