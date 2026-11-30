/** Optimized Suite /office/ UI; isolated production print component, never native. */
import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { markCleanup } from "./budget.mjs";
import { allocation, hash, freshOutput, localOutput, disjointOutputs, sourceFile, harnessFile, loadSourceModule, loadSourceDependency, sourceRequire, identity, verifyPrint, withDeadline, installStaticFence } from "./contracts.mjs";
const approved = await allocation(process.argv[2]), ctx = approved;
const budget = ctx.budget;
const appDir = localOutput(ctx, process.argv[3]), printDir = localOutput(ctx, process.argv[4]);
const out = await freshOutput(ctx, process.argv[5]);
disjointOutputs(appDir, printDir, out, appDir + ".build.json", appDir + ".office-envelope.json", printDir + ".build.json");
const { verifyBuildReceipt } = await loadSourceModule(ctx, "scripts/writer-proefbuild.mjs");
const { preview } = await loadSourceDependency(ctx, "vite");
const { chromium } = sourceRequire(ctx)("playwright");
const { unzipSync } = sourceRequire(ctx)("fflate");
const appReceiptPath = appDir + ".build.json", printReceiptPath = printDir + ".build.json";
const appReceiptRaw = await readFile(appReceiptPath);
const appReceipt = await verifyBuildReceipt({ outDir: appDir, route: "/office/", receiptPath: appReceiptPath, cwd: ctx.sourceRoot });
const envelopeRaw = await readFile(appDir + ".office-envelope.json"), envelope = JSON.parse(envelopeRaw);
assert.equal(envelope.schema, "chord380-optimized-office-build-v2");
assert.equal(envelope.variant, "office"); assert.equal(envelope.route, "/office/");
assert.equal(envelope.source, approved.value.source); assert.equal(envelope.tree, approved.value.tree);
assert.equal(envelope.allocationSha256, approved.sha256);
assert.equal(envelope.budgetSha256, ctx.value.budgetSha256);
assert.deepEqual(envelope.producer, ctx.producer);
assert.deepEqual(envelope.execution, ctx.execution);
assert.equal(envelope.receiptSha256, hash(appReceiptRaw));
assert.equal(envelope.builderSha256, hash(await readFile(sourceFile(ctx, "scripts/writer-proefbuild.mjs"))));
assert.equal(envelope.wrapperSha256, hash(await readFile(harnessFile(ctx, "qa/sxc-chord-render/optimized/build-app.mjs"))));
const printBefore = await verifyPrint(ctx, printDir, printReceiptPath);
assert.equal(printBefore.receipt.allocationSha256, approved.sha256);
assert.equal(printBefore.receipt.budgetSha256, ctx.value.budgetSha256);
const source = await readFile(sourceFile(ctx, "qa/sxc-chord-render/fixtures/calcshapes-converted.xlsx"));
assert.equal(hash(source), "7b3410fa3b5cb0897bf6a4caf61390e65199aa5e9f5c1f95f3025c49932c1196");
const originalSxc = hash(await readFile(sourceFile(ctx, "qa/sxc-chord-render/fixtures/calcshapes.sxc")));
assert.equal(originalSxc, "9a367d8e849001453b7d5684401f769abd63a621165ea3878da9d64b6fe2de2d");
await mkdir(out);
const report = { sourceCommit: appReceipt.source, sourceTree: appReceipt.tree, producer: ctx.producer, execution: ctx.execution,
  checkoutRoots: { application: ctx.sourceRoot, producer: ctx.harnessRoot },
  scope: "Optimized Office Suite /office/ XLSX upload/edit/UndoRedo/download/fresh-context reopen and separately served exact-source print component. No direct SXC conversion/native/complete PDF claim.",
  allocationSha256: approved.sha256, budget: budget.clock, budgetSha256: ctx.value.budgetSha256, externalAttempts: [], appBuild: appReceipt, appReceiptSha256: hash(appReceiptRaw), officeEnvelope: envelope,
  printBuild: printBefore.receipt, printReceiptSha256: printBefore.rawSha256,
  routes: [], canvas: [], staticResponses: [], staticFailures: [], cleanup: {},
  independentXmlAuditPending: true, status: "failed" };
let browser, server, context, page, primaryError;
const responseTasks = [];
function watchStatic(p, base, files, phase) {
  const origin = new URL(`http://127.0.0.1:${server.httpServer.address().port}`).origin;
  p.on("response", response => {
    const task = (async () => {
      const url = new URL(response.url());
      if (!["http:", "https:"].includes(url.protocol)) return;
      assert.equal(url.origin, origin, "External HTTP response is outside this static proof");
      assert(url.pathname.startsWith(base), "Response escaped actual static mount");
      const name = decodeURIComponent(url.pathname.slice(base.length)) || "index.html";
      assert(!/(^|\/)(src|@vite|@fs|@id)(\/|$)/.test(name), "Development source request rejected");
      assert(files[name], "Response has no full-output receipt member: " + name);
      assert.equal(response.status(), 200, "Static response failed: " + name);
      const digest = hash(await withDeadline(() => response.body(), "Static response body", Math.min(30000, budget.remaining())));
      assert.equal(digest, files[name], "Served bytes differ from build receipt: " + name);
      report.staticResponses.push({ phase, path: name, sha256: digest, status: response.status() });
    })().catch(e => { report.staticFailures.push(String(e.stack || e)); });
    responseTasks.push(task);
  });
  p.on("request", request => {
    const u = new URL(request.url());
    if (["http:", "https:"].includes(u.protocol) && u.origin !== origin)
      report.staticFailures.push("External request: " + u.origin + u.pathname);
  });
}
async function settleStatic() {
  let count;
  do { count = responseTasks.length; await withDeadline(() => Promise.all(responseTasks.slice()), "Static evidence drain", Math.min(30000, budget.remaining())); } while (count !== responseTasks.length);
  assert.deepEqual(report.staticFailures, []);
  assert.deepEqual(report.externalAttempts, [], "External attempts are failures even when blocked");
}
async function stopServer() {
  if (!server) return;
  const own = server.httpServer;
  try { await withDeadline(() => new Promise((done, reject) => own.close(e => e ? reject(e) : done())), "Own static server close", Math.min(10000, budget.remaining())); }
  catch (e) { own.closeAllConnections?.(); throw e; }
  server = undefined;
}
function objectParts(bytes) {
  return Object.fromEntries(
    Object.entries(unzipSync(bytes))
      .filter(([n]) =>
        /^(xl\/(drawings|ctrlProps|media)\/|xl\/comments)/.test(n),
      )
      .map(([n, b]) => [n, hash(b)]),
  );
}
const objects = objectParts(source);
async function fresh(route, errors) {
  budget.workRemaining();
  context = await browser.newContext({
    serviceWorkers: "block",
    acceptDownloads: true,
    locale: "en-US",
    viewport: { width: 1400, height: 1000 },
  });
  await context.addInitScript(() =>
    localStorage.setItem(
      "openaec-office-instellingen",
      JSON.stringify({
        taal: "en",
        thema: "light",
        spelling: { controleren: false, autocorrectie: false },
      }),
    ),
  );
  await installStaticFence(context, new URL(`http://127.0.0.1:${server.httpServer.address().port}`).origin, report.externalAttempts);
  budget.workRemaining();
  page = await context.newPage();
  page.setDefaultTimeout(Math.min(45000, budget.workRemaining()));
  page.on("pageerror", (e) => errors.push(String(e)));
  watchStatic(page, route, appReceipt.files, "office");
  budget.workRemaining();
  await page.goto(
    `http://127.0.0.1:${server.httpServer.address().port}${route}`,
  );
  assert.equal(new URL(page.url()).pathname, route);
  assert.equal(
    await page.evaluate(() => typeof window.__TAURI_INTERNALS__),
    "undefined",
  );
}
async function open(bytes, name) {
  budget.workRemaining();
  await page
    .locator(".office > input[type=file]")
    .setInputFiles({
      name,
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: bytes,
    });
  await page.locator('[data-testid="xlsx-formula-input"]:visible').waitFor();
}
async function cell(address) {
  budget.workRemaining();
  const box = page.locator(".rekenblad-naamvak");
  await box.click();
  await box.fill(address);
  await box.press("Enter");
  return page.locator('[data-testid="xlsx-formula-input"]:visible');
}
async function visible(stage) {
  budget.workRemaining();
  const c13 = await cell("C13");
  assert.equal(await c13.inputValue(), "Note attached");
  const o = page.locator('.rekenblad-tekenobject[data-object-id="3"]');
  await o.waitFor();
  assert(!(await o.getAttribute("class")).includes("is-onbekend"));
  const path = o.locator("svg path");
  await path.waitFor({ state: "visible" });
  const geometry = await path.evaluate((el) => ({
    d: el.getAttribute("d"),
    fill: el.getAttribute("fill"),
    stroke: el.getAttribute("stroke"),
    viewBox: el.ownerSVGElement.getAttribute("viewBox"),
    length: el.getTotalLength(),
  }));
  assert.equal(geometry.fill, "#99CCFF");
  assert(geometry.length > 50);
  const [, , w, h] = geometry.viewBox.split(" ").map(Number);
  const ray = (a) => {
    const t = (a * Math.PI) / 10800000,
      rx = w / 2,
      ry = h / 2,
      r = (rx * ry) / Math.hypot(ry * Math.cos(t), rx * Math.sin(t));
    return [rx + r * Math.cos(t), ry + r * Math.sin(t)];
  };
  const values = geometry.d
    .match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)
    .map(Number);
  const start = ray(7798761),
    end = ray(347606);
  assert.equal(values.length, 9);
  assert.equal(values[5], 1);
  assert.equal(values[6], 1);
  for (const [a, b] of [
    [values[0], start[0]],
    [values[1], start[1]],
    [values[7], end[0]],
    [values[8], end[1]],
  ])
    assert(Math.abs(a - b) < 1e-8);
  await cell("A1");
  await page.screenshot({ path: `${out}/${stage}.png` });
  return geometry;
}
async function save(name) {
  budget.workRemaining();
  await page
    .locator('[data-testid="xlsx-scroll"]')
    .click({ position: { x: 700, y: 25 } });
  await page.keyboard.press("Control+Shift+s");
  const dialog = page.getByRole("dialog", { name: "Save as", exact: true });
  await dialog.waitFor();
  assert.equal(
    await dialog.locator("input[type=radio]:checked").inputValue(),
    "xlsx",
  );
  await dialog.locator("input").first().fill(name);
  const pending = page.waitForEvent("download");
  void pending.catch(() => {});
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  const download = await pending;
  await download.saveAs(`${out}/${name}`);
  const saved = await readFile(`${out}/${name}`);
  assert.deepEqual(objectParts(saved), objects);
  return saved;
}
async function edit(address, value) {
  budget.workRemaining();
  const input = await cell(address);
  await input.click();
  assert(await input.evaluate((e) => e === document.activeElement));
  await input.fill(value);
  await input.press("Enter");
}
async function marker(wanted) {
  budget.workRemaining();
  const input = await cell("H1");
  assert.equal(await input.inputValue(), wanted);
  const formula = await cell("I1");
  assert.equal(await formula.inputValue(), "=40+2");
  assert.match(
    await page
      .locator(
        '[data-oos-rastercel][aria-colindextext="I"][aria-rowindextext="1"]',
      )
      .getAttribute("aria-label"),
    /42/,
  );
}
async function history(key) {
  budget.workRemaining();
  await cell("H1");
  const o = page.locator(
    '[data-oos-rastercel][aria-colindextext="H"][aria-rowindextext="1"]',
  );
  const r = await o.boundingBox();
  assert(r && r.width && r.height);
  await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
  assert(
    await page.evaluate(() => {
      const e = document.activeElement,
        g = document.querySelector('[data-testid="xlsx-scroll"]');
      return !!g && (e === g || g.contains(e));
    }),
  );
  await page.keyboard.press(key);
}
try {
  budget.workRemaining();
  browser = await chromium.launch({ headless: true, timeout: Math.min(60000, budget.workRemaining()) });
  report.browserVersion = browser.version();
  budget.workRemaining();
  server = await preview({ configFile: false, base: "/office/", build: { outDir: appDir },
    preview: { host: "127.0.0.1", port: 0, open: false } });
  const result = { route: "/office/", errors: [], status: "failed" };
  report.routes.push(result);
  await fresh("/office/", result.errors);
  await open(source, "calcshapes-converted.xlsx");
  result.originalGeometry = await visible("office-original");
  const baseline = await save("office-preflight.xlsx");
  await settleStatic(); await context.close(); context = undefined;
  await fresh("/office/", result.errors);
  await open(baseline, "office-preflight.xlsx");
  await visible("office-preflight-reopened");
  result.shortPreflight = { focus: true, platformKeys: "Linux Control", actualSaveDownload: true, closedContextAndFreshReopen: true };
  await edit("I1", "=40+2"); await edit("H1", "QA_CHORD_380");
  await marker("QA_CHORD_380"); await history("Control+z"); await marker("");
  await history("Control+y"); await marker("QA_CHORD_380");
  const saved = await save("office-edited.xlsx");
  await settleStatic(); await context.close(); context = undefined;
  await fresh("/office/", result.errors);
  await open(saved, "office-edited.xlsx");
  await marker("QA_CHORD_380");
  result.reopenedGeometry = await visible("office-edited-reopened");
  const again = await save("office-reopened.xlsx");
  result.outputHashes = { preflight: hash(baseline), edited: hash(saved), reopened: hash(again) };
  assert.deepEqual(result.errors, []); await settleStatic();
  result.status = "collected-optimized-office-ui-edit-undo-redo-save-fresh-reopen";
  await context.close(); context = undefined; await stopServer();
  // The print test is a DIFFERENT page/server/context. No /src imports or
  // synthetic objects enter the Office application or act as app UI inputs.
  budget.workRemaining();
  server = await preview({ configFile: false, base: "/", build: { outDir: printDir },
    preview: { host: "127.0.0.1", port: 0, open: false } });
  budget.workRemaining();
  context = await browser.newContext({ serviceWorkers: "block" });
  await installStaticFence(context, new URL(`http://127.0.0.1:${server.httpServer.address().port}`).origin, report.externalAttempts);
  budget.workRemaining();
  page = await context.newPage();
  const printErrors = []; page.on("pageerror", e => printErrors.push(String(e)));
  watchStatic(page, "/", printBefore.receipt.files, "print-component");
  budget.workRemaining();
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`);
  assert.equal(new URL(page.url()).pathname, "/");
  assert.equal(await page.evaluate(() => typeof window.__TAURI_INTERNALS__), "undefined");
  await page.waitForFunction(() => !!window.__chord380Print && window.__chord380Print.status !== "running", null, { timeout: Math.min(60000, budget.workRemaining()) });
  const component = await page.evaluate(() => window.__chord380Print);
  assert.equal(component.status, "collected-not-native-or-app-print-acceptance", component.error);
  assert.equal(component.fixtureSha256, hash(source));
  assert.deepEqual(component.cases.map(c => c.case), ["source-major", "minor-flip", "major-rotated", "full-turn"]);
  for (const c of component.cases) {
    assert(c.checked > 1500 && c.inside > 100); assert.deepEqual(c.mismatches, []);
    const png = Buffer.from(c.png.split(",")[1], "base64");
    c.pngFile = `canvas-${c.case}.png`; c.pngSha256 = hash(png);
    await writeFile(`${out}/${c.pngFile}`, png);
    delete c.png;
  }
  report.canvas = component.cases;
  report.printComponentScope = "Exact production-source isolated canvas component, no app print-dialog/native/PDF workflow acceptance";
  assert.deepEqual(printErrors, []); await settleStatic();
  await context.close(); context = undefined; await stopServer();
  const appAfter = await verifyBuildReceipt({ outDir: appDir, route: "/office/", receiptPath: appReceiptPath, cwd: ctx.sourceRoot });
  assert.deepEqual(appAfter, appReceipt);
  assert.equal(hash(await readFile(appReceiptPath)), hash(appReceiptRaw));
  assert.equal(hash(await readFile(appDir + ".office-envelope.json")), hash(envelopeRaw));
  assert.deepEqual(await verifyPrint(ctx, printDir, printReceiptPath), printBefore);
  assert.deepEqual(identity(ctx.sourceRoot), ctx.application);
  assert.deepEqual(identity(ctx.harnessRoot), ctx.producer);
  assert.equal(hash(await readFile(sourceFile(ctx, "qa/sxc-chord-render/fixtures/calcshapes.sxc"))), originalSxc);
  assert.equal(hash(await readFile(sourceFile(ctx, "qa/sxc-chord-render/fixtures/calcshapes-converted.xlsx"))), hash(source));
  budget.workRemaining();
  report.buildsVerifiedBeforeAndAfter = true; report.sourceUnchanged = true;
  report.status = "functional-collected-optimized-office-and-separate-print-pending-xml-audit";
} catch (e) {
  primaryError = e; report.error = String(e.stack || e);
  try { if (page) await page.screenshot({ path: `${out}/failure.png`, timeout: 5000 }); } catch (captureError) { report.captureError = String(captureError); }
} finally {
  const cleanupErrors = [];
  try { await markCleanup(budget, primaryError); } catch (e) { cleanupErrors.push(String(e)); primaryError ||= e; }
  for (const [name, close] of [
    ["ownContextClosed", async () => { if (context) { await context.close(); context = undefined; } }],
    ["ownBrowserClosed", async () => { if (browser) { await browser.close(); browser = undefined; } }],
    ["ownStaticServersClosed", stopServer],
  ]) {
    try { await withDeadline(close, name, Math.min(10000, budget.cleanupRemaining())); report.cleanup[name] = true; }
    catch (e) { report.cleanup[name] = false; cleanupErrors.push(String(e.stack || e)); }
  }
  try { await settleStatic(); } catch (e) { primaryError ||= e; }
  report.cleanup.noLocalGuiOrRecording = true;
  report.cleanupErrors = cleanupErrors;
  if (cleanupErrors.length) { report.status = "failed"; primaryError ||= Error("Own resource cleanup failed"); }
  if (primaryError) report.status = "failed";
  await writeFile(`${out}/report.json`, JSON.stringify(report, null, 2) + "\n");
}
if (primaryError) throw primaryError;
