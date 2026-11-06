import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SimulatorScaleProvider } from "./SimulatorScaleProvider";

const provider = new SimulatorScaleProvider();
const initial = provider.getSnapshot();
assert.deepEqual(initial.map((reading) => reading.scaleId), ["BAL-01", "BAL-02", "BAL-03"]);
assert.ok(initial.some((reading) => reading.online && reading.stable && reading.weightKg > 0), "at least one simulated scale is capturable");
provider.start(); provider.stop(); provider.start(); provider.stop();
assert.deepEqual(provider.getSnapshot(), initial, "start/stop does not advance readings");
let notifications = 0;
const unsubscribe = provider.subscribe(() => { notifications += 1; });
const captured = provider.getSnapshot().find((reading) => reading.scaleId === "BAL-01")!;
provider.advanceAfterAcceptedCapture();
const afterCapture = provider.getSnapshot();
assert.notDeepEqual(afterCapture, initial, "an accepted capture advances the complete scene");
assert.ok(afterCapture.some((reading) => reading.online && reading.stable && reading.weightKg > 0), "every scene retains an available scale");
assert.equal(captured.weightKg, initial[0].weightKg, "the captured snapshot remains immutable");
assert.equal(notifications, 1);
let hasOffline = initial.some((reading) => !reading.online);
let hasUnstable = initial.some((reading) => reading.online && !reading.stable);
for (let capture = 0; capture < 20; capture += 1) {
  provider.advanceAfterAcceptedCapture();
  const scene = provider.getSnapshot();
  assert.ok(scene.some((reading) => reading.online && reading.stable && reading.weightKg > 0), `scene ${capture} retains an available scale`);
  hasOffline ||= scene.some((reading) => !reading.online);
  hasUnstable ||= scene.some((reading) => reading.online && !reading.stable);
}
assert.ok(hasOffline, "the scene sequence includes offline readings");
assert.ok(hasUnstable, "the scene sequence includes unstable readings");
unsubscribe(); provider.advanceAfterAcceptedCapture(); assert.equal(notifications, 21, "unsubscribe detaches listener");
const source = readFileSync(new URL("./SimulatorScaleProvider.ts", import.meta.url), "utf8");
assert.doesNotMatch(source, /setInterval|setTimeout/, "the simulator has no autonomous timer");
console.log("warehouseT2 scale simulator QA: PASS");
