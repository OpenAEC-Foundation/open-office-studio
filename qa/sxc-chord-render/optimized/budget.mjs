/** One absolute clock shared by checkout/deps/build/browser/cleanup; never reset. */
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
export function validateClock(clock, expected = {}) {
  assert.equal(clock.schema, "chord380-absolute-budget-v2");
  for (const k of ["startedAtMs", "workStopAtMs", "cleanupStopAtMs", "uploadStopAtMs"]) assert(Number.isSafeInteger(clock[k]));
  const profiles = { solo15: [12, 14, 15], joint20: [17, 19, 20] };
  assert(profiles[clock.profile], "Unknown fixed budget profile");
  assert.deepEqual(clock.phaseCapsMs, clock.profile === "joint20" ? { setup: 360000, build: 240000, consumers: 360000, audit: 60000 } : { setup: 240000, build: 180000, consumers: 240000, audit: 60000 });
  for (const [i, field] of ["workStopAtMs", "cleanupStopAtMs", "uploadStopAtMs"].entries())
    assert.equal(clock[field] - clock.startedAtMs, profiles[clock.profile][i] * 60000);
  for (const [k, value] of Object.entries(expected)) assert.equal(clock[k], value, "Absolute clock binding changed: " + k);
  return clock;
}
export function clockView(clock, now = Date.now, stageStopAtMs = clock.workStopAtMs) {
  assert(Number.isSafeInteger(stageStopAtMs) && stageStopAtMs <= clock.workStopAtMs && stageStopAtMs > clock.startedAtMs, "Stage deadline may not extend original clock");
  let phase = "work", last = clock.startedAtMs;
  function time() { const n = now(); assert(n >= last, "Clock moved backwards"); last = n; return n; }
  function remaining(which) { const n = time(); const left = clock[which] - n; assert(left > 0, "Absolute " + which + " exhausted"); return left; }
  return {
    clock,
    workRemaining() { assert.equal(phase, "work", "No work during cleanup"); const left = remaining("workStopAtMs"); const stageLeft = stageStopAtMs - last; assert(stageLeft > 0, "Absolute stage work deadline exhausted"); return Math.min(left, stageLeft); },
    cleanupRemaining() { return remaining("cleanupStopAtMs"); },
    uploadRemaining() { return remaining("uploadStopAtMs"); },
    beginCleanup() { phase = "cleanup"; },
    get phase() { return phase; },
    remaining() { return phase === "work" ? this.workRemaining() : this.cleanupRemaining(); },
  };
}
export async function loadClock(allocation, digest) {
  assert(process.env.CHORD380_BUDGET, "Absolute pre-checkout clock is required");
  const raw = await readFile(process.env.CHORD380_BUDGET);
  assert.equal(digest(raw), allocation.budgetSha256, "Clock bytes changed/reset");
  const clock = validateClock(JSON.parse(raw), {
    runId: allocation.runId, attempt: allocation.attempt,
    source: allocation.source, tree: allocation.tree,
    harnessSource: allocation.harnessSource, harnessTree: allocation.harnessTree,
  });
  const stageStop = Number(process.env.CHORD380_STAGE_STOP_AT_MS);
  const view = clockView(clock, Date.now, stageStop); view.workRemaining();
  return view;
}
export async function markCleanup(budget, failed) {
  budget.beginCleanup();
  assert(process.env.CHORD380_STAGE_STATE, "Supervisor stage state path required");
  await writeFile(process.env.CHORD380_STAGE_STATE, JSON.stringify({
    schema: "chord380-stage-state-v1", scope: process.env.CHORD380_SCOPE,
    phase: "cleanup", failed: !!failed, atMs: Date.now(), startedAtMs: budget.clock.startedAtMs,
  }) + "\n");
}
