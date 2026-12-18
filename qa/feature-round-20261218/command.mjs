/** Fixed parent commands, using the unchanged reviewed own-child supervisor. */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadPlan } from "./plan.mjs";
import { checkClock } from "./authority.mjs";
import { qualifySources } from "./source.mjs";
import { superviseOwnCommand } from "./own-command.mjs";
export function commandSpec(kind, appRoot, qaRoot) {
  // Fixed Bash argv also resolves pnpm's shell shim on Windows; never spawn a .cmd as an executable.
  const pnpm = args => ({ command: "bash", args: ["-e", "-c", "exec pnpm " + args.join(" ")] });
  const choices = {
    "control-install": {...pnpm(["install","--frozen-lockfile","--ignore-scripts"]),cwd:qaRoot,minimumMs:21*60_000},
    "control-browser-install": {...pnpm(["exec","playwright","install","--with-deps","chromium"]),cwd:qaRoot,minimumMs:21*60_000},
    "control-checks": {command:process.execPath,args:["--test","--test-reporter=tap","qa/feature-round-20261218/select-control.checks.mjs","qa/feature-round-20261218/entry.checks.mjs"],cwd:qaRoot,minimumMs:21*60_000},
    "app-install": { ...pnpm(["install", "--frozen-lockfile", "--ignore-scripts"]), cwd: appRoot, minimumMs: 21 * 60_000 },
    "qa-install": { ...pnpm(["install", "--offline", "--frozen-lockfile", "--ignore-scripts"]), cwd: qaRoot, minimumMs: 21 * 60_000 },
    "preflight-objects": { command: "git", args: ["fetch", "--depth=8", "--no-tags", "--no-recurse-submodules", "--no-write-fetch-head", "origin", "747f0bc7244a5d56bdaceaa6374f2b4d4df74eea", "9074b1e686bf1942625378339ba0f49fb80bd31e", "c6e18772afb2b562958d830f0b35d887b4df84ce", "f311b7e5daefca656895304732749cd45d55a25e"], cwd: qaRoot, minimumMs: 21 * 60_000 },
    "parent-checks": { command: process.execPath, args: ["--test", "--test-reporter=tap", "qa/feature-round-20261218/contract.checks.mjs", "qa/feature-round-20261218/build-options.checks.mjs", "qa/feature-round-20261218/entry.checks.mjs", "qa/feature-round-20261218/independence.checks.mjs"], cwd: qaRoot, minimumMs: 21 * 60_000 },
    "browser-install": { ...pnpm(["exec", "playwright", "install", "--with-deps", "chromium"]), cwd: appRoot, minimumMs: 21 * 60_000 },
    "build-root": { command: process.execPath, args: ["scripts/writer-proefbuild.mjs", "build", ".local/feature-round-dist", "/"], cwd: appRoot, minimumMs: 19.5 * 60_000 },
    "build-hosted": { command: process.execPath, args: ["scripts/writer-proefbuild.mjs", "build", ".local/feature-round-dist-hosted", "/office/"], cwd: appRoot, minimumMs: 19.5 * 60_000 },
  };
  assert(["control-install","control-browser-install","control-checks"].includes(kind),"Only synthetic control setup commands permitted");
  assert(Object.hasOwn(choices, kind), "No arbitrary child command"); return choices[kind];
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [kind, appArg] = process.argv.slice(2); assert.equal(process.argv.length, 4);
  const appRoot = path.resolve(appArg), qaRoot = path.resolve(fileURLToPath(new URL("../..", import.meta.url))), plan = loadPlan();
  const spec = commandSpec(kind, appRoot, qaRoot); checkClock(plan, { minimumMs: spec.minimumMs });
  qualifySources(appRoot, qaRoot, plan.request,{deadlineEpochMs:plan.workEndMs});
  const output = path.join(qaRoot, ".local/feature-round-parent"); await fs.mkdir(output, { recursive: true });
  const result = await superviseOwnCommand({ ...spec, env: { ...process.env, OFFICE_TEST_SOURCE: plan.request.appSource },
    deadlineEpochMs: plan.workEndMs, receiptPath: path.join(output, `${kind}-supervisor.json`), metadata: { kind, appSource: plan.request.appSource, qaSource: plan.request.qaSource, requestSha256: plan.requestSha256 } });
  assert.equal(result.status, "PASS"); assert.equal(result.ownedRootExitObserved, true);
  assert.equal(result.timedOut, false); assert.equal(result.signal, null); checkClock(plan);
  qualifySources(appRoot, qaRoot, plan.request,{deadlineEpochMs:plan.workEndMs});
}
