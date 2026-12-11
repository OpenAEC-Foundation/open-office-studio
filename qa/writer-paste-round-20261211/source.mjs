/** Two immutable checkouts; only this private parent and the reviewed Writer leaf may differ. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { sha256 } from "./authority.mjs";
export const allowed = p => p === ".github/workflows/office-tab-focus.yml" ||
  p.startsWith("qa/writer-paste-round-20261211/") || p.startsWith("qa/writer-433-production/") || p.startsWith("qa/writer-435-range/");
export function qualifyTrees(application, control) {
  assert(application instanceof Map && control instanceof Map && application.size > 0 && application.size <= 30_000 && control.size <= 30_000);
  const changes = []; let unchanged = 0;
  for (const [file, blob] of application) {
    if (control.get(file) === blob) { unchanged++; continue; }
    assert(allowed(file) && control.has(file), `Original app input changed/removed: ${file}`); changes.push(file);
    assert(/^100(?:644|755) blob /.test(control.get(file)), "Changed QA input must be a regular Git file");
  }
  for (const file of control.keys()) if (!application.has(file)) { assert(allowed(file), `Non-Writer QA addition: ${file}`); assert(/^100(?:644|755) blob /.test(control.get(file)), "New QA input must be a regular Git file"); changes.push(file); }
  return { unchanged, qaChanges: changes, productChanged: false };
}
export const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 }).trim();
export function tree(root, source) {
  const result = new Map();
  for (const row of execFileSync("git", ["ls-tree", "-r", "-z", source], { cwd: root, maxBuffer: 8 * 1024 * 1024 }).toString("utf8").split("\0").filter(Boolean)) {
    const at = row.indexOf("\t"); assert(at > 0); const file = row.slice(at + 1);
    assert(!result.has(file)); result.set(file, row.slice(0, at));
  }
  return result;
}
export function assertTextCheckout(actual, canonical) {
  assert(actual.equals(canonical) || actual.equals(Buffer.from(canonical.toString("utf8").replace(/\r?\n/g, "\r\n"))), "Checkout bytes are neither canonical Git LF nor its exact Windows CRLF representation");
}
export function qualifySources(appRoot, qaRoot, r) {
  for (const [root, commit, expectedTree] of [[appRoot, r.appSource, r.appTree], [qaRoot, r.qaSource, r.qaTree]]) {
    assert.equal(git(root, "rev-parse", "HEAD"), commit); assert.equal(git(root, "rev-parse", "HEAD^{tree}"), expectedTree);
    assert.equal(git(root, "status", "--porcelain"), "", "Tracked/untracked source must be clean");
  }
  const app = tree(appRoot, r.appSource), qa = tree(qaRoot, r.qaSource), result = qualifyTrees(app, qa);
  for (const p of ["package.json", "pnpm-lock.yaml", "scripts/writer-proefbuild.mjs"]) {
    assert.equal(app.get(p), qa.get(p)); assert.deepEqual(readFileSync(path.join(appRoot, p)), readFileSync(path.join(qaRoot, p)), `${p}: two checkouts must have identical actual dependency/builder bytes`);
  }
  const canonicalConsumer = execFileSync("git", ["show", `${r.qaSource}:${r.consumerPath}`], { cwd: qaRoot, maxBuffer: 2 * 1024 * 1024 });
  assert.equal(sha256(canonicalConsumer), r.consumerSha256);
  assertTextCheckout(readFileSync(path.join(qaRoot, r.consumerPath)), canonicalConsumer);
  if (r.purpose !== "baseline435") {
    const helperPath = "qa/writer-433-production/mac-input.mjs";
    const canonicalHelper = execFileSync("git", ["show", `${r.qaSource}:${helperPath}`], { cwd: qaRoot, maxBuffer: 512 * 1024 });
    assert.equal(sha256(canonicalHelper), r.macInputSha256);
    assertTextCheckout(readFileSync(path.join(qaRoot, helperPath)), canonicalHelper);
  }
  assert.equal(sha256(readFileSync(path.join(appRoot, r.fixturePath))), r.fixtureSha256);
  const manifestRaw = execFileSync("git", ["show", `${r.qaSource}:qa/writer-paste-round-20261211/manifest.json`], { cwd: qaRoot });
  assert.equal(sha256(manifestRaw), r.manifestSha256);
  const manifest = JSON.parse(manifestRaw);
  for (const entry of manifest.inputs) {
    const b = execFileSync("git", ["show", `${r.qaSource}:${entry.path}`], { cwd: qaRoot, maxBuffer: 4 * 1024 * 1024 });
    assert.equal(sha256(b), entry.sha256); assert.equal(b.length, entry.bytes);
    assertTextCheckout(readFileSync(path.join(qaRoot, entry.path)), b);
  }
  return { ...result, appSource: r.appSource, appTree: r.appTree, qaSource: r.qaSource, qaTree: r.qaTree,
    consumerSha256: r.consumerSha256, macInputSha256: r.macInputSha256, fixtureSha256: r.fixtureSha256, manifestSha256: r.manifestSha256,
    fullAppInputs: [...app].map(([file, object]) => ({ file, object })) };
}
