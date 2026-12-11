/** Writer-only two-route round. No frontend builder or clipboard authority lives in the leaf. */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadPlan } from "./plan.mjs";
import { checkClock, sha256 } from "./authority.mjs";
import { qualifySources } from "./source.mjs";
import { staticServer, guardContext } from "./network.mjs";
import { superviseOwnCommand } from "./own-command.mjs";
const qaRoot = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const detail = e => ({ name: e?.name, message: e?.message ?? String(e), stack: e?.stack ?? null });
const write = (p, x) => fs.writeFile(p, JSON.stringify(x, null, 2) + "\n", { flag: "wx" });
export function routePlan(route, appRoot) {
  assert(["/", "/office/"].includes(route)); const hosted = route !== "/";
  const dist = path.join(appRoot, hosted ? ".local/writer-paste-dist-hosted" : ".local/writer-paste-dist");
  return { route, tag: hosted ? "hosted" : "root", dist, receiptPath: dist + ".build.json" };
}
export function buildReceiptOptions(appRoot, route) {
  return { cwd: appRoot, outDir: route.dist, receiptPath: route.receiptPath, route: route.route };
}
export function purposePlan(purpose) {
  assert(["acceptance", "baseline435"].includes(purpose), "Unknown purpose");
  return purpose === "baseline435"
    ? { routes: ["/"], kinds: ["writer435baseline"], routeMs: 320_000, inputMs: 300_000, acceptance: false }
    : { routes: ["/", "/office/"], kinds: ["tabs", "combination", "writer433435"], routeMs: 480_000, inputMs: 460_000, acceptance: true };
}
export function budgetUntil(end, now = Date.now) {
  return { expiresAt: end, check() { assert(now() < end, "Original route/input work deadline"); },
    timeout(ms) { this.check(); assert(Number.isFinite(ms) && ms > 0); return Math.max(1, Math.min(ms, end - now())); } };
}
export function consumerDeadline({ now, routeEndMs, workEndMs, inputStopMs, requestedInputEndMs }) {
  for (const x of [now, routeEndMs, workEndMs, inputStopMs, requestedInputEndMs]) assert(Number.isFinite(x));
  const end = Math.min(routeEndMs - 20_000, now + 300_000, workEndMs, inputStopMs, requestedInputEndMs);
  assert(now < end, "Original consumer input deadline already expired"); return end;
}
export function makeWriterRequest({ route, output, authoritySha256, parentPid, receiptSha256, routeEndMs, requestedInputEndMs, plan, now = Date.now() }) {
  return { ...route, output, authoritySha256, parentPid, receiptSha256, routeEndMs, deadlineIssuedAtMs: now,
    inputEndMs: consumerDeadline({ now, routeEndMs, workEndMs: plan.workEndMs,
      inputStopMs: Date.parse(plan.request.inputStopAtUTC), requestedInputEndMs }) };
}
export function consumerAllocation(r, platform, extra) {
  assert(["linux", "win32", "darwin"].includes(platform));
  if (platform === "darwin") assert.equal(r.macFunctionalCDP, true, "No native-chord control activation in this parent");
  const functional = platform === "darwin" && r.macFunctionalCDP;
  return { ...extra, executionApproved: true, source: r.appSource, tree: r.appTree, qaSource: r.qaSource,
    macPlainInputMode: functional ? "cdp-edit-command" : "native-chord",
    caseId: platform !== "darwin" ? "writer-functional-standard-shortcuts" : functional ? "mac-functional-cdp-intent" : "mac-native-chord-control",
    ...(functional ? { macEditorCommand: "PasteAndMatchStyle" } : {}) };
}
export function validateConsumerResult(result, purpose) {
  assert(["acceptance", "baseline435"].includes(purpose));
  assert.equal(result?.status, "passed", "Reviewed consumer must return its explicit passed result");
  assert.equal(result.cleanup?.contextsClosed, true);
  if (purpose === "acceptance") assert.equal(result.cleanup?.cdpSessionsDetached, true);
}
/** Both issue cases share the same original input clock; first failure ends the round. */
export async function runReviewedAcceptanceCases({ run433, run435, args433, args435 }) {
  assert.equal(args433.browser, args435.browser);
  assert.equal(args433.budget, args435.budget);
  for (const key of ["source", "tree", "deadlineMs"]) assert.equal(args433.allocation[key], args435.allocation[key]);
  args433.budget.check();
  const intent = await run433(args433);
  validateConsumerResult(intent, "acceptance");
  args433.budget.check();
  const range = await run435(args435);
  // The ordinary range case creates no CDP input session, unlike the Mac intent lane.
  validateConsumerResult(range, "baseline435");
  return { intent, range };
}
async function bounded(promise, deadline) {
  let t; try { return await Promise.race([promise, new Promise((_, no) => { t = setTimeout(() => no(Error("Original cleanup deadline")), Math.max(1, deadline - Date.now())); })]); } finally { clearTimeout(t); }
}
async function writerChild(appRoot, requestFile) {
  const childStartedAtMs = Date.now();
  assert.equal(process.env.WRITER_PARENT_PID, String(process.ppid));
  const plan = loadPlan(), r = JSON.parse(await fs.readFile(requestFile));
  assert.equal(r.authoritySha256, plan.requestSha256); assert.equal(r.parentPid, process.ppid);
  const purpose = purposePlan(plan.request.purpose);
  assert(purpose.routes.includes(r.route));
  const expected = routePlan(r.route, appRoot);
  for (const k of ["dist", "receiptPath", "tag"]) assert.equal(r[k], expected[k]);
  assert(r.inputEndMs < r.routeEndMs && r.routeEndMs <= plan.workEndMs);
  assert(r.inputEndMs <= Date.parse(plan.request.inputStopAtUTC));
  assert.equal(consumerDeadline({ now: childStartedAtMs, routeEndMs: r.routeEndMs, workEndMs: plan.workEndMs,
    inputStopMs: Date.parse(plan.request.inputStopAtUTC), requestedInputEndMs: r.inputEndMs }), r.inputEndMs,
  "Actual child start may never extend or refresh the request input clock");
  qualifySources(appRoot, qaRoot, plan.request);
  const { verifyBuildReceipt } = await import(pathToFileURL(path.join(appRoot, "scripts/writer-proefbuild.mjs")));
  const options = buildReceiptOptions(appRoot, r);
  await fs.mkdir(r.output, { recursive: false });
  const report = { source: plan.request.appSource, tree: plan.request.appTree, qaSource: plan.request.qaSource,
    requestSha256: plan.requestSha256, route: r.route, status: "RUNNING", cleanup: { contexts: false, browser: false, server: false },
    purpose: plan.request.purpose, acceptance: purpose.acceptance,
    inputEndMs: r.inputEndMs, routeEndMs: r.routeEndMs,
    childStartedAtMs,
    inputLane: { requestedMacFunctionalCDP: plan.request.macFunctionalCDP, standardShortcutDelivery: "MUST_BE_REPORTED_BY_CONSUMER_SEPARATELY" } };
  let browser, service, timer; const contexts = [], denied = [];
  try {
    const receipt = await verifyBuildReceipt(options);
    assert.equal(receipt.source, plan.request.appSource); assert.equal(receipt.tree, plan.request.appTree);
    assert.equal(sha256(await fs.readFile(r.receiptPath)), r.receiptSha256);
    const fixture = await fs.readFile(path.join(appRoot, plan.request.fixturePath));
    assert.equal(sha256(fixture), plan.request.fixtureSha256);
    assert.equal(sha256(fixture), receipt.files["templates/nieuw.docx"]);
    const budget = budgetUntil(r.inputEndMs); budget.check();
    service = await staticServer(r.dist, receipt, r.route);
    const require = createRequire(path.join(appRoot, "package.json")), { chromium } = require("playwright");
    browser = await chromium.launch({ headless: true, timeout: budget.timeout(20_000) });
    const originalNewContext = browser.newContext.bind(browser);
    browser.newContext = async options => {
      budget.check(); const context = await originalNewContext({ ...options, serviceWorkers: "block" }); contexts.push(context);
      await guardContext(context, new URL(service.url).origin, denied); return context;
    };
    // Browser.newPage otherwise creates an unguarded implicit context internally.
    browser.newPage = async options => { const context = await browser.newContext(options); return context.newPage(); };
    timer = setTimeout(() => { void browser.close().catch(e => { report.deadlineCloseError = detail(e); }); }, Math.max(1, r.inputEndMs - Date.now()));
    const extra = { receiptSha256: r.receiptSha256, reference: `${plan.run}/1/${r.tag}`, deadlineMs: r.routeEndMs };
    if (plan.request.purpose === "baseline435") {
      assert.equal(process.platform, "linux");
      const { runWriter435 } = await import(pathToFileURL(path.join(qaRoot, "qa/writer-435-range/case.mjs")));
      assert.equal(typeof runWriter435, "function");
      report.case = await runWriter435({ browser, url: service.url, fixture, output: path.join(r.output, "case"), budget,
        allocation: { ...extra, executionApproved: true, source: plan.request.appSource, tree: plan.request.appTree,
          purpose: "baseline435", caseId: "baseline435-production-repro", diagnostic: false, acceptance: false } });
    } else {
      const { runWriter433 } = await import(pathToFileURL(path.join(qaRoot, plan.request.consumerPath)));
      assert.equal(typeof runWriter433, "function");
      const { runWriter435 } = await import(pathToFileURL(path.join(qaRoot, "qa/writer-435-range/case.mjs")));
      assert.equal(typeof runWriter435, "function");
      const results = await runReviewedAcceptanceCases({ run433: runWriter433, run435: runWriter435,
        args433: { browser, url: service.url, fixture, output: path.join(r.output, "case"), budget,
          allocation: consumerAllocation(plan.request, process.platform, extra) },
        args435: { browser, url: service.url, fixture, output: path.join(r.output, "range-case"), budget,
          allocation: { ...extra, executionApproved: true, source: plan.request.appSource, tree: plan.request.appTree,
            purpose: "acceptance", caseId: "writer435-current-range-acceptance", diagnostic: false, acceptance: true } } });
      report.case = results.intent;
      report.rangeCase = results.range;
    }
    assert(Date.now() < r.routeEndMs, "Original route cleanup clock");
    validateConsumerResult(report.case, plan.request.purpose);
    report.inputLane.actualMode = plan.request.purpose === "baseline435" ? "unchanged-production-baseline-keyboard" : report.case.allocation.macPlainInputMode;
    report.inputLane.physicalMacShortcutAcceptance = "NOTQUALIFIED";
    report.inputLane.nativeChordControl = "DISABLED_NOTRUN";
    await verifyBuildReceipt(options); qualifySources(appRoot, qaRoot, plan.request);
    assert.equal(denied.length, 0); assert.equal(service.denied.length, 0); report.status = "PASS";
  } catch (e) { report.error = detail(e); report.status = "FAIL"; }
  finally {
    clearTimeout(timer);
    try { await bounded(Promise.all(contexts.map(c => c.close())), r.routeEndMs); report.cleanup.contexts = true; } catch (e) { report.cleanup.contextsError = detail(e); }
    try { if (browser) { await bounded(browser.close(), r.routeEndMs); report.cleanup.browser = true; } } catch (e) { report.cleanup.browserError = detail(e); }
    try { if (service) { await bounded(service.close(), r.routeEndMs); report.cleanup.server = true; } } catch (e) { report.cleanup.serverError = detail(e); }
    report.denied = denied; report.served = service?.served; report.serverDenied = service?.denied;
    report.finishedAtMs = Date.now();
    if (!Object.values(report.cleanup).every(x => x === true) || report.finishedAtMs >= r.routeEndMs) report.status = "FAIL";
    await write(path.join(r.output, "report.json"), report);
  }
  if (report.status !== "PASS") process.exitCode = 1;
}
async function main(appRoot) {
  const plan = loadPlan(), purpose = purposePlan(plan.request.purpose);
  checkClock(plan, { minimumMs: purpose.routes.length * purpose.routeMs });
  const base = path.join(appRoot, ".local/writer-paste-round"); await fs.mkdir(base, { recursive: false });
  const sources = qualifySources(appRoot, qaRoot, plan.request); await write(path.join(base, "source-binding.json"), sources);
  const { verifyBuildReceipt } = await import(pathToFileURL(path.join(appRoot, "scripts/writer-proefbuild.mjs")));
  const report = { status: "RUNNING", source: plan.request.appSource, tree: plan.request.appTree, qaSource: plan.request.qaSource,
    purpose: plan.request.purpose, acceptance: purpose.acceptance,
    requestSha256: plan.requestSha256, startedAtMs: Date.now(), firstStepAtMs: plan.firstStepAtMs, workEndMs: plan.workEndMs, routes: [] };
  try {
    for (const route of purpose.routes) {
      const routeStartMs = Date.now(); checkClock(plan, { now: routeStartMs, minimumMs: purpose.routeMs });
      const rp = routePlan(route, appRoot), routeEndMs = routeStartMs + purpose.routeMs;
      const receipt = await verifyBuildReceipt(buildReceiptOptions(appRoot, rp));
      assert.equal(receipt.source, plan.request.appSource); assert.equal(receipt.tree, plan.request.appTree);
      const row = { route, routeEndMs, results: [] }; report.routes.push(row);
      for (const kind of purpose.kinds) {
        checkClock(plan); assert(Date.now() + 20_000 < routeEndMs, "Remaining original route budget cannot cover cleanup");
        let args, env = { ...process.env }, output;
        if (kind === "tabs") {
          output = `.local/writer-paste-tabs-${rp.tag}`; args = ["scripts/test-office-tab-undo.mjs"];
          Object.assign(env, { OOS_TEST_DIST: rp.dist, OOS_TEST_ROUTE: route, OOS_TEST_UIT: output });
        } else if (kind === "combination") {
          output = `.local/writer-combination-${route === "/" ? "normal" : "hosted"}`;
          args = ["scripts/writer-combinatie-proef.mjs", rp.dist, route];
          Object.assign(env, { OFFICE_TEST_BUILD_RECEIPT: rp.receiptPath });
        } else {
          output = path.join(base, `${rp.tag}-${kind}`);
          const requestFile = path.join(base, `${rp.tag}-writer-request.json`);
          await write(requestFile, makeWriterRequest({ route: rp, output, authoritySha256: plan.requestSha256, parentPid: process.pid,
            receiptSha256: sha256(await fs.readFile(rp.receiptPath)), routeEndMs, requestedInputEndMs: routeStartMs + purpose.inputMs,
            plan }));
          args = [fileURLToPath(import.meta.url), appRoot, "--writer-child", requestFile]; env.WRITER_PARENT_PID = String(process.pid);
        }
        const supervisor = await superviseOwnCommand({ command: process.execPath, args, cwd: appRoot, env,
          deadlineEpochMs: routeEndMs, receiptPath: path.join(base, `${rp.tag}-${kind}-supervisor.json`),
          metadata: { kind, route, source: plan.request.appSource, qaSource: plan.request.qaSource, requestSha256: plan.requestSha256 } });
        row.results.push({ kind, output, supervisor });
        if (kind === "writer435baseline" && supervisor.status !== "PASS") {
          // Keep the leaf's original style/driver failure, never reinterpret an expected reproduction as PASS.
          try { row.originalLeafFailure = JSON.parse(await fs.readFile(path.join(output, "case/report.json"))); } catch (error) { row.missingLeafFailure = detail(error); }
        }
        assert.equal(supervisor.status, "PASS"); assert.equal(supervisor.ownedRootExitObserved, true);
        assert.equal(supervisor.timedOut, false); assert.equal(supervisor.signal, null); assert(supervisor.finishedEpochMs < routeEndMs);
        if (kind === "writer433435" || kind === "writer435baseline") { const leaf = JSON.parse(await fs.readFile(path.join(output, "report.json"))); assert.equal(leaf.status, "PASS"); }
        await verifyBuildReceipt(buildReceiptOptions(appRoot, rp)); qualifySources(appRoot, qaRoot, plan.request);
      }
    }
    report.status = purpose.acceptance ? "PASS_BOUNDED_WRITER_ROUND" : "DIAGNOSTIC_BASELINE435_COMPLETED_NO_ASSERTION_FAILURE";
  } catch (e) { report.error = detail(e); report.status = purpose.acceptance ? "FAIL_OR_INCOMPLETE" : "FAILED_DIAGNOSTIC_BASELINE435"; }
  finally { report.finishedAtMs = Date.now(); await write(path.join(base, "report.json"), report); }
  if (!["PASS_BOUNDED_WRITER_ROUND", "DIAGNOSTIC_BASELINE435_COMPLETED_NO_ASSERTION_FAILURE"].includes(report.status)) process.exitCode = 1;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const appRoot = path.resolve(process.argv[2] ?? "");
  if (process.argv[3] === "--writer-child") { assert.equal(process.argv.length, 5); await writerChild(appRoot, process.argv[4]); }
  else { assert.equal(process.argv.length, 3); await main(appRoot); }
}
