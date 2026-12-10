/** Guard tests only: no copy, browser, server, core build or application measurement. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { readQualifiedKernelReceipt, materializeKernelAB, readMaterializedAB } from "./writer-kernel-ab.mjs";
import { readABProfile } from "./writer-ab-profile.mjs";
import { superviseWriterCommand } from "./writer-ab-own-command.mjs";
import { createHash } from "node:crypto";
const root = readQualifiedKernelReceipt();
const read = fs.readFileSync, same = (a, b) => path.relative(path.resolve(String(a)), path.resolve(String(b))) === "";
const results = [];
function blocked(name, intercept, extra = {}) {
  const target = `.local/ab-guard-must-not-copy-${name}-${process.pid}`;
  assert(!fs.existsSync(target));
  fs.readFileSync = (file, ...args) => intercept?.(file) ?? read(file, ...args);
  try { assert.throws(() => materializeKernelAB({ baseline: ".local/writer-paste-diagnostic", target, ...extra })); }
  finally { fs.readFileSync = read; }
  assert(!fs.existsSync(target), "A rejection must occur before copy"); results.push({ name, refusedBeforeCopy: true });
}
blocked("caller-boolean", null, { qualified: { testsAndABIQualified: true } });
blocked("untrusted-receipt-path", null, { receiptPath: ".local/untrusted-qualification.json" });
blocked("changed-receipt-bytes", file => same(file, root.receiptPath) ? Buffer.concat([read(file), Buffer.from("\n")]) : undefined);
blocked("changed-whole-archive", file => same(file, root.archivePath) ? read(file).subarray(1) : undefined);
blocked("changed-build-metadata", file => same(file, root.buildPath) ? Buffer.from("{}") : undefined);
blocked("edit-layout-interchange", file => same(file, root.receipt.edit.path) ? read(root.receipt.layout.path) : undefined);
blocked("layout-edit-interchange", file => same(file, root.receipt.layout.path) ? read(root.receipt.edit.path) : undefined);
blocked("receipt-inside-baseline", null, { outputReceiptPath: ".local/writer-paste-diagnostic/must-not-write.receipt.json" });
assert(!fs.existsSync(".local/writer-paste-diagnostic/must-not-write.receipt.json"));
const html = path.resolve(".local/writer-paste-diagnostic/index.html");
blocked("changed-baseline-frontend", file => same(file, html) ? Buffer.concat([read(file), Buffer.from("changed")]) : undefined);
const prior = process.env.OOS_PASTE_FIXTURE;
try { process.env.OOS_PASTE_FIXTURE = "untrusted"; assert.throws(() => readABProfile(".local/not-read.json")); }
finally { if (prior === undefined) delete process.env.OOS_PASTE_FIXTURE; else process.env.OOS_PASTE_FIXTURE = prior; }
results.push({ name: "free-environment-profile", refused: true });
const incomplete = `.local/ab-guard-incomplete-${process.pid}.json`, incompleteBytes = Buffer.from(JSON.stringify({ complete: false }));
fs.writeFileSync(incomplete, incompleteBytes, { flag: "wx" });
assert.throws(() => readMaterializedAB(incomplete, createHash("sha256").update(incompleteBytes).digest("hex")));
results.push({ name: "partial-materialization", refused: true });
const expiredFile = `.local/ab-guard-expired-${process.pid}.request.json`, expiredStart = Date.now() - 151000;
fs.writeFileSync(expiredFile, JSON.stringify({ role: "A", label: "guard", materializationReceiptPath: incomplete, materializationReceiptSHA256: "0".repeat(64),
  startedEpochMs: expiredStart, deadlineEpochMs: expiredStart + 150000, maxRuntimeMs: 150000,
  expiryUTC: "2026-12-10T14:35:00Z", partialPath: path.resolve(".local/writer-ab-guard.partial.json"), supervisorPid: process.ppid }), { flag: "wx" });
assert.throws(() => readABProfile(expiredFile));
results.push({ name: "expired-absolute-profile", refused: true });
for (const kind of ["normal", "output-cap", "stderr-cap", "timeout"]) {
  const startedEpochMs = Date.now(), receiptPath = `.local/ab-own-child-${kind}-${process.pid}.json`;
  const code = kind === "normal" ? 'process.stdout.write("ok")' : kind === "output-cap" ? 'process.stdout.write("x".repeat(65536));setInterval(()=>{},1000)' : kind === "stderr-cap" ? 'process.stderr.write("x".repeat(65536));setInterval(()=>{},1000)' : 'setInterval(()=>{},1000)';
  const outcome = await superviseWriterCommand({ command: process.execPath, args: ["-e", code], cwd: process.cwd(), env: process.env,
    startedEpochMs, deadlineEpochMs: startedEpochMs + 6000, cleanupReserveMs: 4000, outputCapBytes: 1024, receiptPath });
  assert.equal(outcome.status, kind === "normal" ? "PASS" : ["output-cap", "stderr-cap"].includes(kind) ? "OUTPUT_LIMIT" : "TIMEOUT");
  assert.equal(outcome.ownedRootExitObserved, true);
  assert(fs.statSync(receiptPath + ".stdout").size <= 1024 && fs.statSync(receiptPath + ".stderr").size <= 1024);
  assert(outcome.finishedEpochMs <= outcome.deadlineEpochMs);
  results.push({ name: kind, status: outcome.status, ownedRootExitObserved: true, receiptPath });
}
const report = { rootReceiptSHA256: root.receiptSHA256, passed: results.length, materialized: false, appRunStarted: false, cases: results };
const output = `.local/ab-guard-tests-${process.pid}.json`; fs.writeFileSync(output, JSON.stringify(report, null, 2), { flag: "wx" });
console.log(JSON.stringify({ passed: results.length, output, materialized: false, appRunStarted: false }));
