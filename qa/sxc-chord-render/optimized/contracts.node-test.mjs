/** Metadata/path/receipt contracts ONLY. No frontend build/browser/app/CI. */
import assert from "node:assert/strict";
import { test, before, after } from "node:test";
import { mkdir, mkdtemp, writeFile, readFile, rm, realpath } from "node:fs/promises";
import { resolve, join, dirname, basename, sep } from "node:path";
import { execFileSync } from "node:child_process";
import { bindCheckouts, identity, sourceFile, harnessFile, checkPins, makePrintEntry,
  sourceRequire, installStaticFence, localOutput, disjointOutputs, freshOutput, inventory, verifyPrint, hash, withDeadline } from "./contracts.mjs";
import { validateClock, clockView, loadClock } from "./budget.mjs";
let sandbox, app, qa, ctx, application, producer;
const run = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const slash = p => p.split(sep).join("/");
async function repo(path, owner) {
  await mkdir(path); run(path, "init", "--quiet");
  await writeFile(join(path, ".gitignore"), ".local/\nnode_modules/\n");
  await writeFile(join(path, "tracked.txt"), owner);
  await writeFile(join(path, "helper.mjs"), "export const owner = " + JSON.stringify(owner));
  await writeFile(join(path, "package.json"), JSON.stringify({ name: "contract-fixture", type: "commonjs" }));
  await writeFile(join(path, "pnpm-lock.yaml"), "contract-only-" + owner);
  if (owner === "QA") {
    const target = join(path, "qa/sxc-chord-render/optimized/print"); await mkdir(target, { recursive: true });
    for (const name of ["component.mjs", "index.html"]) await writeFile(join(target, name), await readFile(new URL("./print/" + name, import.meta.url)));
  }
  run(path, "add", ".");
  run(path, "-c", "core.hooksPath=" + join(sandbox, "empty-hooks"), "-c", "user.name=QA Contract", "-c", "user.email=qa@example.invalid", "commit", "--quiet", "-m", "isolated metadata fixture");
  return identity(path);
}
before(async () => {
  await mkdir(resolve(".local"), { recursive: true });
  sandbox = await mkdtemp(join(await realpath(resolve(".local")), "chord380-contract-"));
  await mkdir(join(sandbox, "empty-hooks"));
  app = join(sandbox, "application"); qa = join(sandbox, "producer");
  application = await repo(app, "APP"); producer = await repo(qa, "QA");
  ctx = await bindCheckouts({ sourceRoot: app, harnessRoot: qa, application, producer });
});
after(async () => {
  const actual = await realpath(sandbox), local = await realpath(resolve(".local"));
  assert.equal(dirname(actual), local); assert(basename(actual).startsWith("chord380-contract-"));
  await rm(actual, { recursive: true, force: false });
});
test("binds different real clean application and producer commits", () => {
  assert.notEqual(ctx.application.source, ctx.producer.source); assert.notEqual(ctx.sourceRoot, ctx.harnessRoot);
});
test("rejects missing application or QA roots", async () => {
  await assert.rejects(bindCheckouts({ harnessRoot: qa, application, producer }), /Explicit application and harness/);
  await assert.rejects(bindCheckouts({ sourceRoot: app, application, producer }), /Explicit application and harness/);
});
test("rejects the same checkout as producer and C2", async () => {
  await assert.rejects(bindCheckouts({ sourceRoot: app, harnessRoot: app, application, producer: application }), /disjoint/);
});
test("rejects nested checkouts before any source use", async () => {
  const nested = join(app, ".local", "nested"); await mkdir(nested, { recursive: true });
  await assert.rejects(bindCheckouts({ sourceRoot: app, harnessRoot: nested, application, producer }), /disjoint/);
});
test("rejects source/producer root swaps", async () => {
  await assert.rejects(bindCheckouts({ sourceRoot: qa, harnessRoot: app, application, producer }), /not the allocated C2/);
});
test("rejects stale application pin", async () => {
  await assert.rejects(bindCheckouts({ sourceRoot: app, harnessRoot: qa, application: { ...application, source: "0".repeat(40) }, producer }), /not the allocated C2/);
});
test("rejects stale producer pin", async () => {
  await assert.rejects(bindCheckouts({ sourceRoot: app, harnessRoot: qa, application, producer: { ...producer, tree: "0".repeat(40) } }), /not the reviewed producer/);
});
test("rejects dirty C2 instead of accepting a source loan", async () => {
  await writeFile(join(app, "tracked.txt"), "changed");
  try { await assert.rejects(bindCheckouts({ sourceRoot: app, harnessRoot: qa, application, producer }), /must be clean/); }
  finally { await writeFile(join(app, "tracked.txt"), "APP"); }
});
test("rejects dirty QA producer", async () => {
  await writeFile(join(qa, "tracked.txt"), "changed");
  try { await assert.rejects(bindCheckouts({ sourceRoot: app, harnessRoot: qa, application, producer }), /must be clean/); }
  finally { await writeFile(join(qa, "tracked.txt"), "QA"); }
});
test("same relative filename resolves to the declared checkout only", async () => {
  assert.equal(await readFile(sourceFile(ctx, "tracked.txt"), "utf8"), "APP");
  assert.equal(await readFile(harnessFile(ctx, "tracked.txt"), "utf8"), "QA");
  assert.throws(() => sourceFile(ctx, "../producer/tracked.txt"), /Unsafe/);
  assert.throws(() => sourceFile(ctx, qa), /Unsafe/);
});
const template = 'import a from "__CHORD380_SOURCE_OBJECTS__"; import b from "__CHORD380_SOURCE_CANVAS__"; import fixture from "__CHORD380_SOURCE_FIXTURE__";';
test("print generation points every module/fixture import to C2", () => {
  const text = makePrintEntry(ctx, template);
  assert(text.includes(JSON.stringify(slash(join(app, "src/rekenblad/tekenobjecten.ts")))));
  assert(text.includes(JSON.stringify(slash(join(app, "src/rekenblad/tekenobjectCanvas.ts")))));
  assert(text.includes(JSON.stringify(slash(join(app, "qa/sxc-chord-render/fixtures/calcshapes-converted.xlsx")) + "?url")));
  assert(!text.includes(slash(join(qa, "src")))); assert(!text.includes("__CHORD380_"));
});
test("actual print template also binds its imports to C2", async () => {
  const actual = await readFile(new URL("./print/component.mjs", import.meta.url), "utf8");
  const generated = makePrintEntry(ctx, actual);
  assert(generated.includes(JSON.stringify(slash(join(app, "src/rekenblad/tekenobjectCanvas.ts")))));
  assert(!generated.includes(slash(join(qa, "src"))));
});
test("print generation refuses missing or duplicate source markers", () => {
  assert.throws(() => makePrintEntry(ctx, template.replace('"__CHORD380_SOURCE_OBJECTS__"', '"unreviewed"')), /marker changed|Unexpected\/mixed/);
  assert.throws(() => makePrintEntry(ctx, template + '"__CHORD380_SOURCE_OBJECTS__"'), /marker changed|Unexpected\/mixed/);
});
test("print generation rejects a fourth mixed-root import", () => {
  assert.throws(() => makePrintEntry(ctx, template + ' import c from "../../../../src/wrong.ts";'), /Unexpected\/mixed print import/);
  assert.throws(() => makePrintEntry(ctx, template + ' import("./unreviewed.mjs");'), /Dynamic print template import/);
});
test("pins are checked against both roots rather than matching a QA copy", async () => {
  await checkPins(ctx, { application: { "tracked.txt": hash("APP") }, producer: { "tracked.txt": hash("QA") } });
  await assert.rejects(checkPins(ctx, { application: { "tracked.txt": hash("QA") }, producer: { "tracked.txt": hash("QA") } }), /application input changed/);
});
test("changed producer helper bytes are rejected", async () => {
  const p = harnessFile(ctx, "helper.mjs"), original = await readFile(p);
  await writeFile(p, "export const owner = 'changed helper'");
  try { await assert.rejects(checkPins(ctx, { application: { "tracked.txt": hash("APP") }, producer: { "helper.mjs": hash(original) } }), /producer input changed/); }
  finally { await writeFile(p, original); }
});
test("changed application productionbuilder helper bytes are rejected", async () => {
  const p = sourceFile(ctx, "helper.mjs"), original = await readFile(p);
  await writeFile(p, "export const owner = 'changed production helper'");
  try { await assert.rejects(checkPins(ctx, { application: { "helper.mjs": hash(original) }, producer: { "tracked.txt": hash("QA") } }), /application input changed/); }
  finally { await writeFile(p, original); }
});
test("dependencies load from C2 node_modules instead of producer modules", async () => {
  for (const [root, text] of [[app, "APP"], [qa, "QA"]]) {
    const p = join(root, "node_modules/qa-sentinel"); await mkdir(p, { recursive: true });
    await writeFile(join(p, "index.js"), "module.exports = " + JSON.stringify(text));
  }
  assert.equal(sourceRequire(ctx)("qa-sentinel"), "APP");
});
test("dependency fallback outside C2 is rejected", async () => {
  const p = join(sandbox, "node_modules/qa-parent"); await mkdir(p, { recursive: true });
  await writeFile(join(p, "index.js"), 'module.exports = "PARENT"');
  assert.throws(() => sourceRequire(ctx)("qa-parent"), /C2 node_modules/);
});
test("proof paths cannot alias, nest in, or contain qualified builds", () => {
  const a = localOutput(ctx, ".local/app"), p = localOutput(ctx, ".local/print");
  assert.throws(() => disjointOutputs(a, a), /aliases/);
  assert.throws(() => disjointOutputs(a, join(a, "proof")), /aliases/);
  assert.throws(() => disjointOutputs(join(a, "proof"), a), /aliases/);
  assert.doesNotThrow(() => disjointOutputs(a, p, a + ".build.json", localOutput(ctx, ".local/proof")));
});
test("output requires private C2 .local and cannot overwrite a prior result", async () => {
  assert.throws(() => localOutput(ctx, "../producer/out"), /Private C2/);
  const p = await freshOutput(ctx, ".local/contract-output"); await mkdir(p, { recursive: true });
  await assert.rejects(freshOutput(ctx, p), /already exists/);
});
test("cleanup deadline rejects a hung closer without a real resource", async () => {
  await assert.rejects(withDeadline(() => new Promise(() => {}), "fake closer", 5), /fake closer timed out/);
});
test("cleanup deadline allows completed closer", async () => {
  assert.equal(await withDeadline(async () => "closed", "fake closer", 1000), "closed");
});
let sequence = 0;
async function contractReceipt() {
  const dir = localOutput(ctx, ".local/receipt-contract-" + (++sequence)); await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "index.html"), "receipt contract fixture; no frontend built");
  const input = dir + ".input"; await mkdir(input);
  const generated = makePrintEntry(ctx, await readFile(harnessFile(ctx, "qa/sxc-chord-render/optimized/print/component.mjs"), "utf8"));
  const html = await readFile(harnessFile(ctx, "qa/sxc-chord-render/optimized/print/index.html"));
  await writeFile(join(input, "component.mjs"), generated); await writeFile(join(input, "index.html"), html);
  const receipt = { generatedInputDir: slash(input.slice(app.length + 1)), generatedEntrySha256: hash(generated), generatedHtmlSha256: hash(html), schema: "chord380-production-print-component-v2", ...application, producer,
    productionImports: [sourceFile(ctx, "src/rekenblad/tekenobjecten.ts"), sourceFile(ctx, "src/rekenblad/tekenobjectCanvas.ts")],
    outDir: slash(dir.slice(app.length + 1)), lockSha256: hash(await readFile(join(app, "pnpm-lock.yaml"))),
    inputs: { application: { "tracked.txt": hash("APP") }, producer: { "tracked.txt": hash("QA") } }, files: await inventory(ctx, dir) };
  const path = dir + ".json"; await writeFile(path, JSON.stringify(receipt)); return { dir, receipt, path };
}
test("receipt binds actual C2 and separate producer metadata (data fixture only)", async () => {
  const f = await contractReceipt(); assert.deepEqual((await verifyPrint(ctx, f.dir, f.path)).receipt.producer, producer);
});
test("receipt rejects wrong producer despite matching application", async () => {
  const f = await contractReceipt(); f.receipt.producer = application; await writeFile(f.path, JSON.stringify(f.receipt));
  await assert.rejects(verifyPrint(ctx, f.dir, f.path));
});
test("receipt rejects QA source loan even with valid commits and output hashes", async () => {
  const f = await contractReceipt(); f.receipt.productionImports[0] = harnessFile(ctx, "src/rekenblad/tekenobjecten.ts");
  await writeFile(f.path, JSON.stringify(f.receipt));
  await assert.rejects(verifyPrint(ctx, f.dir, f.path), /Mixed\/wrong production imports/);
});
test("receipt rejects a changed generated entry even with a recomputed digest", async () => {
  const f = await contractReceipt(), entry = join(app, f.receipt.generatedInputDir, "component.mjs");
  const wrong = 'import x from "' + slash(join(qa, "src/rekenblad/tekenobjecten.ts")) + '";';
  await writeFile(entry, wrong); f.receipt.generatedEntrySha256 = hash(wrong); await writeFile(f.path, JSON.stringify(f.receipt));
  await assert.rejects(verifyPrint(ctx, f.dir, f.path), /not exact C2 imports/);
});
test("full output receipt rejects added files after binding", async () => {
  const f = await contractReceipt(); await writeFile(join(f.dir, "extra.js"), "not receipted");
  await assert.rejects(verifyPrint(ctx, f.dir, f.path), /Full print output changed/);
});

function routeFixture(url, method="GET", abortError=false) {
  const calls={abort:0,continue:0,fulfill:0};
  return { calls, request:()=>({url:()=>url,method:()=>method}),
    async abort(reason){calls.abort++;assert.equal(reason,"blockedbyclient");if(abortError)throw Error("abort failed");},
    async continue(){calls.continue++;}, async fulfill(){calls.fulfill++;throw Error("Success mocks forbidden");} };
}
async function fence() {
  let handler; const attempts=[];
  await installStaticFence({async route(pattern, callback){assert.equal(pattern,"**/*");handler=callback;}},"http://127.0.0.1:42001",attempts);
  return {handler,attempts};
}
test("external feedback POST is recorded and aborted, never delegated/mock-success",async()=>{
  const {handler,attempts}=await fence(),r=routeFixture("https://outside.invalid/feedback","POST");
  await handler(r);assert.deepEqual(r.calls,{abort:1,continue:0,fulfill:0});assert.equal(attempts.length,1);assert.equal(attempts[0].method,"POST");
});
test("external GET and changed own-origin port are also aborted",async()=>{
  const {handler,attempts}=await fence();
  for(const url of ["https://outside.invalid/a.js","http://127.0.0.1:42002/a.js","https://127.0.0.1:42001/a.js"]){const r=routeFixture(url);await handler(r);assert.deepEqual(r.calls,{abort:1,continue:0,fulfill:0});}
  assert.equal(attempts.length,3);
});
test("only actual own static-origin traffic continues without mocks",async()=>{
  const {handler,attempts}=await fence(),r=routeFixture("http://127.0.0.1:42001/office/assets/a.js");
  await handler(r);assert.deepEqual(r.calls,{abort:0,continue:1,fulfill:0});assert.deepEqual(attempts,[]);
});
test("failed abort remains a recorded failure and does not delegate",async()=>{
  const {handler,attempts}=await fence(),r=routeFixture("https://outside.invalid/a.js","GET",true);
  await assert.rejects(handler(r),/abort failed/);assert.deepEqual(r.calls,{abort:1,continue:0,fulfill:0});assert.match(attempts[0].abortError,/abort failed/);
});
function clockFixture(start=1000000){return {schema:"chord380-absolute-budget-v2",profile:"joint20",startedAtMs:start,
  workStopAtMs:start+17*60000,cleanupStopAtMs:start+19*60000,uploadStopAtMs:start+20*60000,
  phaseCapsMs:{setup:360000,build:240000,consumers:360000,audit:60000},runId:"contract",attempt:"1",
  source:application.source,tree:application.tree,harnessSource:producer.source,harnessTree:producer.tree};}
test("absolute17/19/20 clock is shared, not reset by a new builder view",()=>{
  const c=clockFixture();let t=c.startedAtMs+5*60000;
  assert.equal(clockView(validateClock(c),()=>t).workRemaining(),12*60000);
  t+=8*60000;assert.equal(clockView(c,()=>t).workRemaining(),4*60000);
  t=c.workStopAtMs;assert.throws(()=>clockView(c,()=>t).workRemaining(),/exhausted/);
});
test("cleanup/upload reserves remain bounded by original clock",()=>{
  const c=clockFixture();let t=c.workStopAtMs;const view=clockView(c,()=>t);view.beginCleanup();
  assert.throws(()=>view.workRemaining(),/No work during cleanup/);assert.equal(view.cleanupRemaining(),2*60000);
  t=c.cleanupStopAtMs;assert.throws(()=>view.cleanupRemaining(),/exhausted/);assert.equal(view.uploadRemaining(),60000);
  t=c.uploadStopAtMs;assert.throws(()=>view.uploadRemaining(),/exhausted/);
});
test("phase/child deadline cannot extend global clock or reset after work",()=>{
  const c=clockFixture();assert.throws(()=>clockView(c,()=>c.startedAtMs,c.workStopAtMs+1),/may not extend/);
  let t=c.startedAtMs+300000;const view=clockView(c,()=>t,c.startedAtMs+360000);assert.equal(view.workRemaining(),60000);
  t+=60000;assert.throws(()=>view.workRemaining(),/stage work deadline exhausted/);
});
test("tampered clock interval, phasecap or execution/source binding is rejected",()=>{
  const c=clockFixture();assert.throws(()=>validateClock({...c,workStopAtMs:c.workStopAtMs+1}));
  assert.throws(()=>validateClock({...c,phaseCapsMs:{...c.phaseCapsMs,build:999999}}));
  assert.throws(()=>validateClock(c,{runId:"other"}),/binding changed/);assert.throws(()=>validateClock(c,{source:producer.source}),/binding changed/);
});
test("a clock rollback cannot create extra work time",()=>{
  const c=clockFixture();let t=c.startedAtMs+1000;const v=clockView(c,()=>t);v.workRemaining();t--;assert.throws(()=>v.workRemaining(),/backwards/);
});
test("clock bytes changed/reset after allocation are rejected",async()=>{
  const old=process.env.CHORD380_BUDGET, oldStage=process.env.CHORD380_STAGE_STOP_AT_MS;
  const c=clockFixture(Date.now()-1000),p=join(app,".local/clock-contract.json"),raw=JSON.stringify(c);
  await writeFile(p,raw);process.env.CHORD380_BUDGET=p;process.env.CHORD380_STAGE_STOP_AT_MS=String(c.workStopAtMs);
  const a={...c,budgetSha256:hash(raw)};
  try {assert((await loadClock(a,hash)).workRemaining()>0);await writeFile(p,JSON.stringify({...c,startedAtMs:c.startedAtMs+1}));await assert.rejects(loadClock(a,hash),/changed\/reset/);}
  finally {if(old===undefined)delete process.env.CHORD380_BUDGET;else process.env.CHORD380_BUDGET=old;if(oldStage===undefined)delete process.env.CHORD380_STAGE_STOP_AT_MS;else process.env.CHORD380_STAGE_STOP_AT_MS=oldStage;}
});
