/** Adapted from reviewed qa/fix-round-20261210/own-command.mjs @ cd69a7a12a38fae819bdfa852d74d9e0d9e4cd85.
 * Source Git blob 8801413734e2a82f64bd02cae9a550aaccd3a443.
 * Same spawn-owned tree stop; adds hard output caps and drains pipes before final receipt. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
const hash = data => createHash("sha256").update(data).digest("hex");
const atomic = (file, value) => { const temp = file + ".tmp"; fs.writeFileSync(temp, JSON.stringify(value, null, 2)); fs.renameSync(temp, file); };
function killOwnedTree(child, deadlineEpochMs) {
  if (child.exitCode !== null || child.signalCode !== null) return { alreadyExited: true };
  if (process.platform === "win32") {
    const result = spawnSync(path.join(process.env.SystemRoot ?? "C:/Windows", "System32", "taskkill.exe"),
      ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, encoding: "utf8", timeout: Math.max(1, Math.min(3000, deadlineEpochMs - Date.now() - 250)) });
    return { method: "own child PID tree", status: result.status, error: result.error ? String(result.error) : null,
      stdout: result.stdout?.slice(0, 2048), stderr: result.stderr?.slice(0, 2048) };
  }
  try { process.kill(-child.pid, "SIGKILL"); return { method: "own detached process group", requested: true }; }
  catch (error) { return { method: "own detached process group", error: String(error) }; }
}
export function superviseWriterCommand({ command, args, cwd, env, startedEpochMs, deadlineEpochMs, receiptPath,
  cleanupReserveMs = 5000, outputCapBytes = 1048576, metadata = {} }) {
  assert(Number.isInteger(startedEpochMs) && deadlineEpochMs > Date.now() + cleanupReserveMs);
  assert(deadlineEpochMs - startedEpochMs <= 150000 && deadlineEpochMs > startedEpochMs);
  assert(Number.isInteger(outputCapBytes) && outputCapBytes > 0 && outputCapBytes <= 1048576);
  assert(cleanupReserveMs >= 3500 && cleanupReserveMs <= 20000);
  assert(!fs.existsSync(receiptPath), "Retain earlier supervisor receipts");
  const state = { ...metadata, status: "STARTING", supervisorPid: process.pid, startedEpochMs, deadlineEpochMs,
    ownedChildPid: null, timedOut: false, cancelled: false, outputLimit: false, stdoutBytes: 0, stderrBytes: 0 };
  atomic(receiptPath, state);
  const stdoutFile = receiptPath + ".stdout", stderrFile = receiptPath + ".stderr";
  const stdout = fs.openSync(stdoutFile, "wx"), stderr = fs.openSync(stderrFile, "wx");
  const child = spawn(command, args, { cwd, env, windowsHide: true, detached: process.platform !== "win32", stdio: ["ignore", "pipe", "pipe"] });
  state.ownedChildPid = child.pid ?? null; state.status = "RUNNING"; atomic(receiptPath, state);
  return new Promise(resolve => {
    let finished = false, rootExited = false;
    function output(chunk, stream, fd) {
      if (finished) return;
      const key = stream + "Bytes", keep = Math.max(0, Math.min(chunk.length, outputCapBytes - state[key]));
      if (keep) fs.writeSync(fd, chunk.subarray(0, keep));
      state[key] += keep;
      if (keep < chunk.length && !state.outputLimit) {
        state.outputLimit = true; state.status = "OUTPUT_LIMIT_STOPPING_OWN_TREE";
        if (!state.kill) state.kill = killOwnedTree(child, deadlineEpochMs);
        atomic(receiptPath, state);
      }
    }
    child.stdout.on("data", chunk => output(chunk, "stdout", stdout));
    child.stderr.on("data", chunk => output(chunk, "stderr", stderr));
    const finish = (code, signal, error) => {
      if (finished) return; finished = true; clearTimeout(stopTimer); clearTimeout(resolveTimer);
      process.off("SIGINT", cancel); process.off("SIGTERM", cancel);
      child.stdout.destroy(); child.stderr.destroy(); fs.closeSync(stdout); fs.closeSync(stderr);
      Object.assign(state, { exitCode: code, signal, error: error ? String(error) : null, ownedRootExitObserved: rootExited,
        status: state.timedOut ? "TIMEOUT" : state.cancelled ? "CANCELLED" : state.outputLimit ? "OUTPUT_LIMIT" : code === 0 ? "PASS" : "FAIL", finishedEpochMs: Date.now(),
        stdoutSha256: hash(fs.readFileSync(stdoutFile)), stderrSha256: hash(fs.readFileSync(stderrFile)) });
      atomic(receiptPath, state); child.unref(); resolve(state);
    };
    const stopTimer = setTimeout(() => {
      state.timedOut = true; state.status = "TIMEOUT_STOPPING_OWN_TREE"; state.stopEpochMs = Date.now();
      if (!state.kill) state.kill = killOwnedTree(child, deadlineEpochMs); atomic(receiptPath, state);
    }, Math.max(0, deadlineEpochMs - Date.now() - cleanupReserveMs));
    const resolveTimer = setTimeout(() => { state.cleanupUnconfirmed = !rootExited; finish(child.exitCode, child.signalCode, "Absolute supervisor deadline"); }, Math.max(0, deadlineEpochMs - Date.now() - 250));
    function cancel() { state.cancelled = true; state.status = "CANCELLED_STOPPING_OWN_TREE"; if (!state.kill) state.kill = killOwnedTree(child, deadlineEpochMs); atomic(receiptPath, state); }
    process.once("SIGINT", cancel); process.once("SIGTERM", cancel);
    child.once("error", error => finish(null, null, error));
    child.once("exit", () => { rootExited = true; });
    child.once("close", (code, signal) => finish(code, signal));
  });
}
