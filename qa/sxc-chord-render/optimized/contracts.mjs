/** Split-checkout QA contracts. All application source/dependencies come from C2. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { readFile, readdir, lstat, realpath } from "node:fs/promises";
import { resolve, relative, sep, isAbsolute, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadClock } from "./budget.mjs";
export const HARNESS_ROOT = fileURLToPath(new URL("../../../", import.meta.url));
export const hash = b => createHash("sha256").update(b).digest("hex");
export const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
export function identity(root) {
  assert.equal(git(root, "status", "--porcelain"), "", "Checkout must be clean: " + root);
  return { source: git(root, "rev-parse", "HEAD"), tree: git(root, "rev-parse", "HEAD^{tree}") };
}
function inside(root, target) {
  const rel = relative(root, target);
  return !!rel && rel !== ".." && !rel.startsWith(".." + sep) && !isAbsolute(rel);
}
export async function bindCheckouts({ sourceRoot, harnessRoot, application, producer }) {
  assert(sourceRoot && harnessRoot, "Explicit application and harness roots required");
  const app = await realpath(resolve(sourceRoot)), qa = await realpath(resolve(harnessRoot));
  assert(app !== qa && !inside(app, qa) && !inside(qa, app), "Application and QA checkouts must be disjoint");
  assert.deepEqual(identity(app), application, "Application checkout is not the allocated C2");
  assert.deepEqual(identity(qa), producer, "QA checkout is not the reviewed producer");
  return { sourceRoot: app, harnessRoot: qa, application, producer };
}
function file(root, path) {
  assert(path && !isAbsolute(path) && !path.split(/[\\/]/).some(p => !p || p === "." || p === ".."), "Unsafe checkout-relative path");
  const target = resolve(root, path); assert(inside(root, target)); return target;
}
export const sourceFile = (ctx, path) => file(ctx.sourceRoot, path);
export const harnessFile = (ctx, path) => file(ctx.harnessRoot, path);
export async function checkPins(ctx, pins) {
  for (const [role, root] of [["application", ctx.sourceRoot], ["producer", ctx.harnessRoot]]) {
    assert(Object.keys(pins[role] ?? {}).length, "Missing " + role + " input pins");
    for (const [path, expected] of Object.entries(pins[role])) {
      const target = file(root, path);
      assert((await lstat(target)).isFile() && inside(root, await realpath(target)), "Pinned input is not an owned regular file");
      assert.equal(hash(await readFile(target)), expected, role + " input changed: " + path);
    }
  }
}
export async function allocation(path) {
  assert.equal(process.env.GITHUB_ACTIONS, "true", "Allocated disposable CI only");
  assert.equal(process.platform, "linux", "No local/native host use");
  assert(path && process.env.CHORD380_APP_ROOT, "Allocation and explicit CHORD380_APP_ROOT required");
  const raw = await readFile(path), a = JSON.parse(raw);
  assert.equal(a.approved, true, "Disabled until coordinator allocation");
  assert.equal(a.scope, "chord380-optimized-office-and-print-component");
  assert.equal(a.route, "/office/"); assert.equal(a.variant, "office");
  for (const k of ["source", "tree", "harnessSource", "harnessTree"]) assert.match(a[k] ?? "", /^[a-f0-9]{40}$/);
  const ctx = await bindCheckouts({ sourceRoot: process.env.CHORD380_APP_ROOT, harnessRoot: HARNESS_ROOT,
    application: { source: a.source, tree: a.tree }, producer: { source: a.harnessSource, tree: a.harnessTree } });
  assert.equal(await realpath(process.cwd()), ctx.sourceRoot, "Run with C2 application working directory");
  assert.equal(a.runId, process.env.GITHUB_RUN_ID); assert.equal(a.attempt, process.env.GITHUB_RUN_ATTEMPT);
  const bytes = await readFile(harnessFile(ctx, "qa/sxc-chord-render/optimized/review-manifest.json"));
  assert.equal(hash(bytes), a.reviewManifestSha256, "Reviewer manifest not allocated");
  const manifest = JSON.parse(bytes); assert.equal(manifest.executionApproved, false);
  assert.equal(manifest.schema, "chord380-split-proposal-review-v2");
  await checkPins(ctx, manifest.inputs);
  const budget = await loadClock(a, hash);
  return { ...ctx, value: a, sha256: hash(raw), manifest, budget,
    execution: { runId: process.env.GITHUB_RUN_ID, attempt: process.env.GITHUB_RUN_ATTEMPT,
      workflowHead: process.env.GITHUB_SHA, workflowRef: process.env.GITHUB_WORKFLOW_REF, jobName: process.env.GITHUB_JOB } };
}
export function localOutput(ctx, path) {
  const p = resolve(ctx.sourceRoot, path), rel = relative(ctx.sourceRoot, p);
  assert(!isAbsolute(rel) && rel.startsWith(".local" + sep) && !rel.split(sep).includes(".."), "Private C2 workspace output only");
  return p;
}
export function disjointOutputs(...paths) {
  for (let i = 0; i < paths.length; i++) for (let j = i + 1; j < paths.length; j++) {
    const a = resolve(paths[i]), b = resolve(paths[j]);
    assert(a !== b && !inside(a, b) && !inside(b, a), "QA output/receipt aliases a build or another output");
  }
}
export async function freshOutput(ctx, path) {
  const p = localOutput(ctx, path);
  await lstat(p).then(() => { throw Error("Output already exists; no overwrite"); }, e => { if (e.code !== "ENOENT") throw e; });
  let parent = resolve(p, "..");
  while (true) {
    try { const actual = await realpath(parent); assert.equal(actual, parent, "Output ancestor symlink rejected"); break; }
    catch (e) { if (e.code !== "ENOENT") throw e; parent = resolve(parent, ".."); }
  }
  return p;
}
export async function inventory(ctx, dir) {
  const root = localOutput(ctx, dir), files = {};
  assert(!(await lstat(root)).isSymbolicLink(), "Output symlink rejected");
  async function visit(at, prefix = "") {
    for (const e of (await readdir(at, { withFileTypes: true })).sort((a,b) => a.name.localeCompare(b.name))) {
      assert(!e.isSymbolicLink(), "Asset symlink rejected");
      const name = prefix + e.name, p = join(at, e.name);
      if (e.isDirectory()) await visit(p, name + "/");
      else { assert(e.isFile()); files[name] = hash(await readFile(p)); }
    }
  }
  await visit(root); assert(files["index.html"]); return files;
}
export function sourceRequire(ctx) {
  const require = createRequire(sourceFile(ctx, "package.json"));
  const checked = name => {
    const resolved = require.resolve(name);
    assert(inside(join(ctx.sourceRoot, "node_modules"), resolved), "Dependency must resolve from C2 node_modules");
    return resolved;
  };
  const load = name => { checked(name); return require(name); };
  load.resolve = checked;
  return load;
}
export async function withDeadline(action, label, milliseconds = 10000) {
  let timer;
  try { return await Promise.race([Promise.resolve().then(action), new Promise((_, reject) => {
    timer = setTimeout(() => reject(Error(label + " timed out")), milliseconds);
  })]); } finally { clearTimeout(timer); }
}
export const loadSourceModule = (ctx, path) => import(pathToFileURL(sourceFile(ctx, path)).href);
export const loadSourceDependency = (ctx, name) => import(pathToFileURL(sourceRequire(ctx).resolve(name)).href);
export function makePrintEntry(ctx, template) {
  const replacements = {
    __CHORD380_SOURCE_OBJECTS__: sourceFile(ctx, "src/rekenblad/tekenobjecten.ts"),
    __CHORD380_SOURCE_CANVAS__: sourceFile(ctx, "src/rekenblad/tekenobjectCanvas.ts"),
    __CHORD380_SOURCE_FIXTURE__: sourceFile(ctx, "qa/sxc-chord-render/fixtures/calcshapes-converted.xlsx") + "?url",
  };
  const imports = [...template.matchAll(/\bfrom\s+["']([^"']+)["']/g)].map(m => m[1]);
  assert.deepEqual(imports, Object.keys(replacements), "Unexpected/mixed print import");
  assert(!/\bimport\s*\(/.test(template), "Dynamic print template import rejected");
  for (const [marker, target] of Object.entries(replacements)) {
    const token = JSON.stringify(marker); assert.equal(template.split(token).length, 2, "Template import marker changed");
    template = template.replace(token, JSON.stringify(target.split(sep).join("/")));
  }
  assert(!template.includes("__CHORD380_SOURCE_") && !template.includes("__CHORD380_SOURCE_FIXTURE__"));
  return template;
}
export async function verifyPrint(ctx, dir, receiptPath) {
  const raw = await readFile(receiptPath), r = JSON.parse(raw);
  assert.equal(r.schema, "chord380-production-print-component-v2");
  assert.equal(r.outDir, relative(ctx.sourceRoot, localOutput(ctx, dir)).split(sep).join("/"));
  assert.equal(r.source, ctx.application.source); assert.equal(r.tree, ctx.application.tree);
  assert.deepEqual(r.producer, ctx.producer);
  assert.deepEqual(r.execution, ctx.execution);
  assert.deepEqual(r.productionImports, [sourceFile(ctx, "src/rekenblad/tekenobjecten.ts"), sourceFile(ctx, "src/rekenblad/tekenobjectCanvas.ts")], "Mixed/wrong production imports in receipt");
  assert.equal(r.lockSha256, hash(await readFile(sourceFile(ctx, "pnpm-lock.yaml")))) ;
  const entryRoot = localOutput(ctx, r.generatedInputDir);
  disjointOutputs(localOutput(ctx, dir), entryRoot);
  const expectedEntry = makePrintEntry(ctx, await readFile(harnessFile(ctx, "qa/sxc-chord-render/optimized/print/component.mjs"), "utf8"));
  const expectedHtml = await readFile(harnessFile(ctx, "qa/sxc-chord-render/optimized/print/index.html"));
  assert.equal(hash(await readFile(join(entryRoot, "component.mjs"))), hash(expectedEntry), "Generated print source is not exact C2 imports");
  assert.equal(r.generatedEntrySha256, hash(expectedEntry));
  assert.equal(hash(await readFile(join(entryRoot, "index.html"))), hash(expectedHtml));
  assert.equal(r.generatedHtmlSha256, hash(expectedHtml));
  await checkPins(ctx, r.inputs);
  assert.deepEqual(await inventory(ctx, dir), r.files, "Full print output changed");
  return { receipt: r, rawSha256: hash(raw) };
}

/** Installed on each context BEFORE page creation/navigation. Never success-mock. */
export async function installStaticFence(context, ownOrigin, attempts) {
  assert.equal(new URL(ownOrigin).origin, ownOrigin);
  await context.route("**/*", async route => {
    const request = route.request(), url = new URL(request.url());
    if (["http:", "https:"].includes(url.protocol) && url.origin !== ownOrigin) {
      const attempt = { url: url.href, method: request.method(), ownOrigin, decision: "abort-only" };
      attempts.push(attempt);
      try { await route.abort("blockedbyclient"); }
      catch (e) { attempt.abortError = String(e); throw e; }
      return;
    }
    await route.continue();
  });
}
