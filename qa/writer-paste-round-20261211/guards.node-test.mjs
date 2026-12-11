import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { authorize, checkClock, verifyPersistedPlan, PRIVATE_REF, sha256 } from "./authority.mjs";
import { qualifyTrees, assertTextCheckout } from "./source.mjs";
import { allowedRequest, assetKey, guardContext } from "./network.mjs";
import { commandSpec } from "./command.mjs";
import { routePlan, budgetUntil, consumerAllocation, purposePlan } from "./run.mjs";
const now = Date.parse("2026-12-11T08:30:00Z"), h = "a".repeat(40);
const request = () => ({ schema: "writer-paste-round-20261211-v1", purpose: "acceptance", executionApproved: true, native: false, buildByConsumer: false, main: false, publication: false,
  qaRef: PRIVATE_REF, appSource: h, appTree: h, qaSource: h, qaTree: h, nonce: "b".repeat(32), manifestSha256: "c".repeat(64), consumerSha256: "c".repeat(64), macInputSha256: "c".repeat(64), fixtureSha256: "c".repeat(64),
  consumerPath: "qa/writer-433-production/case.mjs", fixturePath: "public/templates/nieuw.docx",
  issuedAtUTC: "2026-12-11T08:29:30Z", startNotAfterUTC: "2026-12-11T08:34:30Z", stopAtUTC: "2026-12-11T09:30:00Z", inputStopAtUTC: "2026-12-11T09:20:00Z",
  workMinutes: 35, cleanupMinutes: 5, uploadMinutes: 3, routeMinutes: 8, macFunctionalCDP: false });
const env = () => ({ CI: "true", GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME: "workflow_dispatch", GITHUB_RUN_ATTEMPT: "1", GITHUB_ACTOR: "jungle-diff", GITHUB_TRIGGERING_ACTOR: "jungle-diff", GITHUB_REPOSITORY: "OpenAEC-Foundation/open-office-studio", GITHUB_REF: PRIVATE_REF, GITHUB_SHA: h, GITHUB_WORKFLOW_SHA: h,
  RUNNER_OS: "Linux",
  GITHUB_JOB: "writer-private",
  WRITER_PURPOSE: "acceptance",
  GITHUB_WORKFLOW_REF: `OpenAEC-Foundation/open-office-studio/.github/workflows/office-tab-focus.yml@${PRIVATE_REF}`, GITHUB_RUN_ID: "123" });
const call = (r = request(), e = env(), at = now) => { const raw = Buffer.from(JSON.stringify(r)); return authorize({ raw, expectedHash: sha256(raw), env: e, now: at }); };
test("actual authority gives one 35+5+3 clock from before checkout, within 45-minute job", () => {
  const p = call(); assert.equal(p.firstStepAtMs, now); assert.equal(p.workEndMs, now + 35 * 60_000); assert.equal(p.cleanupEndMs, now + 40 * 60_000); assert.equal(p.uploadEndMs, now + 43 * 60_000);
});
for (const [key, value] of Object.entries({ purpose: "unknown", executionApproved: false, native: true, buildByConsumer: true, main: true, publication: true, qaRef: "refs/heads/main", qaSource: "b".repeat(40), appSource: "main", appTree: null, nonce: "abc", manifestSha256: null, macInputSha256: null, consumerPath: "qa/other/case.mjs", fixturePath: "other.docx", workMinutes: 50, cleanupMinutes: 10, uploadMinutes: 5, routeMinutes: 30, macFunctionalCDP: undefined,
  issuedAtUTC: "2026-12-10T08:29:30Z", startNotAfterUTC: "2026-12-11T08:29:59Z", stopAtUTC: "2026-12-11T08:50:00Z", inputStopAtUTC: "2026-12-11T08:45:00Z" }))
  test(`actual authority refuses request ${key} drift`, () => assert.throws(() => call({ ...request(), [key]: value })));
for (const [key, value] of Object.entries({ CI: "false", GITHUB_ACTIONS: "false", GITHUB_EVENT_NAME: "push", GITHUB_RUN_ATTEMPT: "2", GITHUB_JOB: "browser", GITHUB_RUN_ID: "bad", GITHUB_ACTOR: "someone", GITHUB_TRIGGERING_ACTOR: "someone", GITHUB_REPOSITORY: "fork/repo", WRITER_PURPOSE: "baseline435", RUNNER_OS: "unknown", GITHUB_REF: "refs/heads/main", GITHUB_SHA: "b".repeat(40), GITHUB_WORKFLOW_SHA: "b".repeat(40), GITHUB_WORKFLOW_REF: "wrong" }))
  test(`actual authority refuses platform ${key} drift`, () => assert.throws(() => call(request(), { ...env(), [key]: value })));
test("deadline day caps, stale queue, insufficient reserve and raw-hash mutation stop before work", () => {
  assert.throws(() => call({ ...request(), macPlainInputMode: "unknown" }));
  assert.throws(() => call({ ...request(), stopAtUTC: "2026-12-11T14:10:01Z" }));
  assert.throws(() => call({ ...request(), inputStopAtUTC: "2026-12-11T14:00:01Z" }));
  assert.throws(() => call({ ...request(), startNotAfterUTC: "2026-12-11T08:34:31Z" }));
  assert.throws(() => call(request(), env(), now + 6 * 60_000));
  const raw = Buffer.from(JSON.stringify(request())); assert.throws(() => authorize({ raw, expectedHash: "d".repeat(64), env: env(), now }));
  assert.throws(() => call(JSON.parse(readFileSync(new URL("request.pending.json", import.meta.url)))));
});
test("persisted clock cannot reset; work expiry does not consume cleanup/upload reserve", () => {
  const p = call(), raw = Buffer.from(JSON.stringify(request()));
  assert.throws(() => verifyPersistedPlan({ ...p, firstStepAtMs: p.firstStepAtMs + 1 }, { raw, expectedHash: sha256(raw), env: env(), now }));
  assert.throws(() => checkClock(p, { now: p.workEndMs }));
  assert.doesNotThrow(() => checkClock(p, { now: p.workEndMs + 1, phase: "cleanup" }));
  assert.throws(() => checkClock(p, { now: p.uploadEndMs - 100, phase: "upload", minimumMs: 180_000 }));
  assert.throws(() => checkClock(p, { now: p.uploadEndMs, phase: "upload" }));
});
const original = new Map([["src/OfficeStudio.tsx", "100644 blob a"], ["vendor/edit.wasm", "100644 blob b"], ["package.json", "100644 blob c"], ["pnpm-lock.yaml", "100644 blob d"], ["scripts/writer-proefbuild.mjs", "100644 blob e"], [".github/workflows/office-tab-focus.yml", "100644 blob f"]]);
test("actual dual-source guard permits only parent/consumer QA changes", () => { const q = new Map(original); q.set("qa/writer-paste-round-20261211/run.mjs", "100644 blob g"); q.set("qa/writer-433-production/case.mjs", "100644 blob h"); assert.equal(qualifyTrees(original, q).productChanged, false); });
for (const file of original.keys()) if (!file.startsWith(".github/")) test(`actual dual-source guard refuses changed/deleted/mode-drift ${file}`, () => {
  const q = new Map(original); q.set(file, "100755 blob changed"); assert.throws(() => qualifyTrees(original, q)); q.delete(file); assert.throws(() => qualifyTrees(original, q));
});
for (const file of ["qa/fix-round-20261210/run.mjs", "qa/dialog-keyboard-20261210/entry.mjs", "qa/presentation/new.mjs", "src/new.ts", "public/input.docx", ".github/workflows/release.yml"])
  test(`actual dual-source guard rejects unrelated ${file}`, () => { const q = new Map(original); q.set(file, "100644 blob x"); assert.throws(() => qualifyTrees(original, q)); });
test("Git LF and exact Windows checkout CRLF are explicit alternatives, mixed/content mutation rejected", () => {
  const b = Buffer.from("one\ntwo\n"); assertTextCheckout(b, b); assertTextCheckout(Buffer.from("one\r\ntwo\r\n"), b);
  assert.throws(() => assertTextCheckout(Buffer.from("one\ntwo\r\n"), b)); assert.throws(() => assertTextCheckout(Buffer.from("one\nTHREE\n"), b));
});
test("fixed parent commands use no arbitrary argv and offline QA store, source-bound two routes", () => {
  assert.match(commandSpec("qa-install", "/app", "/qa").args.join(" "), /--offline --frozen-lockfile --ignore-scripts/);
  assert.deepEqual(commandSpec("build-hosted", "/app", "/qa").args.slice(-2), [".local/writer-paste-dist-hosted", "/office/"]);
  assert.throws(() => commandSpec("anything", "/app", "/qa")); assert.throws(() => routePlan("/other/", "/app"));
});
test("Mac functional lane is explicitly opt-in and never borrows native control acceptance", () => {
  assert.throws(() => consumerAllocation(request(), "darwin", {}));
  assert.throws(() => call(request(), { ...env(), RUNNER_OS: "macOS" }));
  assert.doesNotThrow(() => call({ ...request(), macFunctionalCDP: true }, { ...env(), RUNNER_OS: "macOS" }));
  const functional = consumerAllocation({ ...request(), macFunctionalCDP: true }, "darwin", {}); assert.equal(functional.macPlainInputMode, "cdp-edit-command"); assert.equal(functional.caseId, "mac-functional-cdp-intent"); assert.equal(functional.macEditorCommand, "PasteAndMatchStyle");
  assert.equal(consumerAllocation({ ...request(), macFunctionalCDP: true }, "linux", {}).macPlainInputMode, "native-chord");
});
test("actual budget timeout shortens but never resets the original route clock", () => { let n = 20; const b = budgetUntil(100, () => n); assert.equal(b.timeout(2000), 80); n = 99; assert.equal(b.timeout(2000), 1); n = 100; assert.throws(() => b.check()); });
test("actual receipt asset and origin functions refuse unlisted/cross-origin/traversal targets", () => {
  const files = { "index.html": "h", "asset.js": "j" }; assert.equal(assetKey("/office/asset.js", "/office/", files), "asset.js");
  for (const raw of ["/office/%2e%2e/asset.js", "/office/../asset.js", "http://evil/office/asset.js", "/office/missing", "/office/a%5cb", "/office/%00"]) assert.throws(() => assetKey(raw, "/office/", files));
  assert(allowedRequest("http://127.0.0.1:7777/office/a", "http://127.0.0.1:7777"));
  for (const raw of ["http://127.0.0.1:7778/a", "https://evil/a", "http://user@127.0.0.1:7777/a", "ws://127.0.0.1:7777/a", "file:///x"]) assert.equal(allowedRequest(raw, "http://127.0.0.1:7777"), false);
});
test("actual hard context guards survive later consumer route registrations, no server/browser started", async () => {
  let routes = [], sockets = []; const denied = [];
  const c = { async route(p, h) { routes.push(h); }, async unroute(p, h) { routes = h ? routes.filter(x => x !== h) : []; }, async routeWebSocket(p, h) { sockets.push(h); } };
  await guardContext(c, "http://127.0.0.1:99", denied);
  await c.route("**/*", () => { throw Error("Consumer route may not shadow parent"); });
  let action; await routes.at(-1)({ request: () => ({ url: () => "http://evil/a" }), abort: async x => { action = x; }, continue: async () => { action = "continued"; } });
  assert.equal(action, "blockedbyclient"); assert.equal(denied.length, 1);
  await c.unroute("**/*"); assert.equal(routes.length, 1);
  await c.routeWebSocket("**/*", () => { throw Error("must not run"); }); let closed = false; sockets.at(-1)({ url: () => "ws://evil", close: () => { closed = true; } }); assert(closed);
});
test("normal workflow path and entire original browser job remain exact, bootstrap is exact current authority", () => {
  const old = execFileSync("git", ["show", "6b3affdc39376ae0d99e43db52381f40e791bf4e:.github/workflows/office-tab-focus.yml"], { encoding: "utf8" });
  const rawCurrent = readFileSync(new URL("../../.github/workflows/office-tab-focus.yml", import.meta.url));
  const current = rawCurrent.toString("utf8").replace(/\r\n/g, "\n");
  assertTextCheckout(rawCurrent, Buffer.from(current));
  const oldBrowser = old.slice(old.indexOf("  browser:\n"));
  const newBrowser = current.slice(current.indexOf("  browser:\n"), current.indexOf("  writer-private:\n")).replace("    if: github.event_name != 'workflow_dispatch' || !inputs.writer_private_qa\n", "");
  assert.equal(newBrowser, oldBrowser);
  assert.equal(current.slice(0, current.indexOf("  workflow_dispatch:\n")), old.slice(0, old.indexOf("  workflow_dispatch:\n")));
  const authority = readFileSync(new URL("authority.mjs", import.meta.url), "utf8");
  const body = current.split("          node --input-type=module <<'WRITER_AUTHORITY'\n")[1].split("          WRITER_AUTHORITY\n")[0].split("\n").filter((_, i, a) => i < a.length - 1).map(x => x.slice(10)).join("\n") + "\n";
  assert.equal(body, authority);
  assert(current.indexOf("BEFORE any checkout") < current.indexOf("      - uses: actions/checkout@v4", current.indexOf("  writer-private:\n")));
  assert.match(current, /default: false/); assert.match(current, /timeout-minutes: 45/);
});
