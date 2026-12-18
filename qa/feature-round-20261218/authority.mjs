/** Pure authorization/clock gate, embedded verbatim before the first checkout. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { appendFileSync, writeFileSync } from "node:fs";

export const PRIVATE_REF = "refs/heads/codex/mac-select-control-20261218";
export const DAY = "2026-12-18";
export const APP_SOURCE = "747f0bc7244a5d56bdaceaa6374f2b4d4df74eea";
export const APP_TREE = "c7bc319ecce3e49001aeb7e8eecec6d4cc6b39fb";
export const CONTROL_SHA256='f1ae5ed1915fd4c2f36330dab4ba436b59018ca2c75edc7b6c9c03ae0fa4ba85';
export const CONTROL_REVIEW_SHA256='cc6068d28596302c57129a192d3d52421b17b1a18f3ba095b4c5d42973fc8b99';
const minute = 60_000;
const hex40 = x => typeof x === "string" && /^[a-f0-9]{40}$/.test(x);
const hex64 = x => typeof x === "string" && /^[a-f0-9]{64}$/.test(x);
export const sha256 = x => createHash("sha256").update(x).digest("hex");
function utc(value) {
  assert(typeof value === "string" && /^2026-12-18T\d\d:\d\d:\d\dZ$/.test(value), "Explicit allocation day and UTC seconds required");
  const ms = Date.parse(value);
  assert(Number.isFinite(ms) && new Date(ms).toISOString() === value.replace("Z", ".000Z"));
  return ms;
}
export function authorize({ raw, expectedHash, env, now = Date.now() }) {
  assert(Buffer.isBuffer(raw) && raw.length > 0 && raw.length <= 16_384);
  assert(hex64(expectedHash) && sha256(raw) === expectedHash, "Root-issued request bytes differ");
  const r = JSON.parse(raw);
  assert(r && !Array.isArray(r) && typeof r === "object");
  assert.deepEqual(Object.keys(r).sort(), ["schema","controlSha256","controlReviewSha256","caseKind","purpose","executionApproved","native","buildByConsumer","main","publication","qaRef","appSource","appTree","qaSource","qaTree","nonce","manifestSha256","consumer447Sha256","consumer448Sha256","consumer447ReviewSha256","consumer448ReviewSha256","issuedAtUTC","startNotAfterUTC","stopAtUTC","inputStopAtUTC","workMinutes","cleanupMinutes","uploadMinutes","routeMinutes"].sort(), "Unknown/missing request field");
  assert.equal(r.caseKind,env.FEATURE_CASE_KIND);
  assert.equal(r.purpose, "feature448-select-control", "Unknown purpose");
  assert.equal(env.FEATURE_PURPOSE, r.purpose, "Workflow and root request purpose differ");
  assert.equal(r.schema, "feature-round-20261218-v1");
  assert(hex64(r.controlSha256) && hex64(r.controlReviewSha256),"Pinned control module/review required");
  assert.equal(r.controlSha256,CONTROL_SHA256,"Control module pin differs/not bound");assert.equal(r.controlReviewSha256,CONTROL_REVIEW_SHA256,"Control peer pin differs/not bound");
  assert.equal(r.executionApproved, true, "Tracked templates grant no authority");
  assert.equal(r.native, false); assert.equal(r.buildByConsumer, false);
  assert.equal(r.main, false); assert.equal(r.publication, false);
  assert.equal(env.CI, "true"); assert.equal(env.GITHUB_ACTIONS, "true");
  assert.equal(env.GITHUB_EVENT_NAME, "workflow_dispatch");
  assert.equal(env.GITHUB_RUN_ATTEMPT, "1");
  assert.equal(env.FEATURE_CASE_KIND,"macSelectControl","Synthetic control fixed caseKind");
  assert.equal(env.GITHUB_JOB, "feature-private"); assert(/^[1-9][0-9]*$/.test(env.GITHUB_RUN_ID ?? ""));
  assert.equal(env.GITHUB_ACTOR, "jungle-diff"); assert.equal(env.GITHUB_TRIGGERING_ACTOR, "jungle-diff");
  assert.equal(env.GITHUB_REPOSITORY, "OpenAEC-Foundation/open-office-studio");
  assert.equal(env.RUNNER_OS,"macOS","Diagnostic Mac runner only");
  assert.equal(env.GITHUB_REF, PRIVATE_REF); assert.equal(r.qaRef, PRIVATE_REF);
  assert(hex40(r.appSource) && hex40(r.appTree) && hex40(r.qaSource) && hex40(r.qaTree));
  assert.equal(env.GITHUB_SHA, r.qaSource);
  assert.equal(env.GITHUB_WORKFLOW_SHA, r.qaSource);
  assert.equal(env.GITHUB_WORKFLOW_REF, `${env.GITHUB_REPOSITORY}/.github/workflows/office-tab-focus.yml@${PRIVATE_REF}`);
  assert(typeof r.nonce === "string" && /^[a-f0-9]{32}$/.test(r.nonce));
  for (const key of ["manifestSha256","consumer447Sha256","consumer448Sha256","consumer447ReviewSha256","consumer448ReviewSha256"]) assert(hex64(r[key]) && !/^0+$/.test(r[key]), "Root must bind exact module/review hashes");
  assert.equal(r.consumer448ReviewSha256, "54f39714365bc6ba5607a4b00a471fa2b2efe143a2eeec0234362ee66627c982");
  assert.equal(r.consumer447ReviewSha256, "26426e90206f4b95ca6135e718c33faa27f825bf27af9117f0bd7c67e0706086");
  assert.equal(r.appSource, APP_SOURCE); assert.equal(r.appTree, APP_TREE);
  assert.equal(r.consumer447Sha256, "4b473f779b2cfe851b6d69a044aad8d8e0da271525636dcec8855f41f0439102");
  assert.equal(r.consumer448Sha256, "fa946b488c4c3b816c1fdb2035f1f40e5dd5adfaf1b3ca9696a89ee1d9f235ca");
  assert.equal(r.workMinutes, 35); assert.equal(r.cleanupMinutes, 5); assert.equal(r.uploadMinutes, 3);
  assert.equal(r.routeMinutes, 9.5);
  const issued = utc(r.issuedAtUTC), startNotAfter = utc(r.startNotAfterUTC), stop = utc(r.stopAtUTC), inputStop = utc(r.inputStopAtUTC);
  assert(Number.isFinite(now) && new Date(now).toISOString().startsWith(DAY));
  assert(issued <= now && now <= startNotAfter && startNotAfter <= issued + 5 * minute, "Stale/future allocation or queue reserve unavailable");
  assert(stop <= Date.parse(`${DAY}T14:20:00Z`) && inputStop <= Date.parse(`${DAY}T14:10:00Z`));
  assert(inputStop <= stop && now + 35 * minute <= inputStop, "Full original work budget must fit before input winddown");
  assert(now + 43 * minute <= stop, "Full work, cleanup and upload reserve do not fit; stop before checkout");
  return { schema: "feature-round-clock-v1", requestSha256: expectedHash, request: r,
    caseKind: env.FEATURE_CASE_KIND, firstStepAtMs: now, workEndMs: now + 35 * minute, cleanupEndMs: now + 40 * minute,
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
  assert(plan.uploadEndMs <= plan.absoluteEndMs && plan.absoluteEndMs <= Date.parse(`${DAY}T14:20:00Z`));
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
if (process.env.FEATURE_BOOTSTRAP === "1") {
  const raw = Buffer.from(process.env.FEATURE_REQUEST_BASE64 ?? "", "base64");
  assert.equal(raw.toString("base64"), process.env.FEATURE_REQUEST_BASE64, "Non-canonical request transport");
  const plan = authorize({ raw, expectedHash: process.env.FEATURE_REQUEST_SHA256, env: process.env });
  assert(process.env.RUNNER_TEMP && process.env.GITHUB_ENV);
  const file = `${process.env.RUNNER_TEMP}/feature-round-allocation.json`;
  const rawFile = `${process.env.RUNNER_TEMP}/feature-round-root-request.json`;
  writeFileSync(file, JSON.stringify(plan, null, 2) + "\n", { flag: "wx" });
  writeFileSync(rawFile, raw, { flag: "wx" });
  appendFileSync(process.env.GITHUB_ENV, `FEATURE_ALLOCATION_FILE=${file}\nFEATURE_ROOT_REQUEST_FILE=${rawFile}\nFEATURE_APP_SOURCE=${plan.request.appSource}\n`);
  console.log(JSON.stringify({ requestSha256: plan.requestSha256, firstStepAtMs: plan.firstStepAtMs,
    workEndMs: plan.workEndMs, cleanupEndMs: plan.cleanupEndMs, uploadEndMs: plan.uploadEndMs }));
}
