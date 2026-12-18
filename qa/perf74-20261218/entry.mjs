import assert from "node:assert/strict";
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { authorize } from "./authority.mjs";
import { available, read, prepareRust, toolchain } from "./checks.mjs";
import { superviseOwnCommand } from "./own-command.mjs";

const cwd = process.cwd(),
  evidence = resolve("../evidence");
const clock = read(evidence + "/clock.json");
assert.deepEqual(clock, authorize(process.env, clock.firstStep));
const r = clock.request;
assert.equal(process.platform, "linux");
assert.equal(process.version.split(".")[0], "v24");
for (const [dir, source, tree] of [
  [".", r.appSource, r.appTree],
  ["../qa-source", r.qaSource, r.qaTree],
]) {
  const git = (...args) =>
    execFileSync("git", args, {
      cwd: dir,
      encoding: "utf8",
      timeout: 5000,
    }).trim();
  assert.equal(git("rev-parse", "HEAD"), source);
  assert.equal(git("rev-parse", "HEAD^{tree}"), tree);
  assert.equal(git("status", "--porcelain"), "");
}
const { PERF_REQUEST, PERF_HASH, ...env } = process.env;
const meta = {
  source: r.appSource,
  tree: r.appTree,
  qaSource: r.qaSource,
  qaTree: r.qaTree,
  node: process.version,
};
async function run(label, command, args, measurement = false) {
  const time = Date.now();
  assert(time >= clock.firstStep && time < clock.workEnd - 15000);
  const state = await superviseOwnCommand({
    command,
    args,
    cwd,
    env: {
      ...env,
      OFFICE_TEST_SOURCE: r.appSource,
      RUSTUP_TOOLCHAIN: toolchain,
    },
    metadata: { ...meta, label, toolchain, availableKiB: available() },
    receiptPath: resolve(evidence, label + ".json"),
    deadlineEpochMs: measurement ? clock.cleanupEnd - 10000 : clock.workEnd,
    cleanupReserveMs: 10000,
  });
  if (state.status !== "PASS") {
    console.error(
      readFileSync(resolve(evidence, label + ".json.stderr"), "utf8").slice(
        -2000,
      ),
    );
    throw Error(label + ": " + state.status);
  }
  assert(state.ownedRootExitObserved && !state.timedOut && !state.signal);
  return readFileSync(resolve(evidence, label + ".json.stdout"), "utf8");
}
await run("contracts", "node", ["--test", ".local/qa/contract.test.mjs"]);
await prepareRust(run);
await run("dependencies", "pnpm", [
  "install",
  "--frozen-lockfile",
  "--ignore-scripts",
]);
await run("chromium", "pnpm", [
  "exec",
  "playwright",
  "install",
  "--with-deps",
  "chromium",
]);
await run("fixture", "python3", ["scripts/maak-rekenbladprestatie.py"]);
copyFileSync(
  ".local/prestatie/rekenbladen/manifest.json",
  evidence + "/fixture-manifest.json",
);
await run("frontend", "node", [
  "scripts/writer-proefbuild.mjs",
  "build",
  ".local/dist74",
  "/office/",
]);
copyFileSync(".local/dist74.build.json", evidence + "/frontend-receipt.json");
assert(
  Date.now() + 16 * 60000 <= clock.workEnd,
  "Not enough work time left for a full probe",
);
await run("measurement", "node", [".local/qa/measure.mjs"], true);
assert(Date.now() < clock.cleanupEnd);
assert.equal(read(evidence + "/result.json").status, "PASS");
writeFileSync(
  evidence + "/completion.json",
  JSON.stringify({ ...meta, completedAt: Date.now() }),
  { flag: "wx" },
);
