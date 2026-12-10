import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const allowed = p => p === ".github/workflows/office-tab-focus.yml" || [
  "qa/fix-round-20261210/", "qa/dialog-keyboard-20261210/", "qa/writer-433-production/",
  "qa/paste-special-20261210/", "qa/presentation-objects-20261210/",
].some(prefix => p.startsWith(prefix));

export function qualifyTrees(application, control) {
  assert(application instanceof Map && control instanceof Map);
  assert(application.size > 0 && application.size <= 30000 && control.size <= 30000);
  let unchanged = 0;
  const qaChanges = [];
  for (const [file, blob] of application) {
    if (control.get(file) === blob) { unchanged++; continue; }
    assert(allowed(file) && control.has(file), `Original app file changed or removed: ${file}`);
    qaChanges.push(file);
  }
  for (const file of control.keys()) if (!application.has(file)) {
    assert(allowed(file), `New non-QA file: ${file}`); qaChanges.push(file);
  }
  return { unchanged, qaChanges, productChanged: false };
}

export function gitTree(cwd, source) {
  const raw = execFileSync("git", ["ls-tree", "-r", "-z", source], { cwd, maxBuffer: 8 * 1024 * 1024 }).toString("utf8");
  const result = new Map();
  for (const row of raw.split("\0").filter(Boolean)) {
    const at = row.indexOf("\t"); assert(at > 0);
    const file = row.slice(at + 1), blob = row.slice(0, at);
    assert(!result.has(file)); result.set(file, blob);
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [app, appSource, qaSource] = process.argv.slice(2);
  assert.equal(process.argv.length, 5);
  for (const source of [appSource, qaSource]) assert(/^[a-f0-9]{40}$/.test(source));
  const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  assert.equal(git(app, "rev-parse", "HEAD"), appSource); assert.equal(git(process.cwd(), "rev-parse", "HEAD"), qaSource);
  for (const cwd of [app, process.cwd()]) assert.equal(git(cwd, "status", "--porcelain"), "");
  console.log(JSON.stringify({ appSource, qaSource, ...qualifyTrees(gitTree(app, appSource), gitTree(process.cwd(), qaSource)) }));
}
