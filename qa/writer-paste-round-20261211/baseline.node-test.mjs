import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { authorize, sha256, PRIVATE_REF, BASELINE_APP, BASELINE_TREE } from "./authority.mjs";
import { purposePlan, validateConsumerResult } from "./run.mjs";
const now = Date.parse("2026-12-11T09:00:00Z"), h = "a".repeat(40);
const r = () => ({ ...JSON.parse(readFileSync(new URL("baseline435.pending.json", import.meta.url))), executionApproved: true, qaSource: h, qaTree: h, nonce: "b".repeat(32), manifestSha256: "c".repeat(64), fixtureSha256: "d".repeat(64),
  issuedAtUTC: "2026-12-11T08:59:30Z", startNotAfterUTC: "2026-12-11T09:04:30Z", stopAtUTC: "2026-12-11T10:00:00Z", inputStopAtUTC: "2026-12-11T09:50:00Z" });
const e = () => ({ CI: "true", GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME: "workflow_dispatch", GITHUB_RUN_ATTEMPT: "1", GITHUB_JOB: "writer-private", GITHUB_RUN_ID: "123", GITHUB_ACTOR: "jungle-diff", GITHUB_TRIGGERING_ACTOR: "jungle-diff", GITHUB_REPOSITORY: "OpenAEC-Foundation/open-office-studio", RUNNER_OS: "Linux", GITHUB_REF: PRIVATE_REF, GITHUB_SHA: h, GITHUB_WORKFLOW_SHA: h, GITHUB_WORKFLOW_REF: `OpenAEC-Foundation/open-office-studio/.github/workflows/office-tab-focus.yml@${PRIVATE_REF}`, WRITER_PURPOSE: "baseline435" });
const call = (request = r(), env = e()) => { const raw = Buffer.from(JSON.stringify(request)); return authorize({ raw, expectedHash: sha256(raw), env, now }); };
test("actual baseline authority accepts only explicit Linux source-instrumented diagnostic request", () => { const p = call(); assert.equal(p.request.appSource, BASELINE_APP); assert.equal(p.request.appTree, BASELINE_TREE); assert.equal(p.workEndMs - now, 35 * 60_000); });
for (const [k, v] of [["appSource", "e".repeat(40)], ["appTree", "e".repeat(40)], ["consumerPath", "qa/writer-433-production/case.mjs"], ["consumerSha256", "e".repeat(64)], ["macInputSha256", "e".repeat(64)], ["macFunctionalCDP", true], ["routeMinutes", 8], ["purpose", "observer435"]])
  test(`baseline actual authority rejects ${k} drift`, () => assert.throws(() => call({ ...r(), [k]: v })));
for (const os of ["Windows", "macOS"]) test(`baseline actual authority refuses ${os} before checkout`, () => assert.throws(() => call(r(), { ...e(), RUNNER_OS: os })));
test("baseline/acceptance workflow purpose mismatch is terminal", () => assert.throws(() => call(r(), { ...e(), WRITER_PURPOSE: "acceptance" })));
test("actual purpose planner keeps acceptance suites/routes identical and baseline comes first and only", () => {
  assert.deepEqual(purposePlan("acceptance"), { routes: ["/", "/office/"], kinds: ["tabs", "combination", "writer433435"], routeMs: 480_000, inputMs: 460_000, acceptance: true });
  assert.deepEqual(purposePlan("baseline435"), { routes: ["/"], kinds: ["writer435baseline"], routeMs: 320_000, inputMs: 300_000, acceptance: false });
  assert.throws(() => purposePlan("observer435"));
});
test("actual result gate accepts baseline contexts-only, retains stricter acceptance CDP cleanup and fails style failures", () => {
  assert.doesNotThrow(() => validateConsumerResult({ status: "passed", cleanup: { contextsClosed: true } }, "baseline435"));
  assert.throws(() => validateConsumerResult({ status: "passed", cleanup: { contextsClosed: true } }, "acceptance"));
  assert.doesNotThrow(() => validateConsumerResult({ status: "passed", cleanup: { contextsClosed: true, cdpSessionsDetached: true } }, "acceptance"));
  const failed = { status: "failed", error: "Prefix/plain contribution must stay plain", cleanup: { contextsClosed: true } };
  assert.throws(() => validateConsumerResult(failed, "baseline435")); assert.equal(failed.error, "Prefix/plain contribution must stay plain");
});
