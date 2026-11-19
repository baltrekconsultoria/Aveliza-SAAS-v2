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
const origin = (server) => "http://127.0.0.1:" + server.address().port;
const fixtureUrl = origin(fixtures) + "/qa-sharepoint/";
const liveUrl = origin(live) + "/qa-sharepoint/";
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
  const pages = await (await fetch("http://127.0.0.1:" + debugPort + "/json/list")).json();
  socket = new WebSocket(pages.find((page) => page.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  let nextId = 0;
  const pending = new Map();
  const requests = [];
  const errors = [];
  const mockFailures = [];
  let liveStatus = 504;
  const authRequests = [];
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const task = pending.get(message.id);
      if (!task) return;
      pending.delete(message.id);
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
      pending.set(id, { resolve, reject });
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
  const waitText = (value) => eventually(async () => (await content()).includes(value));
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

  async function fulfill({ requestId, request }) {
    const url = new URL(request.url);
    assert.equal(url.origin, fakeProject);
    const cors = {
      "access-control-allow-origin": origin(live),
      "access-control-allow-headers": "authorization,apikey,content-type,x-client-info,x-supabase-api-version",
      "access-control-allow-methods": "GET,POST,OPTIONS",
      "content-type": "application/json",
      "cache-control": "no-store",
    };
    let status = 200;
    let body;
    if (request.method === "OPTIONS") {
      status = 204;
    } else if (url.pathname === "/auth/v1/token") {
      authRequests.push(request);
      assert.equal(request.method, "POST");
      body = { access_token: "signed-test-auth", refresh_token: "mock-refresh", token_type: "bearer",
        expires_in: 600, user: { id: "qa-test-only", role: "authenticated", aud: "authenticated" } };
    } else if (url.pathname === "/auth/v1/logout") {
      status = 204;
    } else {
      assert.equal(url.pathname, "/functions/v1/warehouse-t2-sharepoint-qa-read");
      authRequests.push(request);
      assert.equal(request.method, "GET");
      assert.equal(Object.entries(request.headers).find(([key]) => key.toLowerCase() === "authorization")?.[1], "Bearer signed-test-auth");
      status = liveStatus;
      body = status === 200 ? { snapshot: {
        source: "sharepoint", coverage: "complete", queriedAt: new Date().toISOString(), diagnostics: [],
        orders: [{ externalId: "157", displayLabel: "Pedido de endpoint simulado", customerName: "Cliente de prueba", salesStatus: "Confirmado", lines: [{
          externalLineId: "201", displayLabel: "Pedido de endpoint simulado", customerName: "Cliente de prueba",
          productName: "Producto de prueba", birdType: null, supplierName: null, unit: "UND",
          quantity: null, femaleQuantity: 0, maleQuantity: null, presaleQuantity: 7,
          presaleFemaleQuantity: null, presaleMaleQuantity: null, invalidFields: { cantidad: '"0"' },
        }] }],
      } } : { code: status === 504 ? "timeout" : "forbidden" };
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
  await cdp("Fetch.enable", { patterns: [{ urlPattern: fakeProject + "/*" }] });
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

  await cdp("Page.navigate", { url: liveUrl });
  await waitText("Sesión requerida");
  assert.equal(authRequests.length, 0);
  assert.ok(!(await content()).includes("Fixture QA"));
  await input('input[type="email"]', "example@qa.example.test");
  await input('input[type="password"]', "test-only-password");
  await click("Iniciar sesión");
  await waitText("Consultar pedidos autorizados");
  assert.equal(authRequests.length, 1);
  await click("Consultar pedidos autorizados");
  await waitText("superó el tiempo de espera");
  assert.ok(!(await content()).includes("SharePoint real"));
  liveStatus = 403;
  await click("Consultar pedidos autorizados");
  await waitText("Acceso denegado");
  assert.ok(!(await content()).includes("SharePoint real"));
  liveStatus = 200;
  await click("Consultar pedidos autorizados");
  await waitText("Pedido de endpoint simulado");
  await waitText('Inválido · "0"');
  assert.equal(await browser(() => document.querySelector(".line-actions button").disabled), true);
  assert.ok((await content()).includes("Autorizado por el servidor"));
  assert.deepEqual(await browser(async () => [localStorage.length, sessionStorage.length, (await indexedDB.databases()).length, document.cookie]), [0, 0, 0, ""]);
  await click("Cerrar sesión");
  await waitText("Sesión requerida");
  assert.ok(!(await content()).includes("Pedido de endpoint simulado"));
  assert.deepEqual(errors, []);
  assert.deepEqual(mockFailures, []);
  console.log("Live browser with intercepted Auth and Edge: anonymous gate, 504, 403, 200, sign-out and zero storage PASS");
} finally {
  socket?.close();
  child.kill();
  fixtures.close();
  live.close();
}
