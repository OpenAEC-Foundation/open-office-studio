import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { superviseOwnCommand } from "./own-command.mjs";
await mkdir(".local/own-command-controls", { recursive: true });
const out = await mkdtemp(resolve(".local/own-command-controls/test-"));
test("observes an actual natural own child exit with retained output", async () => {
  const receiptPath = join(out, "natural.json");
  const result = await superviseOwnCommand({ command: process.execPath,
    args: ["-e", 'process.stdout.write("own-control");'], cwd: process.cwd(), env: process.env,
    deadlineEpochMs: Date.now() + 7000, receiptPath });
  assert.equal(result.status, "PASS");
  assert.equal(result.exitCode, 0); assert.equal(result.signal, null);
  assert.equal(result.ownedRootExitObserved, true); assert.equal(result.timedOut, false);
  assert.equal(await readFile(receiptPath + ".stdout", "utf8"), "own-control");
});
test("absolute timeout fails and stops only the actual newly spawned child", async () => {
  const result = await superviseOwnCommand({ command: process.execPath,
    args: ["-e", "setInterval(()=>{},1000)"], cwd: process.cwd(), env: process.env,
    deadlineEpochMs: Date.now() + 6500, receiptPath: join(out, "timeout.json") });
  assert.equal(result.status, "TIMEOUT"); assert.equal(result.timedOut, true);
  assert.equal(result.ownedRootExitObserved, true);
  assert.notEqual(result.ownedChildPid, process.pid);
  assert.throws(() => process.kill(result.ownedChildPid, 0));
});
