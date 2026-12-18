/** Only a private Linux job. Run a fresh app build with no instrumented model or editor bridge. */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { resolve } from "node:path";
import { preview } from "vite";
import { chromium } from "playwright";
import { verifyBuildReceipt } from "../../scripts/writer-proefbuild.mjs";
import {
  available,
  fixture,
  read,
  sha,
  summarize,
  validateEdit,
} from "./checks.mjs";

const clock = read("../evidence/clock.json");
assert.equal(process.platform, "linux");
assert.equal(process.env.GITHUB_RUN_ID, clock.run);
assert.equal(process.env.GITHUB_SHA, clock.request.qaSource);
assert.equal(process.env.GITHUB_JOB, "perf74");
assert.equal(process.env.OFFICE_TEST_SOURCE, clock.request.appSource);
assert(Date.now() < clock.workEnd);
const route = "/office/",
  outDir = ".local/dist74",
  receiptPath = outDir + ".build.json";
const input = ".local/prestatie/rekenbladen/100k-rijen-30-kolommen.xlsx";
const report = {
  status: "RUNNING",
  run: clock.run,
  source: clock.request.appSource,
  tree: clock.request.appTree,
  route,
  started: Date.now(),
  availableKiB: available(),
  fixture: fixture(
    read(".local/prestatie/rekenbladen/manifest.json"),
    readFileSync(input),
  ),
  buildSha256: sha(readFileSync(receiptPath)),
  errors: [],
  blockedExternal: [],
  samples: [],
  cleanup: {},
  edits: [],
  scroll: { steps: [] },
};
function save(stage) {
  report.stage = stage;
  writeFileSync("../evidence/result.tmp", JSON.stringify(report, null, 2));
  renameSync("../evidence/result.tmp", "../evidence/result.json");
}
async function verify() {
  const built = await verifyBuildReceipt({ outDir, route, receiptPath });
  assert.equal(built.source, report.source);
  assert.equal(built.tree, report.tree);
  return Object.keys(built.files).length;
}
const grid = '[data-testid="xlsx-scroll"]',
  formula = '[data-testid="xlsx-formula-input"]';
const address = ".rekenblad-naamvak",
  row = ".rekenblad-rijkoppen > [data-spoor]";
let browser,
  server,
  origin,
  monitor,
  sampling,
  expired = false;
// Timer callbacks can run after queued promise continuations. Recheck the
// original absolute cutoff synchronously at every driver action boundary.
function inputBudget(cap = 30000) {
  const left = clock.workEnd - Date.now();
  assert(!expired && left > 0, "Absolute input deadline");
  return Math.min(cap, left);
}
async function newDocument(file) {
  inputBudget();
  const page = await browser.newPage({
    viewport: { width: 1366, height: 900 },
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(30000);
  page.on("pageerror", (e) => report.errors.push(e.message));
  page.on("crash", () => report.errors.push("page crashed"));
  await page.route("**/*", (request) => {
    const url = new URL(request.request().url());
    if (url.origin === origin || url.protocol === "data:")
      return request.continue();
    if (report.blockedExternal.length < 10)
      report.blockedExternal.push(url.origin);
    return request.abort();
  });
  await page.addInitScript(() =>
    localStorage.setItem(
      "openaec-office-instellingen",
      JSON.stringify({ taal: "en", thema: "light" }),
    ),
  );
  await page.goto(origin + route, { timeout: inputBudget() });
  assert.equal(new URL(page.url()).pathname, route);
  const picker = page.locator(".office > input[type=file]");
  await picker.waitFor({ state: "attached" });
  const start = performance.now();
  await picker.setInputFiles(file, { timeout: inputBudget(360000) });
  return { page, start };
}
async function cell(page, a, value, timeout = 30000) {
  await page.waitForFunction(
    ({ formula, address, a, value }) => {
      const f = document.querySelector(formula),
        n = document.querySelector(address);
      return (
        n &&
        n.value === a &&
        n !== document.activeElement &&
        f &&
        f.value === value &&
        f.getClientRects().length &&
        !f.disabled &&
        !f.readOnly
      );
    },
    { formula, address, a, value },
    { timeout },
  );
}
async function edit(page, start, initial, value, next, wasDirty = false) {
  const result = { value };
  report.edits.push(result);
  await page.locator(grid + ":visible").waitFor({ timeout: 360000 });
  result.gridMs = performance.now() - start;
  await cell(page, "A1", initial);
  result.wasDirty = wasDirty;
  assert.equal(
    await page.locator(".office-tab.is-gewijzigd").count(),
    Number(wasDirty),
  );
  result.readyMs = performance.now() - start;
  save("ready-" + value);
  const field = page.locator(formula + ":visible");
  await field.click({ timeout: inputBudget() });
  assert(
    await field.evaluate(
      (e) => document.activeElement === e && document.hasFocus(),
    ),
  );
  inputBudget();
  await page.keyboard.press("Control+a");
  const begin = performance.now();
  for (const digit of value) {
    inputBudget();
    await page.keyboard.press(digit);
  }
  result.typed = await field.inputValue();
  result.typedMs = performance.now() - start;
  result.typeDurationMs = performance.now() - begin;
  assert.equal(result.typed, value);
  assert(
    await field.evaluate(
      (e) => document.activeElement === e && document.hasFocus(),
    ),
  );
  inputBudget();
  await page.keyboard.press("Enter");
  await page.locator(".office-tab.is-gewijzigd:visible").waitFor();
  result.dirtyMs = performance.now() - start;
  result.changed = true;
  save("dirty-" + value);
  await cell(page, "A2", next);
  result.away = await page.locator(address).inputValue();
  result.commitAndAdvanceMs = performance.now() - begin;
  const name = page.locator(address + ":visible");
  await name.fill("A1", { timeout: inputBudget() });
  await name.press("Enter", { timeout: inputBudget() });
  await cell(page, "A1", value);
  result.back = await name.inputValue();
  result.readback = await field.inputValue();
  result.readbackMs = performance.now() - start;
  validateEdit(result, value);
  save("confirmed-" + value);
}
async function persist(page, file, expected) {
  inputBudget();
  const start = performance.now();
  const download = page.waitForEvent("download", { timeout: 150000 });
  const dialog = page.getByRole("dialog", { name: "Save as", exact: true });
  const first = Promise.race([
    download.then(() => "download"),
    dialog.waitFor({ timeout: 150000 }).then(() => "dialog"),
  ]);
  // Closing a page after expiry may reject pending listeners.
  void first.catch(() => {});
  inputBudget();
  await page.keyboard.press("Control+s");
  if ((await first) === "dialog") {
    const button = dialog.getByRole("button", { name: "Save", exact: true });
    await button.click({ timeout: inputBudget() });
  }
  const actual = await download;
  inputBudget();
  await actual.saveAs(file);
  const saved = {
    milliseconds: performance.now() - start,
    sha256: sha(readFileSync(file)),
  };
  report.lastSave = saved;
  save("saved-" + expected);
  await page.close();
  available();
  const reopened = await newDocument(file);
  await cell(reopened.page, "A1", expected, 360000);
  saved.reopened = expected;
  saved.reopenMs = performance.now() - reopened.start;
  await reopened.page.close();
  return saved;
}
async function preflight() {
  const { page, start } = await newDocument("public/templates/nieuw.xlsx");
  await edit(page, start, "", "743", "");
  report.preflight = await persist(
    page,
    resolve("../evidence/preflight.xlsx"),
    "743",
  );
  save("preflight");
}
async function scroll(page) {
  const view = page.locator(grid + ":visible");
  const box = await view.boundingBox();
  assert(box && box.width > 100 && box.height > 100);
  inputBudget();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.locator(row).first().waitFor();
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        window.times74 = [];
        function tick(t) {
          if (!window.times74) return;
          if (window.times74.length < 10000) window.times74.push(t);
          if (window.times74.length === 2) resolve();
          requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      }),
  );
  const snapshot = () =>
    page.evaluate(
      ({ grid, row }) => ({
        top: document.querySelector(grid).scrollTop,
        header: Number(document.querySelector(row).dataset.spoor),
      }),
      { grid, row },
    );
  for (let i = 0; i < 12; i++) {
    const sign = i % 2 ? -1 : 1,
      { top: from, header: first } = await snapshot();
    const t = performance.now();
    inputBudget();
    await page.mouse.wheel(0, sign * 120);
    await page.waitForFunction(
      ({ grid, row, sign, from, first }) => {
        const s = document.querySelector(grid),
          h = document.querySelector(row);
        return (
          s &&
          h &&
          (s.scrollTop - from) * sign > 0 &&
          (Number(h.dataset.spoor) - first) * sign > 0
        );
      },
      { grid, row, sign, from, first },
    );
    const ms = performance.now() - t;
    await page.waitForTimeout(180);
    const { top: to, header: last } = await snapshot();
    report.scroll.steps.push({ from, to, first, last, ms });
    save("wheel-" + (i + 1));
  }
  report.scroll.frames = await page.evaluate(() => {
    const t = window.times74;
    window.times74 = null;
    return t.slice(1).map((v, i) => v - t[i]);
  });
  report.scroll.summary = summarize(report.scroll);
  save("scrolled");
}
// Browser-wide CDP only identifies this private browser's processes.
// Summed Linux RSS can double count shared mappings; it is a sampled proxy.
async function sample(cdp) {
  const { processInfo } = await cdp.send("SystemInfo.getProcessInfo");
  let sumKiB = 0,
    readPids = 0;
  for (const { id } of processInfo) {
    if (!Number.isSafeInteger(id) || id < 1) continue;
    try {
      const match = /^VmRSS:\s+(\d+) kB$/m.exec(
        readFileSync("/proc/" + id + "/status", "utf8"),
      );
      if (match) {
        sumKiB += Number(match[1]);
        readPids++;
      }
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  report.samples.push({
    at: Date.now(),
    readPids,
    total: processInfo.length,
    sumKiB,
  });
}

save("opening");
const deadline = setTimeout(() => {
  expired = true;
  save("expired");
  void browser?.close().catch(() => {});
}, clock.workEnd - Date.now());
try {
  report.files = await verify();
  inputBudget();
  server = await preview({
    configFile: false,
    base: route,
    build: { outDir },
    preview: { host: "127.0.0.1", port: 0, open: false },
  });
  origin = "http://127.0.0.1:" + server.httpServer.address().port;
  browser = await chromium.launch({ headless: true, timeout: inputBudget() });
  report.chromium = browser.version();
  await preflight();
  const cdp = await browser.newBrowserCDPSession();
  const poll = () => {
    if (!sampling)
      sampling = sample(cdp)
        .catch((e) => {
          report.memoryError = String(e);
        })
        .finally(() => {
          sampling = null;
        });
  };
  report.beforeLargeKiB = available();
  monitor = setInterval(poll, 1000);
  poll();
  save("large-upload");
  const { page, start } = await newDocument(input);
  await edit(page, start, "1", "7401", "2");
  await scroll(page);
  await edit(page, performance.now(), "7401", "7402", "2", true);
  assert(
    Date.now() + 8 * 60000 <= clock.workEnd,
    "Reserve for save and fresh reopen unavailable",
  );
  report.largeSave = await persist(page, resolve(".local/edited.xlsx"), "7402");
  assert.equal(sha(readFileSync(input)), report.fixture.sha256);
  assert.deepEqual(report.errors, []);
  report.functional = true;
} catch (error) {
  report.error = String(error.stack);
  throw error;
} finally {
  clearInterval(monitor);
  try {
    if (browser) await browser.close();
    report.cleanup.browserClosed = browser ? !browser.isConnected() : null;
    await sampling;
    if (server)
      await new Promise((ok, fail) =>
        server.httpServer.close((err) => (err ? fail(err) : ok())),
      );
    report.cleanup.previewClosed = server ? !server.httpServer.listening : null;
    report.verifiedFilesAfter = await verify();
    report.finished = Date.now();
    report.peakSampledRssKiB =
      Math.max(0, ...report.samples.map((s) => s.sumKiB)) || null;
    assert(!expired && Date.now() < clock.workEnd);
    if (
      report.functional &&
      report.cleanup.browserClosed &&
      report.cleanup.previewClosed
    )
      report.status = "PASS";
  } finally {
    clearTimeout(deadline);
    if (report.status !== "PASS") report.status = "FAIL";
    save(report.stage);
  }
}
