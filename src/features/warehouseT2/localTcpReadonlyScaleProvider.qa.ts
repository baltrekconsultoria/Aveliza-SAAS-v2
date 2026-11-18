import assert from "node:assert/strict";
import { LOCAL_TCP_WEIGHTS_URL, LocalTcpReadonlyScaleProvider, mapLocalTcpPayload } from "./LocalTcpReadonlyScaleProvider";

const now = Date.parse("2026-11-18T20:30:00.000Z");
const readings = (overrides: Record<string, unknown> = {}) => ({
  ok: true,
  modo: "REAL_SOLO_LECTURA_LABORATORIO",
  balanzas: [
    { balanza: 1, com: "COM5", tcp: 5003, pesoActualKg: 49.9, fresco: true, conexion: "conectado", estadoVisual: "recibiendo", estabilidadVerificada: false, ultimaLectura: new Date(now - 500).toISOString(), edadMs: 500 },
    { balanza: 2, com: "COM3", tcp: 5005, pesoActualKg: 45.0, fresco: true, conexion: "conectado", estadoVisual: "recibiendo", estabilidadVerificada: false, ultimaLectura: new Date(now - 500).toISOString(), edadMs: 500 },
    { balanza: 3, com: "COM13", tcp: 5013, pesoActualKg: 20.0, fresco: true, conexion: "conectado", estadoVisual: "recibiendo", estabilidadVerificada: false, ultimaLectura: new Date(now - 500).toISOString(), edadMs: 500 },
  ],
  ...overrides,
});
const ok = mapLocalTcpPayload(readings(), now);
assert.deepEqual(ok.map(x => x.weightKg), [49.9, 45, 20]);
assert.deepEqual(ok.map(x => x.scaleId), ["BAL-01", "BAL-02", "BAL-03"]);
assert(ok.every(x => x.online && !x.stable && x.source === "hardware"));
assert.equal(LOCAL_TCP_WEIGHTS_URL, "http://127.0.0.1:18768/api/pesos");
for (const bad of [null, {}, readings({ modo: "SIMULADO" }), readings({ balanzas: [] }),
  readings({ balanzas: [readings().balanzas[0], readings().balanzas[0], readings().balanzas[2]] }),
  readings({ balanzas: readings().balanzas.map((x, i) => i === 1 ? { ...x, tcp: 9999 } : x) }),
  readings({ balanzas: readings().balanzas.map((x, i) => i === 0 ? { ...x, estabilidadVerificada: true } : x) })]) {
  assert(mapLocalTcpPayload(bad, now).every(x => !x.online && !x.stable));
}
assert.equal(mapLocalTcpPayload(readings({ balanzas: readings().balanzas.map((x, i) => i === 0 ? { ...x, ultimaLectura: new Date(now - 10000).toISOString() } : x) }), now)[0].online, false);
assert.equal(mapLocalTcpPayload(readings({ balanzas: readings().balanzas.map((x, i) => i === 0 ? { ...x, pesoActualKg: "49.9" } : x) }), now)[0].online, false);
assert.equal(mapLocalTcpPayload(readings({ balanzas: readings().balanzas.map((x, i) => i === 0 ? { ...x, fresco: false, conexion: "desconectado", pesoActualKg: null } : x) }), now)[0].online, false);
assert(mapLocalTcpPayload(readings(), now + 20_000).every(x => !x.online));
const provider = new LocalTcpReadonlyScaleProvider();
assert.equal(provider.getSnapshot().length, 3);
assert(provider.getSnapshot().every(x => !x.online && !x.stable));
let calls = 0;
const unsub = provider.subscribe(() => calls++);
provider.stop();
unsub();
assert(calls >= 1);
console.log("HW01 contract, identity, stale, offline, capture-safe PASS");
