/** Disabled-until-allocated frontend QA contracts; no app/model instrumentation. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile, readdir, lstat, realpath } from "node:fs/promises";
import { resolve, relative, sep, isAbsolute, join } from "node:path";
export const hash = b => createHash("sha256").update(b).digest("hex");
export const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
export function identity() {
  assert.equal(git("status", "--porcelain"), "", "QA requires clean exact source");
  return { source: git("rev-parse", "HEAD"), tree: git("rev-parse", "HEAD^{tree}") };
}
export async function allocation(path) {
  assert.equal(process.env.GITHUB_ACTIONS, "true", "Allocated disposable CI only");
  assert.equal(process.platform, "linux", "No local/native host use");
  assert(path, "Explicit reviewed allocation JSON is required");
  const raw = await readFile(path), a = JSON.parse(raw);
  assert.equal(a.approved, true, "Disabled until coordinator allocation");
  assert.equal(a.scope, "chord380-optimized-office-and-print-component");
  assert.equal(a.route, "/office/");
  assert.equal(a.variant, "office");
  for (const key of ["source", "tree"]) assert.match(a[key] ?? "", /^[a-f0-9]{40}$/);
  assert.deepEqual(identity(), { source: a.source, tree: a.tree });
  assert.equal(a.runId, process.env.GITHUB_RUN_ID, "Own allocated runner required");
  assert.equal(a.attempt, process.env.GITHUB_RUN_ATTEMPT);
  const manifestBytes = await readFile("qa/sxc-chord-render/optimized/review-manifest.json");
  assert.equal(hash(manifestBytes), a.reviewManifestSha256, "Reviewer manifest not allocated");
  const manifest = JSON.parse(manifestBytes);
  assert.equal(manifest.executionApproved, false, "Manifest records preparation only; allocation enables execution");
  assert(Object.keys(manifest.files).length > 12, "Complete reviewed QA/source pins required");
  for (const [p, expected] of Object.entries(manifest.files))
    assert.equal(hash(await readFile(p)), expected, "Reviewed QA/source bytes changed: " + p);
  return { value: a, sha256: hash(raw) };
}
export function localOutput(path) {
  const p = resolve(path), rel = relative(process.cwd(), p);
  assert(!isAbsolute(rel) && rel.startsWith(".local" + sep) && !rel.split(sep).includes(".."), "Private workspace output only");
  return p;
}
export async function freshOutput(path) {
  const p = localOutput(path);
  await lstat(p).then(() => { throw Error("Output already exists; no overwrite"); }, e => { if (e.code !== "ENOENT") throw e; });
  let parent = resolve(p, "..");
  while (true) {
    try { const actual = await realpath(parent); assert.equal(actual, parent, "Output ancestor symlink rejected"); break; }
    catch (e) { if (e.code !== "ENOENT") throw e; parent = resolve(parent, ".."); }
  }
  return p;
}
export async function inventory(dir) {
  const root = localOutput(dir), files = {};
  assert(!(await lstat(root)).isSymbolicLink(), "Output symlink rejected");
  async function visit(at, prefix = "") {
    for (const e of (await readdir(at, { withFileTypes: true })).sort((a,b) => a.name.localeCompare(b.name))) {
      assert(!e.isSymbolicLink(), "Asset symlink rejected");
      const name = prefix + e.name, p = join(at, e.name);
      if (e.isDirectory()) await visit(p, name + "/");
      else { assert(e.isFile()); files[name] = hash(await readFile(p)); }
    }
  }
  await visit(root); assert(files["index.html"], "Static output requires index.html");
  return files;
}
export async function verifyPrint(dir, receiptPath, approved) {
  const raw = await readFile(receiptPath), r = JSON.parse(raw);
  assert.equal(r.schema, "chord380-production-print-component-v1");
  assert.equal(r.outDir, relative(process.cwd(), localOutput(dir)).split(sep).join("/"));
  assert.equal(r.source, approved.source); assert.equal(r.tree, approved.tree);
  assert.equal(r.lockSha256, hash(await readFile("pnpm-lock.yaml")));
  for (const [p, expected] of Object.entries(r.inputs)) assert.equal(hash(await readFile(p)), expected, "Print input changed: " + p);
  assert.deepEqual(await inventory(dir), r.files, "Full print output changed");
  return { receipt: r, rawSha256: hash(raw) };
}
