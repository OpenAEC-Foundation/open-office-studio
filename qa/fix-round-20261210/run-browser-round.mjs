/** One manually allocated round; isolated CI only, no build or native operator. */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import http from "node:http";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
import { verifyBuildReceipt } from "../../scripts/writer-proefbuild.mjs";
import { superviseOwnCommand } from "./own-command.mjs";

const root = process.cwd(), qaRoot = path.resolve(fileURLToPath(new URL("../..", import.meta.url))), sha = b => createHash("sha256").update(b).digest("hex");
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const qaGit = (...args) => execFileSync("git", args, { cwd: qaRoot, encoding: "utf8" }).trim();
const qaFile = name => path.join(qaRoot, name);
const readJSON = async f => JSON.parse(await fs.readFile(f));
const writeJSON = (f, value) => fs.writeFile(f, JSON.stringify(value, null, 2) + "\n", { flag: "wx" });
const detail = e => ({ name: e?.name, message: e?.message ?? String(e), stack: e?.stack ?? null });
const hardStop = Date.parse("2026-12-10T14:45:00Z");

export function selectedSuites(scope = 'all') {
  assert(['all', 'remaining-ui', 'dialogs-presentation', 'presentation-only'].includes(scope), 'Unknown manual suite scope');
  if (scope === 'all') return ['writer433', 'dialogs', 'paste', 'presentation'];
  if (scope === 'presentation-only') return ['presentation'];
  return scope === 'remaining-ui' ? ['dialogs', 'paste', 'presentation'] : ['dialogs', 'presentation'];
}

export async function createRoundDirectories(appRoot, controlRoot) {
  assert(path.isAbsolute(appRoot) && path.isAbsolute(controlRoot));
  const base = path.join(appRoot, ".local/fix-round-browser");
  const presentationBase = path.join(controlRoot, ".local/fix-round-browser");
  await fs.mkdir(path.dirname(base), { recursive: true });
  await fs.mkdir(base, { recursive: false });
  await fs.mkdir(path.join(base, "requests"));
  if (presentationBase !== base) {
    await fs.mkdir(path.dirname(presentationBase), { recursive: true });
    await fs.mkdir(presentationBase, { recursive: false });
  }
  return { base, presentationBase };
}

async function staticServer(dist, receipt, route) {
  const sockets = new Set(), served = [], denied = [];
  const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ttf": "font/ttf" };
  const server = http.createServer(async (req, res) => {
    try {
      assert(["GET", "HEAD"].includes(req.method));
      const u = new URL(req.url, "http://127.0.0.1"), decoded = decodeURIComponent(u.pathname);
      assert(decoded.startsWith(route) && !decoded.includes("\\") && !decoded.split("/").includes(".."));
      const key = decoded.slice(route.length) || "index.html";
      assert(Object.hasOwn(receipt.files, key));
      const bytes = await fs.readFile(path.join(dist, key)); assert.equal(sha(bytes), receipt.files[key]);
      served.push({ key, bytes: bytes.length, sha256: sha(bytes) });
      res.writeHead(200, { "Content-Type": mime[path.extname(key)] ?? "application/octet-stream", "Cache-Control": "no-store" });
      res.end(req.method === "HEAD" ? undefined : bytes);
    } catch (e) { denied.push({ url: req.url, error: detail(e) }); res.writeHead(403); res.end(); }
  });
  server.on("connection", s => { sockets.add(s); s.on("close", () => sockets.delete(s)); });
  await new Promise((ok, no) => { server.once("error", no); server.listen(0, "127.0.0.1", ok); });
  return { server, served, denied, url: `http://127.0.0.1:${server.address().port}${route}`,
    close: async () => { for (const s of sockets) s.destroy(); await new Promise((ok, no) => server.close(e => e ? no(e) : ok())); } };
}

async function writerChild(file) {
  assert.equal(process.env.CI, "true"); assert.equal(process.env.GITHUB_ACTIONS, "true", "No shared-PC clipboard execution");
  assert.equal(process.env.ROUND_QA_PARENT_PID, String(process.ppid));
  const r = await readJSON(file); assert.equal(git("rev-parse", "HEAD"), r.source); assert.equal(qaGit("rev-parse", "HEAD"), r.qaSource);
  const output = path.resolve(r.output); await fs.mkdir(output, { recursive: false });
  const report = { passed: false, source: r.source, tree: r.tree, cleanup: { browser: false, server: false } };
  let browser, service, timer;
  const remaining = () => r.deadlineMs - 10000 - Date.now();
  const budget = { expiresAt: r.deadlineMs - 10000,
    check() { assert(remaining() > 0, "Original Writer work deadline"); },
    timeout(ms) { this.check(); return Math.max(1, Math.min(ms, remaining())); } };
  try {
    const options = { cwd: root, outDir: r.dist, receiptPath: r.receipt, route: r.route };
    assert.equal(sha(await fs.readFile(r.receipt)), r.receiptSha256);
    const receipt = await verifyBuildReceipt(options); assert.equal(receipt.source, r.source); assert.equal(receipt.tree, r.tree);
    const fixture = await fs.readFile("public/templates/nieuw.docx"); assert.equal(sha(fixture), receipt.files["templates/nieuw.docx"]);
    budget.check(); service = await staticServer(r.dist, receipt, r.route);
    const require = createRequire(path.join(root, "package.json")), { chromium } = require("playwright");
    browser = await chromium.launch({ headless: true, timeout: budget.timeout(20000) });
    timer = setTimeout(() => { void browser.close().catch(e => { report.deadlineCloseError = detail(e); }); }, remaining());
    const { runWriter433 } = await import("../writer-433-production/case.mjs");
    report.case = await runWriter433({ browser, url: service.url, fixture, output: path.join(output, "case"), budget,
      allocation: { executionApproved: true, source: r.source, tree: r.tree, receiptSha256: r.receiptSha256, reference: r.reference, deadlineMs: r.deadlineMs } });
    budget.check(); await verifyBuildReceipt(options); assert.equal(service.denied.length, 0); report.passed = true;
  } catch (e) { report.error = detail(e); process.exitCode = 1; }
  finally {
    clearTimeout(timer);
    const clip = async promise => { let t; try { await Promise.race([promise, new Promise((_, no) => { t = setTimeout(() => no(Error("Original Writer cleanup deadline")), Math.max(1, r.deadlineMs - Date.now())); })]); } finally { clearTimeout(t); } };
    try { if (browser) { await clip(browser.close()); report.cleanup.browser = true; } } catch (e) { report.cleanup.browserError = detail(e); }
    try { if (service) { await clip(service.close()); report.cleanup.server = true; } } catch (e) { report.cleanup.serverError = detail(e); }
    if (!report.cleanup.browser || !report.cleanup.server || Date.now() >= r.deadlineMs) { report.passed = false; process.exitCode = 1; }
    report.served = service?.served; report.denied = service?.denied; report.finishedAtUTC = new Date().toISOString();
    await writeJSON(path.join(output, "report.json"), report);
  }
}

async function main() {
  assert.equal(process.env.RUN_FIX_ROUND, "1", "Disabled without a bounded manual allocation");
  assert.equal(process.env.CI, "true"); assert.equal(process.env.GITHUB_ACTIONS, "true");
  assert.equal(process.env.GITHUB_RUN_ATTEMPT, "1", "A consumed allocation cannot be rerun");
  const source = git("rev-parse", "HEAD"), tree = git("rev-parse", "HEAD^{tree}");
  assert.equal(source, process.env.QA_EXPECTED_SOURCE); assert.equal(git("status", "--porcelain"), "");
  const qaSource = qaGit("rev-parse", "HEAD"), qaTree = qaGit("rev-parse", "HEAD^{tree}");
  assert.equal(qaSource, process.env.QA_EXPECTED_QA_SOURCE ?? source); assert.equal(qaGit("status", "--porcelain"), "");
  const start = Date.now(), globalEnd = Math.min(start + 40 * 60000, Date.parse(process.env.QA_WORK_END_UTC ?? ""), hardStop - 10 * 60000);
  assert(Number.isFinite(globalEnd) && globalEnd > start + 60000);
  const scope = process.env.QA_FOLLOWUP_SCOPE ?? 'all', suites = selectedSuites(scope);
  const { base, presentationBase } = await createRoundDirectories(root, qaRoot);
  const python = execFileSync("python", ["-c", "import sys;print(sys.executable)"], { encoding: "utf8", timeout: 10000 }).trim();
  assert(path.isAbsolute(python)); const pythonSha256 = sha(await fs.readFile(python));
  const report = { source, tree, qaSource, qaTree, scope, selectedSuites: suites,
    notRetested: ['writer433', 'dialogs', 'paste', 'presentation'].filter(suite => !suites.includes(suite)).map(suite => ({ suite,
      referenceRun: suite === 'writer433' ? 48527828777 : suite === 'dialogs' ? 48538802942 : 48531230984,
      applicationSource: source, status: 'REFER_TO_ORIGINAL_PER_PLATFORM_RESULTS; NOT_A_PASS_IN_THIS_RUN' })),
    startedAtUTC: new Date(start).toISOString(), globalEndUTC: new Date(globalEnd).toISOString(), python, pythonSha256, results: [], status: "RUNNING" };
  let safe = true;
  try {
    for (const route of ["/", "/office/"]) {
      const hosted = route !== "/", dist = path.resolve(hosted ? ".local/dist-focus-hosted" : ".local/dist-focus"), receiptPath = dist + ".build.json";
      const receipt = await verifyBuildReceipt({ cwd: root, outDir: dist, route, receiptPath });
      assert.equal(receipt.source, source); assert.equal(receipt.tree, tree);
      const receiptHash = sha(await fs.readFile(receiptPath)), tag = hosted ? "hosted" : "root";
      for (const suite of suites) {
        const totalMs = { writer433: 5, dialogs: 8, paste: 10, presentation: 15 }[suite] * 60000;
        if (!safe || Date.now() + totalMs + 5000 > globalEnd) { report.results.push({ suite, route, status: "NOTRUN", reason: safe ? "Full original suite budget no longer fits" : "Prior own-resource cleanup was not confirmed" }); continue; }
        const issued = Date.now(), deadline = issued + totalMs, output = path.join(suite === "presentation" ? presentationBase : base, tag + "-" + suite), requestPath = path.join(base, "requests", tag + "-" + suite + ".json");
        let r, args, extra = {}, reportFile = path.join(output, "report.json");
        if (suite === "writer433") {
          r = { source, tree, qaSource, route, dist, receipt: receiptPath, output, receiptSha256: receiptHash, deadlineMs: deadline, reference: `${process.env.GITHUB_RUN_ID}/${process.env.GITHUB_RUN_ATTEMPT}/${tag}` };
          args = [qaFile("qa/fix-round-20261210/run-browser-round.mjs"), "--writer-child", requestPath];
        } else if (suite === "dialogs") {
          r = { enabled: true, allowBrowser: true, allowBuild: false, allowNative: false, allowMain: false, allowPublish: false, appCommit: source, appTree: tree, qaCommit: qaSource,
            appRoot: root, dist, receipt: receiptPath, route, output, receiptSha256: receiptHash, stopAtUTC: new Date(globalEnd).toISOString(), maxDurationMs: totalMs };
          args = [qaFile("qa/dialog-keyboard-20261210/entry.mjs"), "--run", ...["appRoot", "dist", "receipt", "route", "output", "stopAtUTC"].flatMap(k => ["--" + k, r[k]]), "--request", requestPath];
          reportFile = path.join(output, "runner-report.json");
        } else if (suite === "paste") {
          r = { authorized: true, scope: "browser-internal-copy-paste-special-only", source, tree, buildReceiptSha256: receiptHash, output, route, stopAtUTC: new Date(globalEnd).toISOString(), maxDurationMs: totalMs };
          args = [qaFile("qa/paste-special-20261210/browser.mjs"), "--run", "--appRoot", root, "--dist", dist, "--receipt", receiptPath, "--route", route, "--output", output, "--request", requestPath, "--python", python, "--stopAtUTC", r.stopAtUTC];
        } else {
          r = { schema: "presentation-objects-browser-v1", executionApproved: true, mode: "production-headless-browser", native: false, build: false, systemClipboard: false, hostPlatform: process.platform,
            appSource: source, appTree: tree, qaSource, lockSha256: sha(await fs.readFile("pnpm-lock.yaml")), receiptSha256: receiptHash,
            verifierSha256: sha(await fs.readFile("scripts/writer-proefbuild.mjs")), qaManifestSha256: sha(await fs.readFile(qaFile("qa/presentation-objects-20261210/files.json"))), route,
            nonce: randomBytes(16).toString("hex"), issuedAt: issued, startNotAfter: issued + 30000,
            workDeadline: issued + 12 * 60000, cleanupDeadline: issued + 14 * 60000, expiresAt: deadline };
          extra = { PRESENTATION_OBJECTS_SUPERVISED: "1", PRESENTATION_OBJECTS_PARENT_PID: String(process.pid), PRESENTATION_OBJECTS_EXPIRES: String(deadline) };
          args = [qaFile("qa/presentation-objects-20261210/run.mjs"), requestPath, sha(Buffer.from(JSON.stringify(r, null, 2) + "\n")), root, dist, receiptPath, output];
        }
        await writeJSON(requestPath, r);
        const supervisor = await superviseOwnCommand({ command: process.execPath, args, cwd: root, env: { ...process.env, ...extra, ROUND_QA_PARENT_PID: String(process.pid) }, deadlineEpochMs: deadline + 5000,
          receiptPath: path.join(base, tag + "-" + suite + "-supervisor.json"), metadata: { source, tree, qaSource, suite, route, requestSha256: sha(await fs.readFile(requestPath)) } });
        let result; try { result = await readJSON(reportFile); } catch (e) { result = { missingReport: detail(e) }; }
        const cleanup = suite === "paste" ? result.resourcesClosed === true : result.cleanup?.browser === true && result.cleanup?.server === true;
        safe = cleanup && supervisor.ownedRootExitObserved === true && supervisor.timedOut === false && supervisor.signal === null;
        const finishedOnTime = Number.isFinite(supervisor.finishedEpochMs) && supervisor.finishedEpochMs <= deadline;
        const passed = finishedOnTime && supervisor.status === "PASS" && (result.passed === true || result.status === "PASS" || result.status === "PASS_BOUNDED_BROWSER_INTERNAL_FALLBACK");
        report.results.push({ suite, route, status: passed && safe ? "PASS" : "FAIL", cleanupConfirmed: safe, finishedOnTime, originalSuiteDeadline: deadline, reportFile: path.relative(root, reportFile), supervisor });
        await fs.writeFile(path.join(base, "progress.json"), JSON.stringify(report, null, 2) + "\n");
      }
    }
    report.status = report.results.length === suites.length * 2 && report.results.every(r => r.status === "PASS") ? (scope === 'all' ? "PASS_BOUNDED_BROWSER_ROUND" : "PASS_BOUNDED_SELECTED_UI_ROUND") : "FAIL_OR_INCOMPLETE";
  } catch (e) { report.error = detail(e); report.status = "FAIL_OR_BLOCKED"; }
  finally { report.finishedAtUTC = new Date().toISOString(); await writeJSON(path.join(base, "report.json"), report); }
  if (!["PASS_BOUNDED_BROWSER_ROUND", "PASS_BOUNDED_SELECTED_UI_ROUND"].includes(report.status)) process.exitCode = 1;
  console.log(JSON.stringify({ status: report.status, source, results: report.results.map(({ suite, route, status }) => ({ suite, route, status })) }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  if (process.argv[2] === "--writer-child") await writerChild(process.argv[3]); else { assert.equal(process.argv.length, 2); await main(); }
}
