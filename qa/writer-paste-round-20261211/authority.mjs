/** Pure authorization/clock gate, embedded verbatim before the first checkout. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { appendFileSync, writeFileSync } from "node:fs";

export const PRIVATE_REF = "refs/heads/codex/writer435-diagnostic-20261211";
export const DAY = "2026-12-11";
export const BASELINE_APP = "bfedbe04ceb19c9017c3bf2221ff29515fc08a06";
export const BASELINE_TREE = "584cc2ef05650980e0376b625b6ce572ec9395b5";
const minute = 60_000;
const hex40 = x => typeof x === "string" && /^[a-f0-9]{40}$/.test(x);
const hex64 = x => typeof x === "string" && /^[a-f0-9]{64}$/.test(x);
export const sha256 = x => createHash("sha256").update(x).digest("hex");
function utc(value) {
  assert(typeof value === "string" && /^2026-12-11T\d\d:\d\d:\d\dZ$/.test(value), "Explicit allocation day and UTC seconds required");
  const ms = Date.parse(value);
  assert(Number.isFinite(ms) && new Date(ms).toISOString() === value.replace("Z", ".000Z"));
  return ms;
}
export function authorize({ raw, expectedHash, env, now = Date.now() }) {
  assert(Buffer.isBuffer(raw) && raw.length > 0 && raw.length <= 16_384);
  assert(hex64(expectedHash) && sha256(raw) === expectedHash, "Root-issued request bytes differ");
  const r = JSON.parse(raw);
  assert(r && !Array.isArray(r) && typeof r === "object");
  assert.deepEqual(Object.keys(r).sort(), ["schema", "purpose", "executionApproved", "native", "buildByConsumer", "main", "publication", "qaRef", "appSource", "appTree", "qaSource", "qaTree", "nonce", "manifestSha256", "consumerPath", "consumerSha256", "macInputSha256", "fixturePath", "fixtureSha256", "issuedAtUTC", "startNotAfterUTC", "stopAtUTC", "inputStopAtUTC", "workMinutes", "cleanupMinutes", "uploadMinutes", "routeMinutes", "macFunctionalCDP"].sort(), "Unknown/missing request field or input mode");
  assert.equal(r.purpose, "baseline435", "Observer branch grants no acceptance authority");
  assert.equal(env.WRITER_PURPOSE, r.purpose, "Workflow and root request purpose differ");
  assert.equal(r.schema, "writer-paste-round-20261211-v1");
  assert.equal(r.executionApproved, true, "Tracked templates grant no authority");
  assert.equal(r.native, false); assert.equal(r.buildByConsumer, false);
  assert.equal(r.main, false); assert.equal(r.publication, false);
  assert.equal(env.CI, "true"); assert.equal(env.GITHUB_ACTIONS, "true");
  assert.equal(env.GITHUB_EVENT_NAME, "workflow_dispatch");
  assert.equal(env.GITHUB_RUN_ATTEMPT, "1");
  assert.equal(env.GITHUB_JOB, "writer-private"); assert(/^[1-9][0-9]*$/.test(env.GITHUB_RUN_ID ?? ""));
  assert.equal(env.GITHUB_ACTOR, "jungle-diff"); assert.equal(env.GITHUB_TRIGGERING_ACTOR, "jungle-diff");
  assert.equal(env.GITHUB_REPOSITORY, "OpenAEC-Foundation/open-office-studio");
  assert(["Linux", "Windows", "macOS"].includes(env.RUNNER_OS), "Unknown platform");
  assert.equal(env.GITHUB_REF, PRIVATE_REF); assert.equal(r.qaRef, PRIVATE_REF);
  assert(hex40(r.appSource) && hex40(r.appTree) && hex40(r.qaSource) && hex40(r.qaTree));
  assert.equal(env.GITHUB_SHA, r.qaSource);
  assert.equal(env.GITHUB_WORKFLOW_SHA, r.qaSource);
  assert.equal(env.GITHUB_WORKFLOW_REF, `${env.GITHUB_REPOSITORY}/.github/workflows/office-tab-focus.yml@${PRIVATE_REF}`);
  assert(typeof r.nonce === "string" && /^[a-f0-9]{32}$/.test(r.nonce));
  assert(hex64(r.manifestSha256) && hex64(r.consumerSha256) && hex64(r.fixtureSha256));
  if (r.purpose === "baseline435") {
    assert.equal(env.RUNNER_OS, "Linux", "Baseline435 has a fixed Linux-only matrix");
    assert.equal(r.appSource, BASELINE_APP); assert.equal(r.appTree, BASELINE_TREE);
    assert.equal(r.consumerPath, "qa/writer-435-range/case.mjs");
    assert.equal(r.consumerSha256, "143d2b03fcfa6231a530c377f141d5533041008d5ca7474155a48c6b4eb03259", "Only the exact reviewed 88aa baseline module is allowed");
    assert.equal(r.macInputSha256, null); assert.equal(r.macFunctionalCDP, false);
  } else {
    assert(hex64(r.macInputSha256)); assert.equal(r.consumerPath, "qa/writer-433-production/case.mjs");
  }
  assert.equal(r.fixturePath, "public/templates/nieuw.docx");
  assert.equal(r.workMinutes, 35); assert.equal(r.cleanupMinutes, 5); assert.equal(r.uploadMinutes, 3);
  assert.equal(r.routeMinutes, r.purpose === "baseline435" ? 5 : 8);
  assert(typeof r.macFunctionalCDP === "boolean");
  if (env.RUNNER_OS === "macOS") assert.equal(r.macFunctionalCDP, true, "Mac functional lane must be explicitly opted in; native chord control is DISABLED in this parent");
  const issued = utc(r.issuedAtUTC), startNotAfter = utc(r.startNotAfterUTC), stop = utc(r.stopAtUTC), inputStop = utc(r.inputStopAtUTC);
  assert(Number.isFinite(now) && new Date(now).toISOString().startsWith(DAY));
  assert(issued <= now && now <= startNotAfter && startNotAfter <= issued + 5 * minute, "Stale/future allocation or queue reserve unavailable");
  assert(stop <= Date.parse(`${DAY}T14:10:00Z`) && inputStop <= Date.parse(`${DAY}T14:00:00Z`));
  assert(inputStop <= stop && now + 35 * minute <= inputStop, "Full original work budget must fit before input winddown");
  assert(now + 43 * minute <= stop, "Full work, cleanup and upload reserve do not fit; stop before checkout");
  return { schema: "writer-paste-clock-v1", requestSha256: expectedHash, request: r,
    firstStepAtMs: now, workEndMs: now + 35 * minute, cleanupEndMs: now + 40 * minute,
    uploadEndMs: now + 43 * minute, absoluteEndMs: stop,
    run: env.GITHUB_RUN_ID, attempt: 1, qaSource: r.qaSource };
}
export function checkClock(plan, { now = Date.now(), phase = "work", minimumMs = 0 } = {}) {
  assert(Number.isFinite(now) && now >= plan.firstStepAtMs && new Date(now).toISOString().startsWith(DAY));
  assert(["work", "cleanup", "upload"].includes(phase));
  assert(Number.isFinite(minimumMs) && minimumMs >= 0);
  assert.equal(plan.workEndMs - plan.firstStepAtMs, 35 * minute);
  assert.equal(plan.cleanupEndMs - plan.workEndMs, 5 * minute);
  assert.equal(plan.uploadEndMs - plan.cleanupEndMs, 3 * minute);
  assert(plan.uploadEndMs <= plan.absoluteEndMs && plan.absoluteEndMs <= Date.parse(`${DAY}T14:10:00Z`));
  const end = phase === "work" ? plan.workEndMs : phase === "cleanup" ? plan.cleanupEndMs : plan.uploadEndMs;
  assert(now + minimumMs < end, `Original ${phase} clock expired or full reserve missing`);
  return end;
}
export function verifyPersistedPlan(plan, { raw, expectedHash, env, now = Date.now(), phase = "work", minimumMs = 0 }) {
  const verified = authorize({ raw, expectedHash, env, now: plan.firstStepAtMs });
  assert.deepEqual(plan, verified, "Persisted first-step clock/authority was modified");
  checkClock(plan, { now, phase, minimumMs }); return plan;
}

// BEGIN BOOTSTRAP CALL
if (process.env.WRITER_BOOTSTRAP === "1") {
  const raw = Buffer.from(process.env.WRITER_REQUEST_BASE64 ?? "", "base64");
  assert.equal(raw.toString("base64"), process.env.WRITER_REQUEST_BASE64, "Non-canonical request transport");
  const plan = authorize({ raw, expectedHash: process.env.WRITER_REQUEST_SHA256, env: process.env });
  assert(process.env.RUNNER_TEMP && process.env.GITHUB_ENV);
  const file = `${process.env.RUNNER_TEMP}/writer-paste-allocation.json`;
  const rawFile = `${process.env.RUNNER_TEMP}/writer-paste-root-request.json`;
  writeFileSync(file, JSON.stringify(plan, null, 2) + "\n", { flag: "wx" });
  writeFileSync(rawFile, raw, { flag: "wx" });
  appendFileSync(process.env.GITHUB_ENV, `WRITER_ALLOCATION_FILE=${file}\nWRITER_ROOT_REQUEST_FILE=${rawFile}\nWRITER_APP_SOURCE=${plan.request.appSource}\n`);
  console.log(JSON.stringify({ requestSha256: plan.requestSha256, firstStepAtMs: plan.firstStepAtMs,
    workEndMs: plan.workEndMs, cleanupEndMs: plan.cleanupEndMs, uploadEndMs: plan.uploadEndMs }));
}
