import assert from "node:assert/strict";
import type { ScaleReading } from "./types";
import {
  emptyHardwareQaTrialState, advanceTrialState, checkTrialObservation,
  acknowledgeTrialState, attemptHardwareQaTrial, QA_MAX_SPREAD_KG,
} from "./hardwareQaTrial";

const base = Date.parse("2026-11-18T21:00:00.000Z");
const reading = (ms: number, weightKg: number, extra: Partial<ScaleReading> = {}): ScaleReading => ({
  scaleId: "BAL-01", weightKg, stable: false, online: true,
  source: "hardware", capturedAt: new Date(ms).toISOString(), unit: "kg", ...extra,
});
const sequence = (values: number[]) => values.map((w, i) => reading(base + i * 1000, w));
let state = emptyHardwareQaTrialState();
for (const sample of sequence([25,25,25.1,25,25.1,25])) {
  state = advanceTrialState(state, sample, Date.parse(sample.capturedAt)+100);
}
let visible = state.samples.at(-1)!;
let observation = checkTrialObservation(state, visible, base+5_300);
assert(observation.ready, "6 consistent samples across 5 s yield QA observation");
assert.equal(visible.stable, false, "not a physical ST assertion");
assert.equal(state.acknowledgedWeightKg, null);
assert.equal(attemptHardwareQaTrial(state,visible,visible,base+5_300).ok,false,"visual confirmation required");

state = acknowledgeTrialState(state, visible,base+5_300);
let result = attemptHardwareQaTrial(state,visible,visible,base+5_300);
assert(result.ok, "visual check + same current sample permits dry-run");
if (result.ok === false) throw Error(result.error);
assert.equal(result.receipt.weightKg,25);
assert.equal(result.receipt.status,"ENSAYO_NO_OPERATIVO");
assert.equal(result.receipt.checkedVisually,true);
assert(result.receipt.observedSpreadKg <= QA_MAX_SPREAD_KG + 1e-9);
state = result.next;
assert.equal(attemptHardwareQaTrial(state,visible,visible,base+5_300).ok,false,"duplicate immediately blocked");
assert.equal(attemptHardwareQaTrial(state,visible,reading(base+5_500,25),base+5_300).ok,false,"changed timestamp is rejected");
assert.equal(attemptHardwareQaTrial(state,visible,reading(base+5_000,25.5),base+5_300).ok,false,"changed weight rejected");

for (let i=0;i<2;i++) {
  const zero = reading(base+6_000+i*1000,0);
  state=advanceTrialState(state,zero,base+6_200+i*1000);
  const unchanged = advanceTrialState(state,zero,base+6_300+i*1000);
  assert.equal(unchanged,state,"repeated zero sample cannot rearm");
  assert(state.blockedUntilUnload,"zero must be repeated three distinct times");
}
state=advanceTrialState(state,reading(base+8_000,0),base+8_200);
assert.equal(state.blockedUntilUnload,false,"three distinct zero readings rearm");
assert.equal(state.consecutiveZero,3);

let noisy=emptyHardwareQaTrialState();
for(const sample of sequence([22,22,22.4,22.5,22.4,22.5])) {
  noisy=advanceTrialState(noisy,sample,Date.parse(sample.capturedAt)+100);
}
assert.equal(checkTrialObservation(noisy,noisy.samples.at(-1),base+5_100).ready,false,"load change resets window");

let offline=advanceTrialState(emptyHardwareQaTrialState(),reading(base,25,{online:false}),base+100);
assert.equal(checkTrialObservation(offline,reading(base,25,{online:false}),base+100).ready,false);
assert.equal(checkTrialObservation(emptyHardwareQaTrialState(),reading(base,25),base+7_000).ready,false,"stale never passes");
const before=advanceTrialState(emptyHardwareQaTrialState(),reading(base,25),base+100);
const replay=advanceTrialState(before,reading(base,25),base+100);
assert.equal(replay,before,"same-timestamp poll cannot fake multiple observations");
const newer=advanceTrialState(before,reading(base-1000,25),base+100);
assert.equal(newer,before,"older sample ignored");
const reset=advanceTrialState(state,reading(base+9_000,25,{online:false}),base+9_100);
assert.equal(reset.blockedUntilUnload,false,"offline clears windows but does not itself release load lock");
let blocked=emptyHardwareQaTrialState();
blocked={...blocked,blockedUntilUnload:true};
blocked=advanceTrialState(blocked,reading(base,25,{online:false}),base+100);
assert(blocked.blockedUntilUnload,"disconnect never rearms a captured load");
assert.equal(state.samples.length,0,"zero unload clears observation");
assert.equal(result.receipt.measuredAt,visible.capturedAt);
console.log("F2-HW-02 supervised QA trial: repeat, stale, tamper, movement, operator check, zero-rearm PASS");
