import { test } from "node:test";
import assert from "node:assert/strict";
import { makeWriterRequest, consumerDeadline } from "./run.mjs";
const origin = Date.parse("2026-12-11T09:00:00Z");
const base = () => ({ route: { route: "/", tag: "root", dist: "/app/.local/dist", receiptPath: "/app/.local/dist.build.json" }, output: "/app/.local/output", authoritySha256: "a".repeat(64), parentPid: 123, receiptSha256: "b".repeat(64), routeEndMs: origin + 480_000, requestedInputEndMs: origin + 460_000,
  plan: { workEndMs: origin + 600_000, request: { inputStopAtUTC: "2026-12-11T09:15:00Z" } } });
test("actual request construction: fast standards cannot allocate more than five consumer minutes", () => {
  const r = makeWriterRequest({ ...base(), now: origin + 10_000 });
  assert.equal(r.inputEndMs, origin + 310_000); assert.equal(r.routeEndMs, origin + 480_000); assert.equal(r.deadlineIssuedAtMs, origin + 10_000);
});
test("actual request construction: elapsed standards retain original earlier route/cleanup cap", () => {
  const r = makeWriterRequest({ ...base(), now: origin + 180_000 });
  assert.equal(r.inputEndMs, origin + 460_000); assert.equal(r.routeEndMs, origin + 480_000);
});
test("actual request construction: global work and input-stop clocks can only shorten", () => {
  const b = base(); const r = makeWriterRequest({ ...b, now: origin + 10_000, plan: { ...b.plan, workEndMs: origin + 250_000 } });
  assert.equal(r.inputEndMs, origin + 250_000);
  const stopped = makeWriterRequest({ ...b, now: origin + 10_000, plan: { ...b.plan, request: { inputStopAtUTC: "2026-12-11T09:03:20Z" } } });
  assert.equal(stopped.inputEndMs, origin + 200_000);
});
test("actual request construction: expired clock refuses; child recheck cannot reset transport time", () => {
  assert.throws(() => makeWriterRequest({ ...base(), now: origin + 460_000 }));
  const r = makeWriterRequest({ ...base(), now: origin + 10_000 });
  assert.equal(consumerDeadline({ now: origin + 20_000, routeEndMs: r.routeEndMs, workEndMs: base().plan.workEndMs,
    inputStopMs: Date.parse(base().plan.request.inputStopAtUTC), requestedInputEndMs: r.inputEndMs }), r.inputEndMs);
  assert.throws(() => consumerDeadline({ now: r.inputEndMs, routeEndMs: r.routeEndMs, workEndMs: base().plan.workEndMs,
    inputStopMs: Date.parse(base().plan.request.inputStopAtUTC), requestedInputEndMs: r.inputEndMs }));
});
