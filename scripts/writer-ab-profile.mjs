/** Closed #437 comparison profile. No free diagnostic environment variants are accepted. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { readMaterializedAB } from "./writer-kernel-ab.mjs";
import { observeKernelBodies } from "./writer-ab-network.mjs";
const sum = bytes => createHash("sha256").update(bytes).digest("hex");
export const abStopEpochMs = Date.parse("2026-12-10T14:35:00Z");
export const canonicalFixture = "docs/tests/writer-paste-performance-20261210/fixtures/single-paragraph-canonical.docx";
function localFile(file) {
  const resolved = path.resolve(file), relative = path.relative(path.resolve(".local"), resolved);
  assert(relative && !relative.startsWith("..") && !path.isAbsolute(relative));
  return resolved;
}
export function writeABPartial(profile, stage, details = {}) {
  if (!profile) return;
  const file = localFile(profile.partialPath);
  const value = { stage, role: profile.role, label: profile.label, supervisorPid: profile.supervisorPid,
    childPid: process.pid, deadlineEpochMs: profile.deadlineEpochMs, atEpochMs: Date.now(), ...details };
  fs.writeFileSync(file, JSON.stringify(value, null, 2));
}
export function readABProfile(requestPath) {
  assert(!Object.keys(process.env).some(k => k.startsWith("OOS_PASTE_")), "A/B refuses diagnostic environment overrides");
  const file = localFile(requestPath), bytes = fs.readFileSync(file);
  assert(bytes.length < 8192);
  const request = JSON.parse(bytes.toString("utf8"));
  assert.deepEqual(Object.keys(request).sort(), ["deadlineEpochMs", "expiryUTC", "label", "materializationReceiptPath", "materializationReceiptSHA256", "maxRuntimeMs", "partialPath", "role", "startedEpochMs", "supervisorPid"].sort());
  assert(["A", "B"].includes(request.role)); assert.match(request.label, /^[A-Za-z0-9_-]{1,80}$/);
  assert.equal(request.supervisorPid, process.ppid, "A/B must be an owned supervisor child");
  assert.equal(request.maxRuntimeMs, 150000);
  assert.equal(request.deadlineEpochMs - request.startedEpochMs, request.maxRuntimeMs);
  assert(request.startedEpochMs <= Date.now() && request.startedEpochMs > Date.now() - 150000);
  assert.match(request.expiryUTC, /^2026-12-10T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/);
  const expiry = Date.parse(request.expiryUTC);
  assert(Number.isFinite(expiry) && expiry <= abStopEpochMs && request.deadlineEpochMs <= expiry);
  assert(request.deadlineEpochMs > Date.now() + 70000, "Not enough existing clock for input, data checks and cleanup");
  assert.equal(path.resolve(request.partialPath), path.resolve(`.local/writer-ab-${request.label}.partial.json`));
  writeABPartial(request, "VERIFYING_RECEIPTS_AND_BUILDS");
  const materialization = readMaterializedAB(request.materializationReceiptPath, request.materializationReceiptSHA256);
  assert.equal(sum(fs.readFileSync(canonicalFixture)), "132e27128f41d9167e678d37940ac1db28c945882d17fb15712ab4d92b6c038f");
  const build = request.role === "A" ? materialization.receipt.baseline : materialization.receipt.candidate;
  return { ...request, materialization, build, fixture: canonicalFixture, requestSHA256: sum(bytes),
    workDeadlineEpochMs: request.deadlineEpochMs - 20000, modes: ["default"], engineProfile: false, historyChecks: true };
}

/** Observes real browser/worker network responses. Never fetches, routes, or supplies kernel bytes. */
export async function watchABKernelResponses(context, page, origin, profile) {
  const expected = new Map();
  for (const role of ["edit", "layout"]) {
    const name = profile.materialization.receipt.baseline.kernels[role].name;
    const asset = profile.build.files.find(f => f.name === name); assert(asset);
    expected.set(new URL(name, origin).href, { role, sha256: asset.sha256, bytes: asset.bytes });
  }
  const observer = await observeKernelBodies(context, page, expected, Math.min(Date.now()+20000, profile.workDeadlineEpochMs));
  return {
    snapshot: () => ({ expected: [...expected].map(([url, pin]) => ({ url, ...pin })), loaded: observer.loaded, errors: observer.errors, startup: observer.startup }),
    async ready({ reserveMs = 65000 } = {}) {
      await observer.ready();
      assert.equal(observer.loaded.length, 2, "Both actual loaded WASM roles required");
      assert(profile.workDeadlineEpochMs > Date.now() + reserveMs, "Required phase does not fit remaining clock");
    },
    async stop() {
      await observer.stop();
      assert.equal(observer.errors.length, 0, observer.errors.join("\n"));
      assert.equal(observer.startup.autoAttachDisabled, true, "Startup autoattach must be disabled before input");
      assert.equal(observer.startup.sessionDetached, true, "Own observer must be detached before input");
      for (const worker of observer.startup.workerSessions) {
        assert.equal(worker.networkEnabled, true, "Every startup worker must have its network observer configured");
        assert.equal(worker.resumed, true, "Every startup worker must be resumed before input");
      }
    },
  };
}
