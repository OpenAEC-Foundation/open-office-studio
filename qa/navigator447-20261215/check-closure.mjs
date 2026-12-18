// Actual consumer negative controls; only owned Node/FS fixtures, no real browser.
import assert from "node:assert/strict";
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  writeFile,
  access,
} from "node:fs/promises";
import { join, resolve, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import ts from "typescript";
import { runNavigator447, withinParentDeadline } from "./consumer.mjs";

const root = process.cwd(),
  sourceQA = resolve("qa/navigator447-20261215");
const spec = JSON.parse(await readFile(join(sourceQA, "ui-fixture.json")));
const prep = JSON.parse(await readFile(join(sourceQA, "preparation.json")));
const canonicalHelper = await readFile("scripts/writer-proefbuild.mjs");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
assert.equal(
  sha(Buffer.from(canonicalHelper.toString("utf8").replaceAll("\r\n", "\n"))),
  prep.sourceFiles.find((f) => f.path === "scripts/writer-proefbuild.mjs")
    .sha256,
);
await mkdir(".local/navigator447-closure", { recursive: true });
const folder = await mkdtemp(resolve(".local/navigator447-closure/case-"));
let contextCalls = 0;
const browser = {
  newContext() {
    contextCalls++;
    throw new Error("NO_REAL_BROWSER_ALLOWED");
  },
};
const source = "a063aecf74998be88bd2d744c30b923f648ff1a7";
const tree = "0af8df28f7e9e204dfc73bcc5454b33988a5abe6";
const cases = [];
const options = (name, work = 5000, cleanup = 8000) => {
  const now = Date.now();
  return {
    browser,
    url: "http://127.0.0.1:12345/",
    fixture: {
      path: join(sourceQA, "fixtures/three-headings.docx"),
      sha256: spec.sha256,
    },
    output: join(folder, name),
    budget: { workUntil: now + work, cleanupUntil: now + cleanup },
    allocation: {
      runNavigator447: true,
      build: {
        cwd: root,
        outDir: join(folder, "DIST_DOES_NOT_EXIST"),
        receiptPath: join(folder, "not-used.json"),
        source,
        tree,
      },
    },
  };
};
async function assembly(name, helper = canonicalHelper) {
  const location = join(folder, name);
  await cp(sourceQA, join(location, "qa/navigator447-20261215"), {
    recursive: true,
  });
  await mkdir(join(location, "scripts"));
  await writeFile(join(location, "scripts/writer-proefbuild.mjs"), helper);
  return {
    location,
    module: await import(
      pathToFileURL(join(location, "qa/navigator447-20261215/consumer.mjs"))
        .href
    ),
  };
}
const canonical = await runNavigator447(options("canonical-missing-dist"));
assert.equal(canonical.status, "FAIL_OR_DRIVER_BLOCKED");
assert.match(canonical.failure.message, /ENOENT/);
assert.equal(canonical.qualification.helperSha256, sha(canonicalHelper));
assert.equal(
  sha(
    await readFile(
      join(folder, "canonical-missing-dist/qualified-validator.mjs"),
    ),
  ),
  sha(canonicalHelper),
);
assert.equal(canonical.qualification.closed, true);
assert.equal(contextCalls, 0);
cases.push({
  case: "canonical helper genuinely executed and rejected missing dist",
  passed: true,
});

const maliciousMarker = join(folder, "fake-helper-executed");
const fake = await assembly(
  "fake-helper",
  `import {writeFile} from 'node:fs/promises';await writeFile(${JSON.stringify(maliciousMarker)},'executed');export async function verifyBuildReceipt(){return {};}`,
);
const fakeResult = await fake.module.runNavigator447(
  options("fake-helper-output"),
);
assert.match(fakeResult.failure.message, /ENOENT/);
await assert.rejects(access(maliciousMarker));
assert.equal(contextCalls, 0);
cases.push({
  case: "unrelated changed sibling never loaded; canonical app validator rejects missing dist",
  passed: true,
});
const actualFakeOptions = options("changed-real-helper-output");
actualFakeOptions.allocation.build.cwd = fake.location;
const actualFake = await fake.module.runNavigator447(actualFakeOptions);
assert.match(
  actualFake.failure.message,
  /Actually loaded validator bytes differ/,
);
await assert.rejects(access(maliciousMarker));
assert.equal(contextCalls, 0);
cases.push({
  case: "changed actually selected app validator rejected before import",
  passed: true,
});

const badWorker = await assembly("bad-worker");
await writeFile(
  join(badWorker.location, "qa/navigator447-20261215/qualification-worker.mjs"),
  "throw Error('must never execute');",
);
const badWorkerResult = await badWorker.module.runNavigator447(
  options("bad-worker-output"),
);
assert.match(
  badWorkerResult.failure.message,
  /Qualification worker bytes differ/,
);
assert.equal(contextCalls, 0);
cases.push({
  case: "changed actual qualification worker rejected before execution",
  passed: true,
});

async function withPreload(file, code, run) {
  await writeFile(file, code);
  const before = process.env.NODE_OPTIONS;
  process.env.NODE_OPTIONS = `--import=${pathToFileURL(file).href}`;
  try {
    return await run();
  } finally {
    if (before === undefined) delete process.env.NODE_OPTIONS;
    else process.env.NODE_OPTIONS = before;
  }
}
const asyncMarker = join(folder, "canonical-realpath-entered");
const waiting = options("waiting-real-helper", 1200, 4000);
const started = Date.now();
const waitingResult = await withPreload(
  join(folder, "waiting-fs-model.mjs"),
  `
import fsp from 'node:fs/promises';import fs from 'node:fs';import{syncBuiltinESMExports}from'node:module';import{resolve}from'node:path';
const original=fsp.realpath;fsp.realpath=(path,...args)=>{if(resolve(String(path))===${JSON.stringify(root)}){fs.writeFileSync(${JSON.stringify(asyncMarker)},'canonical verifier reached realpath');return new Promise(()=>{});}return original(path,...args)};syncBuiltinESMExports();`,
  () => runNavigator447(waiting),
);
assert.equal(
  await readFile(asyncMarker, "utf8"),
  "canonical verifier reached realpath",
);
assert.match(waitingResult.failure.message, /Parent work clock expired/);
assert.equal(waitingResult.qualification.signal, "SIGKILL");
assert.equal(waitingResult.qualification.closed, true);
assert.equal(waitingResult.cleanup, true);
const terminal = JSON.parse(
  await readFile(join(waiting.output, "final-report.json")),
);
assert.equal(terminal.failure.message, waitingResult.failure.message);
assert.equal(terminal.qualification.signal, "SIGKILL");
assert.equal(waitingResult.phases.length, 0);
assert.equal(contextCalls, 0);
assert.ok(
  Date.now() < waiting.budget.cleanupUntil,
  "Actual consumer must settle during original cleanup window",
);
cases.push({
  case: "canonical waiting verifier settled by original work clock; owned Node killed/closed",
  passed: true,
  elapsedMs: Date.now() - started,
  workBudgetMs: 1200,
});

const dist = join(folder, "model-dist");
await mkdir(dist);
await writeFile(join(dist, "index.html"), "synthetic non-build fixture");
const receipt = join(folder, "model-receipt.json");
await writeFile(
  receipt,
  JSON.stringify({
    schemaVersion: 1,
    route: "/",
    outDir: relative(root, dist).replaceAll("\\", "/"),
  }),
);
const syncMarker = join(folder, "git-timeout-options.json");
const syncOptions = options("sync-git-model", 1400, 5000);
syncOptions.allocation.build.outDir = dist;
syncOptions.allocation.build.receiptPath = receipt;
const syncStart = Date.now();
const syncResult = await withPreload(
  join(folder, "waiting-git-model.mjs"),
  `
import cp from 'node:child_process';import fs from 'node:fs';import{syncBuiltinESMExports}from'node:module';
const original=cp.execFileSync;cp.execFileSync=(command,args,options)=>{if(command==='git'&&args.includes('status')){fs.writeFileSync(${JSON.stringify(syncMarker)},JSON.stringify({timeout:options.timeout,at:Date.now()}));return original(process.execPath,['-e','setTimeout(()=>{},10000)'],options);}return original(command,args,options)};syncBuiltinESMExports();`,
  () => runNavigator447(syncOptions),
);
const command = JSON.parse(await readFile(syncMarker));
assert.ok(
  command.timeout > 0 &&
    command.timeout <= syncOptions.budget.workUntil - command.at,
);
assert.equal(syncResult.qualification.workerFailure.code, "ETIMEDOUT");
assert.equal(syncResult.qualification.closed, true);
assert.equal(syncResult.cleanup, true);
assert.equal(contextCalls, 0);
assert.ok(Date.now() < syncOptions.budget.cleanupUntil);
cases.push({
  case: "real canonical sync Git call receives clipped hard timeout in isolated Node model",
  passed: true,
  elapsedMs: Date.now() - syncStart,
  childTimeoutMs: command.timeout,
});

let called = false;
await assert.rejects(
  withinParentDeadline(() => {
    called = true;
  }, Date.now() - 1),
  /Parent clock expired/,
);
assert.equal(called, false);
cases.push({
  case: "expired original clock refuses qualification operation before invocation",
  passed: true,
});

const currentConsumer = await readFile(
  new URL("consumer.mjs", import.meta.url),
);
const originalConsumer = execFileSync(
  "git",
  [
    "-c",
    `safe.directory=${root}`,
    "show",
    `9b5f288e3d452a53739413570dbdf2f2b7975707:qa/navigator447-20261215/consumer.mjs`,
  ],
  { timeout: 5000, windowsHide: true },
);
function functions(bytes) {
  const text = bytes.toString().replaceAll("\r\n", "\n");
  const ast = ts.createSourceFile(
    "consumer.mjs",
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  const found = new Map();
  const visit = (node) => {
    if (ts.isFunctionDeclaration(node) && node.name)
      found.set(node.name.text, node.getText(ast));
    ts.forEachChild(node, visit);
  };
  visit(ast);
  return { found, text };
}
const old = functions(originalConsumer),
  current = functions(currentConsumer);
for (const name of [
  "passive",
  "milestone",
  "waitCurrent",
  "bodyKey",
  "open",
  "choose",
  "save",
])
  assert.equal(current.found.get(name), old.found.get(name), name);
const keySequence = (text) =>
  text.slice(
    text.indexOf("    await open(bytes,"),
    text.indexOf('    report.status = "PASS_BOUNDED_BROWSER_CASE";'),
  );
assert.equal(keySequence(current.text), keySequence(old.text));
cases.push({
  case: "seven reviewed UI functions and main key/save sequence remain byte-identical",
  passed: true,
});

const result = {
  status: "PASS_LOADED_HELPER_AND_PRE_UI_CLOCK_CLOSURE",
  cases,
  mockContextCalls: contextCalls,
  realBrowserRuns: 0,
  models:
    "FS/Git waiting models alter only built-in behavior in owned child Node processes through test-only NODE_OPTIONS; exercised consumer and canonical validator bytes are unchanged in those models. No real filesystem or Git hang is claimed.",
  artifacts: relative(root, folder).replaceAll("\\", "/"),
  productChanged: false,
  testedConsumerSha256: sha(currentConsumer),
  testedWorkerSha256: sha(
    await readFile(new URL("qualification-worker.mjs", import.meta.url)),
  ),
  helperRawSha256: sha(canonicalHelper),
  helperCanonicalLfSha256: prep.sourceFiles.find(
    (f) => f.path === "scripts/writer-proefbuild.mjs",
  ).sha256,
};
await writeFile(
  join(folder, "closure-result.json"),
  JSON.stringify(result, null, 2) + "\n",
);
await writeFile(
  ".local/navigator447-closure/latest-result.json",
  JSON.stringify(result, null, 2) + "\n",
);
console.log(JSON.stringify(result));
