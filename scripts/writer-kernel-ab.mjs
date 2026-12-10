/** Private diagnostic output only. Never edits vendor, package metadata or an installer. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const sum = bytes => createHash("sha256").update(bytes).digest("hex");
const oldKernels = {
  edit: "728af1f684e9a85119f375445a4904388d8cb52c0c41bd9c978f69cb3f105005",
  layout: "51bd8fede50dd27a1619e8bcb709fbd51328395d6d3109011fac66a2aed51ec9",
};
function localDirectory(dir) {
  const resolved = path.resolve(dir), rel = path.relative(path.resolve(".local"), resolved);
  assert(rel && !rel.startsWith("..") && !path.isAbsolute(rel), "Private output must be a child of this checkout's .local");
  for (let ancestor = resolved; ; ancestor = path.dirname(ancestor)) {
    if (fs.existsSync(ancestor)) assert(!fs.lstatSync(ancestor).isSymbolicLink(), "Private output cannot traverse a link");
    if (path.relative(path.resolve(".local"), ancestor) === "") break;
    assert(ancestor !== path.dirname(ancestor), "Private output ancestor escaped the local root");
  }
  return resolved;
}
export function inventoryBuild(dir) {
  const root = localDirectory(dir), files = [];
  function walk(current) {
    for (const name of fs.readdirSync(current).sort()) {
      const file = path.join(current, name), stat = fs.lstatSync(file);
      assert(!stat.isSymbolicLink(), "Diagnostic build must not contain links");
      if (stat.isDirectory()) walk(file);
      else { assert(stat.isFile()); files.push({ name: path.relative(root, file).split(path.sep).join("/"), bytes: stat.size, sha256: sum(fs.readFileSync(file)) }); }
    }
  }
  walk(root);
  assert(files.some(f => f.name === "index.html"));
  const frontend = files.filter(f => !f.name.endsWith(".wasm"));
  return { root, files, frontendSHA256: sum(JSON.stringify(frontend)), closureSHA256: sum(JSON.stringify(files)) };
}
export function baselinePlan(dir) {
  const inventory = inventoryBuild(dir), kernels = {};
  for (const [kind, sha256] of Object.entries(oldKernels)) {
    const matches = inventory.files.filter(f => f.sha256 === sha256);
    assert.equal(matches.length, 1, `Expected one qualified baseline ${kind} asset`);
    kernels[kind] = matches[0];
  }
  return { ...inventory, kernels, privateOnly: true, materialized: false };
}

/** Call only after the integrator has qualified both actual producer binaries. */
export function materializeKernelAB({ baseline, target, qualified }) {
  assert.equal(qualified.run, 48545014158);
  assert.equal(qualified.attempt, 1);
  assert.equal(qualified.source, "1f5091b5ea4a83474818f915567e2ae2526b325c");
  assert.equal(qualified.testsAndABIQualified, true, "No qualification, no candidate output");
  const plan = baselinePlan(baseline), destination = localDirectory(target);
  assert.equal(plan.closureSHA256, qualified.baselineClosureSHA256, "Baseline changed since its read-only inventory");
  const sourceMetadata = JSON.parse(fs.readFileSync("patches/tekstengine-nootnummering.json", "utf8"));
  assert.equal(sourceMetadata.patchSha256, "b40985c3ad03a53bb88d4f00147ec9a2f329f3e70d4aec0b6e48d15990a90cc0");
  assert.equal(sum(fs.readFileSync("patches/tekstengine-nootnummering.patch")), sourceMetadata.patchSha256);
  assert(!fs.existsSync(destination), "Never overwrite an existing diagnostic build");
  const belowBaseline = path.relative(plan.root, destination);
  assert(belowBaseline.startsWith("..") || path.isAbsolute(belowBaseline), "Candidate cannot be inside the baseline");
  for (const kind of ["edit", "layout"]) {
    const kernel = qualified[kind];
    assert.match(kernel.sha256, /^[0-9a-f]{64}$/);
    const bytes = fs.readFileSync(kernel.path);
    assert.equal(bytes.length, kernel.bytes);
    assert.equal(sum(bytes), kernel.sha256);
    assert.equal(bytes.subarray(0, 4).toString("hex"), "0061736d");
  }
  fs.cpSync(plan.root, destination, { recursive: true, errorOnExist: true, force: false });
  for (const kind of ["edit", "layout"]) {
    fs.copyFileSync(qualified[kind].path, path.join(destination, plan.kernels[kind].name));
  }
  const candidate = inventoryBuild(destination);
  assert.equal(candidate.frontendSHA256, plan.frontendSHA256);
  assert.deepEqual(candidate.files.map(f => f.name), plan.files.map(f => f.name));
  for (const file of candidate.files) {
    const kind = ["edit", "layout"].find(k => plan.kernels[k].name === file.name);
    if (kind) { assert.equal(file.sha256, qualified[kind].sha256); assert.equal(file.bytes, qualified[kind].bytes); }
    else assert.deepEqual(file, plan.files.find(f => f.name === file.name));
  }
  const candidateMetadata = { ...sourceMetadata, researchOnly: true,
    wasmSha256: qualified.edit.sha256, wasmBytes: qualified.edit.bytes,
    layoutWasmSha256: qualified.layout.sha256, layoutWasmBytes: qualified.layout.bytes,
    actualProducer: { run: qualified.run, attempt: qualified.attempt, source: qualified.source } };
  return { privateOnly: true, notDistributable: true, filenamesRetainBaselineNames: true,
    reason: "Identical private frontend; only two qualified ABI-compatible WASM payloads differ. Fresh browser context and origin per run.",
    qualified, sourceMetadata, candidateMetadata, candidateMetadataSHA256: sum(JSON.stringify(candidateMetadata)), baseline: plan, candidate };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv[2], "--plan", "CLI is read-only planning; no implicit materialization or run");
  const plan = baselinePlan(process.argv[3] ?? ".local/writer-paste-diagnostic");
  const output = ".local/writer-kernel-ab-baseline-plan.json";
  assert(!fs.existsSync(output), "Retain earlier planning receipts");
  fs.writeFileSync(output, JSON.stringify(plan, null, 2));
  console.log(JSON.stringify({ output, files: plan.files.length, frontendSHA256: plan.frontendSHA256, kernels: plan.kernels, materialized: false }));
}
