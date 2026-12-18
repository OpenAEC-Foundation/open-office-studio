// Date/source closure only. Never starts a browser, frontend or application.
import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { validateRequest, runNavigator447 } from "./consumer.mjs";
const sha = b => createHash("sha256").update(b).digest("hex");
const read = p => readFile(p);
const git = p => execFileSync("git", ["-c", `safe.directory=${process.cwd()}`, "show", p], { timeout: 5000 });
const folder = "qa/navigator447-20261215/";
const previous = "9b5f288e3d452a53739413570dbdf2f2b7975707";
const spec = JSON.parse(await read(folder + "preparation.json"));
const now = Date.parse("2026-12-18T08:00:00Z"), cap = Date.parse("2026-12-18T14:30:00Z");
const valid = { url: "http://127.0.0.1:1420/", fixture: { path: "own.docx", sha256: spec.qualifiedFixture.sha256 }, output: ".local/own-proof",
  budget: { workUntil: cap - 60000, cleanupUntil: cap }, allocation: { runNavigator447: true,
    build: { source: "747f0bc7244a5d56bdaceaa6374f2b4d4df74eea", tree: "c7bc319ecce3e49001aeb7e8eecec6d4cc6b39fb", cwd: process.cwd(), outDir: "dist", receiptPath: "receipt.json" } } };
let checks = 0;
for (const route of ["/", "/office/"]) { assert.equal(validateRequest({ ...valid, url: new URL(route, valid.url).href }, now).pathname, route); checks++; }
for (const mutate of [r => r.budget.cleanupUntil++, r => r.budget.workUntil = now, r => { r.budget.workUntil = cap+1; r.budget.cleanupUntil = cap+2; }, r => r.budget.cleanupUntil = NaN]) {
  const request = structuredClone(valid); mutate(request); assert.throws(() => validateRequest(request, now)); checks++;
}
const old = structuredClone(valid); old.budget = { workUntil: Date.parse("2026-12-15T13:50:00Z"), cleanupUntil: Date.parse("2026-12-15T14:00:00Z") };
assert.throws(() => validateRequest(old, now)); checks++;
assert.deepEqual(await runNavigator447(), { status: "DISABLED", browserStarted: false }); checks++;
const consumer = await read(folder + "consumer.mjs"), worker = await read(folder + "qualification-worker.mjs");
assert.equal(consumer.toString(), git(previous + ":" + folder + "consumer.mjs").toString().replace("2026-12-15T14:00:00Z", "2026-12-18T14:30:00Z").replace("15 December 15:00 CET", "18 December 15:30 CET")); checks++;
assert.equal(worker.toString(), git(previous + ":" + folder + "qualification-worker.mjs").toString().replace("2026-12-15T14:00:00Z", "2026-12-18T14:30:00Z")); checks++;
assert.equal(sha(worker), spec.qualificationWorkerSha256); checks++;
const sources = spec.sourceFiles.map(row => { const bytes = git(valid.allocation.build.source + ":" + row.path); assert.equal(sha(bytes), row.sha256, row.path); return row; }); checks++;
const output = ".local/navigator447-runtime-20261218"; await mkdir(output, { recursive: true });
for (const [label, workUntil, expected] of [["after-stop", cap+1, "Unknown parent work clock"], ["expired", Date.now()-1, "Parent work clock expired during qualification"]]) {
  const bytes = Buffer.from(JSON.stringify({ kind: "NAVIGATOR447_READ_ONLY_QUALIFICATION", workUntil }));
  const file = resolve(output, label + ".json"); await writeFile(file, bytes);
  const child = spawnSync(process.execPath, [folder + "qualification-worker.mjs", file, sha(bytes)], { encoding: "utf8", timeout: 3000, windowsHide: true });
  assert.notEqual(child.status, 0); assert.match(child.stderr, new RegExp(expected)); checks++;
}
const result = { status: "PASS_RUNTIME_DATE_AND_SOURCE_CLOSURE", checks, source: valid.allocation.build, hardStopUTC: new Date(cap).toISOString(), sources,
  consumerSha256: sha(consumer), workerSha256: sha(worker), interface: "runNavigator447({browser,url,fixture,output,budget,allocation})",
  functionalDelta: "NONE: full consumer differs only in hard-stop literal/error date; full worker differs only in hard-stop literal", browserStarted: false,
  limits: ["Preparation-only; no browser/bodyedit/save acceptance", "Parent must retain work/cleanup clocks and independently execute 447/448 even if one fails", "No automatic resumption after 18 December stop"] };
await writeFile(output + "/result.json", JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify({ status: result.status, checks, consumerSha256: result.consumerSha256, workerSha256: result.workerSha256 }));
