/** One owned comparison child; clock starts before receipt/inventory/browser work. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { superviseWriterCommand } from "./writer-ab-own-command.mjs";
import { abStopEpochMs } from "./writer-ab-profile.mjs";
const startedEpochMs = Date.now();
const [role, label, materializationReceiptPath, materializationReceiptSHA256, expiryUTC] = process.argv.slice(2);
assert(["A", "B"].includes(role)); assert.match(label, /^[A-Za-z0-9_-]{1,80}$/);
assert.match(materializationReceiptSHA256, /^[0-9a-f]{64}$/);
const expiry = Date.parse(expiryUTC), maxRuntimeMs = 150000, deadlineEpochMs = startedEpochMs + maxRuntimeMs;
assert(Number.isFinite(expiry) && expiry <= abStopEpochMs && deadlineEpochMs <= expiry, "Whole owned run must fit before explicit expiry");
const prefix = path.resolve(`.local/writer-ab-${label}`), requestPath = prefix + ".request.json", receiptPath = prefix + ".supervisor.json", partialPath = prefix + ".partial.json";
for (const file of [requestPath, receiptPath, partialPath]) assert(!fs.existsSync(file), "Retain earlier allocation evidence");
assert(!fs.existsSync(`.local/paste-diagnostic-${label}`));
const request = { role, label, materializationReceiptPath: path.resolve(materializationReceiptPath), materializationReceiptSHA256,
  startedEpochMs, deadlineEpochMs, maxRuntimeMs, expiryUTC, partialPath, supervisorPid: process.pid };
fs.writeFileSync(requestPath, JSON.stringify(request, null, 2), { flag: "wx" });
fs.writeFileSync(partialPath, JSON.stringify({ stage: "OWNED_CHILD_NOT_STARTED", ...request }), { flag: "wx" });
const env = { ...process.env }; for (const key of Object.keys(env)) if (key.startsWith("OOS_PASTE_")) delete env[key];
const outcome = await superviseWriterCommand({ command: process.execPath, args: ["scripts/meet-writer-paste-diagnostic.mjs", "--ab", requestPath],
  cwd: process.cwd(), env, startedEpochMs, deadlineEpochMs, receiptPath, metadata: { role, label, requestPath, partialPath } });
console.log(JSON.stringify({ status: outcome.status, ownedChildPid: outcome.ownedChildPid, receiptPath, partialPath }));
if (outcome.status !== "PASS") process.exitCode = 1;
