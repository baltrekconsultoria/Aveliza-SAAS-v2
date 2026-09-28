import assert from "node:assert/strict";
import { SimulatorScaleProvider } from "./SimulatorScaleProvider";

const provider = new SimulatorScaleProvider(0);
const initial = provider.getSnapshot();

assert.deepEqual(initial.map((reading) => reading.scaleId), ["BAL-01", "BAL-02", "BAL-03"]);
assert.ok(initial.every((reading) => reading.unit === "kg" && reading.source === "simulator" && Number.isFinite(Date.parse(reading.capturedAt))));
assert.deepEqual(initial.map((reading) => [reading.weightKg, reading.online, reading.stable]), [[24.8, true, true], [26.9, true, false], [0, false, true]]);

let notifications = 0;
let lastSnapshot = initial;
const unsubscribe = provider.subscribe((snapshot) => { notifications += 1; lastSnapshot = snapshot; });
provider.step();
assert.equal(notifications, 1);
assert.deepEqual(lastSnapshot.map((reading) => [reading.weightKg, reading.online, reading.stable]), [[25.1, true, false], [26.9, true, true], [18.4, true, false]]);

unsubscribe();
provider.step();
assert.equal(notifications, 1, "unsubscribed listeners must not receive updates");

const timerProvider = new SimulatorScaleProvider(5);
timerProvider.start();
timerProvider.stop();
await new Promise((resolve) => setTimeout(resolve, 20));
assert.deepEqual(timerProvider.getSnapshot().map((reading) => [reading.weightKg, reading.online, reading.stable]), [[24.8, true, true], [26.9, true, false], [0, false, true]], "stop clears the scheduled simulator advance");

console.log("warehouseT2 scale simulator QA: PASS");
