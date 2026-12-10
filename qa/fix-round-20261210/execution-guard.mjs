import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

/** Reserve cleanup before accepting a bounded manual CI allocation. */
export function executionPlan({ nowMs, stopAtUTC, source, actualSource, workMinutes, cleanupMinutes }) {
  assert(Number.isFinite(nowMs));
  assert(/^[a-f0-9]{40}$/.test(source));
  assert.equal(actualSource, source, "The checked-out source differs from the allocation");
  assert(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(stopAtUTC), "An explicit UTC stop is required");
  const stop = Date.parse(stopAtUTC);
  assert(Number.isFinite(stop) && new Date(stop).toISOString() === stopAtUTC.replace("Z", ".000Z"));
  assert(Number.isInteger(workMinutes) && workMinutes >= 1 && workMinutes <= 120);
  assert(Number.isInteger(cleanupMinutes) && cleanupMinutes >= 1 && cleanupMinutes <= 20);
  assert(stop > nowMs && stop - nowMs <= 24 * 60 * 60 * 1000, "Allocation is expired or too far in the future");
  const latestWorkEnd = stop - cleanupMinutes * 60_000;
  assert(nowMs + workMinutes * 60_000 <= latestWorkEnd, "Insufficient full work and cleanup reserve; do not start");
  const workEnd = Math.min(latestWorkEnd, nowMs + workMinutes * 60_000);
  return { source, checkedAtUTC: new Date(nowMs).toISOString(), stopAtUTC,
    workEndUTC: new Date(workEnd).toISOString(), workMinutes, cleanupMinutes };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  assert.equal(process.argv.length, 4, "Usage: execution-guard.mjs <work-minutes> <cleanup-minutes>; explicit QA env is required");
  if (process.env.GITHUB_ACTIONS === "true") {
    assert.equal(process.env.GITHUB_EVENT_NAME, "workflow_dispatch", "A bounded manual allocation is required");
    assert.equal(process.env.GITHUB_RUN_ATTEMPT, "1", "Do not reuse an allocation for a rerun");
  }
  const actualSource = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  assert.equal(execFileSync("git", ["status", "--porcelain"], { encoding: "utf8" }).trim(), "", "CI source must be clean");
  const plan = executionPlan({ nowMs: Date.now(), stopAtUTC: process.env.QA_STOP_AT_UTC ?? "",
    source: process.env.QA_EXPECTED_SOURCE ?? "", actualSource,
    workMinutes: Number(process.argv[2]), cleanupMinutes: Number(process.argv[3]) });
  if (process.env.GITHUB_ENV) appendFileSync(process.env.GITHUB_ENV,
    `QA_WORK_END_UTC=${plan.workEndUTC}\nQA_FINAL_STOP_UTC=${plan.stopAtUTC}\n`);
  console.log(JSON.stringify(plan));
}
