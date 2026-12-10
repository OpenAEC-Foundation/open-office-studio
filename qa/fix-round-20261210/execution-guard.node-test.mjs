import { test } from "node:test";
import assert from "node:assert/strict";
import { executionPlan } from "./execution-guard.mjs";
const source = "a".repeat(40), nowMs = Date.parse("2026-12-10T12:00:00Z");
const base = { source, actualSource: source, nowMs, stopAtUTC: "2026-12-10T14:45:00Z", workMinutes: 60, cleanupMinutes: 10 };
test("keeps the original absolute stop and ten-minute cleanup reserve", () => {
  assert.equal(executionPlan(base).workEndUTC, "2026-12-10T13:00:00.000Z");
  assert.equal(executionPlan({ ...base, nowMs: Date.parse("2026-12-10T13:35:00Z") }).stopAtUTC, base.stopAtUTC);
});
test("the manual 60-minute job contains 50 minutes work plus ten cleanup", () => {
  const plan = executionPlan({ ...base, workMinutes: 50 });
  assert.equal(plan.workEndUTC, "2026-12-10T12:50:00.000Z");
  assert.equal(plan.workMinutes + plan.cleanupMinutes, 60);
});
for (const [name, delta] of [
  ["late queue", { nowMs: Date.parse("2026-12-10T13:35:00.001Z") }],
  ["expired", { nowMs: Date.parse("2026-12-10T14:45:00Z") }],
  ["missing stop", { stopAtUTC: "" }], ["non-UTC", { stopAtUTC: "2026-12-10T15:45:00+01:00" }],
  ["invalid calendar", { stopAtUTC: "2026-02-31T14:45:00Z" }],
  ["missing source", { source: "" }], ["wrong source", { actualSource: "b".repeat(40) }],
  ["unbounded work", { workMinutes: Infinity }], ["no cleanup", { cleanupMinutes: 0 }],
  ["fractional budget", { workMinutes: 0.1 }], ["invalid clock", { nowMs: NaN }],
  ["future allocation", { stopAtUTC: "2026-12-12T14:45:00Z" }],
]) test(`rejects ${name}`, () => assert.throws(() => executionPlan({ ...base, ...delta })));
