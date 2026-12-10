/** Private diagnostic output only. Never edits vendor, package metadata or an installer. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const sum = bytes => createHash("sha256").update(bytes).digest("hex");
const isParentRelative = relative => relative === ".." || relative.startsWith(".." + path.sep);
const oldKernels = {
  edit: "728af1f684e9a85119f375445a4904388d8cb52c0c41bd9c978f69cb3f105005",
  layout: "51bd8fede50dd27a1619e8bcb709fbd51328395d6d3109011fac66a2aed51ec9",
};
const qualificationPath = "C:/Users/alper/Desktop/Documents/ChatGPT/code slaafjes/.local/fix-round-20261210/kernel-qualified.json";
const qualificationSHA256 = "4b1fcf2264e19cb5f2e3a01eea557b93568383838f8f1e5c2ab8ab2beee21ff5";
const coreDirectory = "C:/Users/alper/Desktop/Documents/ChatGPT/code slaafjes/.local/integration-20261210/writer437-kernel/unpacked/_temp/math-core";
const archivePath = "C:/Users/alper/Desktop/Documents/ChatGPT/code slaafjes/.local/integration-20261210/writer437-kernel/original-proof.zip";
const baselineClosure = "7b1a8346971d5a28313c4ec2dee2d9aa86d8c7ee3c88c99f06a71e6d1f858839";
const baselineFrontend = "e06980385b852d8cb6606631082f52838fd8f050a5692630056a27fc609af435";
const producerSource = "1f5091b5ea4a83474818f915567e2ae2526b325c";
const sourcePatch = "b40985c3ad03a53bb88d4f00147ec9a2f329f3e70d4aec0b6e48d15990a90cc0";
const kernelPins = {
  edit: { sha256: "1db32dd84eeae175faba0d3c8cf7b417548bcabb9eff658b4c12161a70336ae1", bytes: 24563803,
    originalNpmSha256: "ff775228796835f0007a20742c67b5926e1e3f1f12d23e69fc295f7ff9511431", imports: 30, exports: 298,
    abiSHA256: "e4f2cd15fe0b1b793822cbb2828e0eed433de4d01a270ab695dccd8d4ecfefc0" },
  layout: { sha256: "f561f484eae3b4a02f39fb3df7b389c7ca15ba30625a414ab1cd6572dbfdfc81", bytes: 4373500,
    originalNpmSha256: "070296adf0c3940fa75c1cb7dde8a5d3350c742fe8a1cd8f3e9e2cefead2080a", imports: 12, exports: 33,
    abiSHA256: "747f1b90e02b61451b53132b6a2ac4e893f26ef5c3f880ab08fe0c168fc6be5f" },
};

/** Read the real coordinator receipt, never caller assertions of success. All checks precede any copy. */
export function readQualifiedKernelReceipt(receiptPath = qualificationPath) {
  assert.equal(path.relative(path.resolve(qualificationPath), path.resolve(receiptPath)), "", "Only the pinned root receipt is accepted");
  const receiptBytes = fs.readFileSync(receiptPath);
  assert.equal(sum(receiptBytes), qualificationSHA256, "Root qualification receipt bytes changed");
  const receipt = JSON.parse(receiptBytes.toString("utf8"));
  for (const [key, value] of Object.entries({ status: "PASS_ACTUAL_CORE_TESTS_AND_ABI_ONLY", run: 48545014158, attempt: 1,
    source: producerSource, proposal: "ff0c63c3a1171a3a9b396e63ca99397d92507fed", job: 149146743090,
    artifact: 16406500552, artifactBytes: 10103613, artifactSHA256: "83991513704a21f342b4b58d6f7259d83c806a28b7fdd7ce080b01dcad9cb817",
    acceptedWholeArchives: 1, CRC: "PASS", members: 10, testsAndABIQualified: true,
    baselineClosureSHA256: baselineClosure, baselineFrontendSHA256: baselineFrontend,
    appSpeedup: "NOT_MEASURED", vendorReplacement: false, mainMerge: false, publication: false })) assert.equal(receipt[key], value, key);
  assert.deepEqual(receipt.tests.results.map(r => [r.passed, r.failed, r.ignored, r.measured]),
    [1, 1, 3, 5, 1, 1, 1, 2, 1, 1, 1, 46, 63].map(passed => [passed, 0, 0, 0]));
  assert.equal(receipt.tests.groups, 13); assert.equal(receipt.tests.passed, 127);
  assert.equal(receipt.tests.failed, 0); assert.equal(receipt.tests.ignored, 0); assert.equal(receipt.tests.newNamedTests, 4);
  assert.equal(receipt.tests.jobLogSHA256, "4e789b7b325250145b04f2d8ac41bd8f95b81276abddf7dfad8ecf2316618452");
  assert.equal(receipt.build.bronCommit, "4e982c3aea0065578604c3fe7727938533888f66");
  assert.equal(receipt.build.patchSha256, sourcePatch);
  assert.equal(receipt.build.rustc, "rustc 1.98.1 (48a229cea 2026-09-01)");
  assert.equal(receipt.build.wasmBindgen, "wasm-bindgen 0.2.129");
  assert.equal(receipt.build.wasmOpt, "wasm-opt version 132 (version_132)");
  assert.equal(receipt.guard.source, producerSource);
  assert.equal(receipt.guard.publication, false); assert.equal(receipt.guard.vendorReplacement, false);
  assert.equal(receipt.guard.stopAtUTC, "2026-12-10T14:35:00Z");
  assert(Date.parse(receipt.jobCompletedAtUTC) >= Date.parse(receipt.jobStartedAtUTC));
  assert(Date.parse(receipt.jobCompletedAtUTC) <= Date.parse(receipt.guard.workEndUTC));
  const archive = fs.readFileSync(archivePath);
  assert.equal(archive.length, receipt.artifactBytes); assert.equal(sum(archive), receipt.artifactSHA256);
  const buildPath = path.join(coreDirectory, "bouw.json"), buildBytes = fs.readFileSync(buildPath);
  assert.equal(sum(buildBytes), "488782ee3ade884e33e9846fc6c52802c9663a5ca3bc350db1de50d98b6e3c92");
  const actualBuild = JSON.parse(buildBytes.toString("utf8"));
  assert.deepEqual(actualBuild, receipt.build, "Actual build metadata differs from the qualified receipt");
  for (const kind of ["edit", "layout"]) {
    const kernel = receipt.kernels[kind], expected = kernelPins[kind];
    assert.deepEqual(receipt[kind], kernel, "Kernel role aliases disagree");
    for (const [key, value] of Object.entries(expected)) assert.equal(kernel[key], value, `${kind}.${key}`);
    assert.deepEqual(actualBuild.kernen[`docx_${kind}`], { sha256: expected.sha256, bytes: expected.bytes });
    assert.equal(path.relative(path.join(coreDirectory, `docx_${kind}_bg.wasm`), path.resolve(kernel.path)), "", "Wrong kernel path/role");
    const stat = fs.lstatSync(kernel.path); assert(stat.isFile() && !stat.isSymbolicLink());
    const bytes = fs.readFileSync(kernel.path);
    assert.equal(bytes.length, expected.bytes); assert.equal(sum(bytes), expected.sha256);
    assert.equal(bytes.subarray(0, 4).toString("hex"), "0061736d");
  }
  return { receipt, receiptPath, receiptSHA256: qualificationSHA256, archivePath, buildPath,
    actualBuild, buildMetadataSHA256: sum(buildBytes) };
}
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
export function materializeKernelAB(options) {
  assert(Object.keys(options).every(k => ["baseline", "target", "receiptPath", "outputReceiptPath"].includes(k)), "Caller qualification objects/booleans are not accepted");
  const { baseline, target, receiptPath } = options;
  const qualification = readQualifiedKernelReceipt(receiptPath);
  const qualified = qualification.receipt;
  const plan = baselinePlan(baseline), destination = localDirectory(target);
  const outputReceiptPath = localDirectory(options.outputReceiptPath ?? `${target}.receipt.json`);
  assert(!fs.existsSync(outputReceiptPath), "Retain earlier materialization receipts");
  assert(isParentRelative(path.relative(destination, outputReceiptPath)), "Receipt must be outside the served build");
  assert(isParentRelative(path.relative(plan.root, outputReceiptPath)), "Receipt must not modify the baseline");
  assert.equal(plan.files.length, 1081);
  assert.equal(plan.closureSHA256, baselineClosure, "Baseline changed since its read-only inventory");
  assert.equal(plan.frontendSHA256, baselineFrontend);
  const sourceMetadata = JSON.parse(fs.readFileSync("patches/tekstengine-nootnummering.json", "utf8"));
  assert.equal(sourceMetadata.patchSha256, "b40985c3ad03a53bb88d4f00147ec9a2f329f3e70d4aec0b6e48d15990a90cc0");
  assert.equal(sum(fs.readFileSync("patches/tekstengine-nootnummering.patch")), sourceMetadata.patchSha256);
  assert(!fs.existsSync(destination), "Never overwrite an existing diagnostic build");
  const belowBaseline = path.relative(plan.root, destination);
  assert(isParentRelative(belowBaseline), "Candidate cannot be inside the baseline");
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
  const receipt = { complete: true, privateOnly: true, notDistributable: true, filenamesRetainBaselineNames: true,
    reason: "Identical private frontend; only two qualified ABI-compatible WASM payloads differ. Fresh browser context and origin per run.",
    qualification, sourceMetadata, candidateBuildMetadata: qualification.actualBuild,
    candidateBuildMetadataSHA256: qualification.buildMetadataSHA256, baseline: plan, candidate };
  const bytes = Buffer.from(JSON.stringify(receipt, null, 2));
  fs.writeFileSync(outputReceiptPath, bytes, { flag: "wx" });
  return { receipt, receiptPath: outputReceiptPath, receiptSHA256: sum(bytes) };
}

/** Recheck the complete persisted copy and loaded-role expectations before every A/B child. */
export function readMaterializedAB(receiptPath, expectedSHA256) {
  assert.match(expectedSHA256, /^[0-9a-f]{64}$/);
  const file = localDirectory(receiptPath), bytes = fs.readFileSync(file);
  assert.equal(sum(bytes), expectedSHA256, "Materialization receipt changed");
  const stored = JSON.parse(bytes.toString("utf8"));
  assert.equal(stored.complete, true); assert.equal(stored.privateOnly, true); assert.equal(stored.notDistributable, true);
  const actualQualification = readQualifiedKernelReceipt();
  assert.deepEqual(stored.qualification, actualQualification);
  const sourceMetadata = JSON.parse(fs.readFileSync("patches/tekstengine-nootnummering.json", "utf8"));
  assert.deepEqual(stored.sourceMetadata, sourceMetadata);
  assert.equal(sum(fs.readFileSync("patches/tekstengine-nootnummering.patch")), sourcePatch);
  assert.deepEqual(stored.candidateBuildMetadata, actualQualification.actualBuild);
  assert.equal(stored.candidateBuildMetadataSHA256, actualQualification.buildMetadataSHA256);
  const baseline = baselinePlan(stored.baseline.root), candidate = inventoryBuild(stored.candidate.root);
  assert.equal(baseline.files.length, 1081); assert.equal(baseline.closureSHA256, baselineClosure);
  assert.equal(baseline.frontendSHA256, baselineFrontend); assert.equal(candidate.frontendSHA256, baselineFrontend);
  assert.deepEqual(stored.baseline, baseline); assert.deepEqual(stored.candidate, candidate);
  assert.deepEqual(candidate.files.map(f => f.name), baseline.files.map(f => f.name));
  for (const f of candidate.files) {
    const role = ["edit", "layout"].find(kind => baseline.kernels[kind].name === f.name);
    if (role) { assert.equal(f.sha256, kernelPins[role].sha256); assert.equal(f.bytes, kernelPins[role].bytes); }
    else assert.deepEqual(f, baseline.files.find(old => old.name === f.name));
  }
  return { receipt: stored, receiptPath: file, receiptSHA256: expectedSHA256, qualification: actualQualification };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv[2], "--plan", "CLI is read-only planning; no implicit materialization or run");
  const plan = baselinePlan(process.argv[3] ?? ".local/writer-paste-diagnostic");
  const output = ".local/writer-kernel-ab-baseline-plan.json";
  assert(!fs.existsSync(output), "Retain earlier planning receipts");
  fs.writeFileSync(output, JSON.stringify(plan, null, 2));
  console.log(JSON.stringify({ output, files: plan.files.length, frontendSHA256: plan.frontendSHA256, kernels: plan.kernels, materialized: false }));
}
