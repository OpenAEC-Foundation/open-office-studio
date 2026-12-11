/** Actual temp Git trees and files exercise the real full source/consumer manifest guard. No browser/SDK. */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { qualifySources } from "./source.mjs";
import { sha256 } from "./authority.mjs";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "writer-parent-source-")), app = path.join(root, "app"), qa = path.join(root, "qa");
after(() => { assert.equal(path.dirname(root), path.resolve(os.tmpdir())); assert(path.basename(root).startsWith("writer-parent-source-")); fs.rmSync(root, { recursive: true, force: true }); });
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const put = (cwd, p, text) => { fs.mkdirSync(path.dirname(path.join(cwd, p)), { recursive: true }); fs.writeFileSync(path.join(cwd, p), text); };
fs.mkdirSync(app); git(app, "init", "-q"); git(app, "config", "user.name", "Pure guard control"); git(app, "config", "user.email", "control@example.invalid"); git(app, "config", "core.autocrlf", "false");
for (const p of ["package.json", "pnpm-lock.yaml", "scripts/writer-proefbuild.mjs"]) put(app, p, "fixed\n");
put(app, ".gitignore", ".local/\n"); put(app, "public/templates/nieuw.docx", "binary fixture control");
git(app, "add", "."); git(app, "commit", "-qm", "app"); const appSource = git(app, "rev-parse", "HEAD"), appTree = git(app, "rev-parse", "HEAD^{tree}");
git(root, "-c", "core.autocrlf=false", "clone", "--quiet", "--no-hardlinks", app, qa); git(qa, "config", "user.name", "Pure guard control"); git(qa, "config", "user.email", "control@example.invalid"); git(qa, "config", "core.autocrlf", "false");
const consumerPath = "qa/writer-433-production/case.mjs", helperPath = "qa/writer-433-production/mac-input.mjs", guardPath = "qa/writer-paste-round-20261211/example.mjs";
put(qa, consumerPath, "export function runWriter433() {}\n"); put(qa, helperPath, "export const fixed = true;\n"); put(qa, guardPath, "export const guard = true;\n");
const m = Buffer.from(JSON.stringify({ inputs: [{ path: guardPath, bytes: fs.readFileSync(path.join(qa, guardPath)).length, sha256: sha256(fs.readFileSync(path.join(qa, guardPath))) }] }));
put(qa, "qa/writer-paste-round-20261211/manifest.json", m); git(qa, "add", "."); git(qa, "commit", "-qm", "qa only");
const r = { appSource, appTree, qaSource: git(qa, "rev-parse", "HEAD"), qaTree: git(qa, "rev-parse", "HEAD^{tree}"), consumerPath, consumerSha256: sha256(fs.readFileSync(path.join(qa, consumerPath))), macInputSha256: sha256(fs.readFileSync(path.join(qa, helperPath))), fixturePath: "public/templates/nieuw.docx", fixtureSha256: sha256(fs.readFileSync(path.join(app, "public/templates/nieuw.docx"))), manifestSha256: sha256(m) };
test("actual complete immutable two-checkout Git/source/fixture/consumer/manifest control passes", () => { const x = qualifySources(app, qa, r); assert.equal(x.productChanged, false); assert.equal(x.unchanged, 5); assert.equal(x.fullAppInputs.length, 5); });
for (const [key, value] of [["appTree", "a".repeat(40)], ["qaTree", "a".repeat(40)], ["consumerSha256", "a".repeat(64)], ["macInputSha256", "a".repeat(64)], ["fixtureSha256", "a".repeat(64)], ["manifestSha256", "a".repeat(64)]])
  test(`actual source function refuses ${key} mutation`, () => assert.throws(() => qualifySources(app, qa, { ...r, [key]: value })));
test("actual source function refuses dirty app before dependency/install/input work", () => {
  put(app, "package.json", "changed\n"); try { assert.throws(() => qualifySources(app, qa, r)); } finally { put(app, "package.json", "fixed\n"); }
});
