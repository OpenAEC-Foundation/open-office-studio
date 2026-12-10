/** Source-bound synthetic browser experiment; never a native acceptance test. */
import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { preview } from "vite";
import { chromium } from "playwright";
import { unzipSync, strFromU8 } from "fflate";
import { inventoryBuild } from "./writer-kernel-ab.mjs";

const label = process.argv[2] ?? "baseline";
assert.match(label, /^[a-zA-Z0-9_-]+$/);
const dir = `.local/paste-diagnostic-${label}`;
assert(!fs.existsSync(dir), "Retain existing run evidence; use a new label for a new allocation");
fs.mkdirSync(dir, { recursive: true });
const fixtures = "docs/tests/writer-paste-performance-20261210/fixtures";
const seed = JSON.parse(fs.readFileSync(`${fixtures}/manifest.json`)).seed;
const fixture = process.env.OOS_PASTE_FIXTURE ?? `${fixtures}/single-paragraph-canonical.docx`;
const modes = (process.env.OOS_PASTE_MODES ?? "default,offscreenReplay0").split(",");
const engineProfile = process.env.OOS_PASTE_ENGINE_PROFILE === "1";
const historyChecks = process.env.OOS_PASTE_HISTORY === "1";
const buildDir = process.env.OOS_PASTE_BUILD_DIR ?? ".local/writer-paste-diagnostic";
const buildIdentity = inventoryBuild(buildDir);
const maxRuntimeMs = Number(process.env.OOS_PASTE_MAX_MS ?? 420000);
assert(Number.isFinite(maxRuntimeMs) && maxRuntimeMs >= 30000 && maxRuntimeMs <= 420000);
const absoluteEnd = process.env.OOS_PASTE_AB_DEADLINE_UTC ? Date.parse(process.env.OOS_PASTE_AB_DEADLINE_UTC) : Infinity;
assert(absoluteEnd > Date.now() + maxRuntimeMs, "Whole run and cleanup must fit before the allocation deadline");
assert(modes.every(x => ["default", "offscreenReplay0"].includes(x)));
const source = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const fixtureSHA256 = createHash("sha256").update(fs.readFileSync(fixture)).digest("hex");
const harnessSHA256 = createHash("sha256").update(fs.readFileSync(new URL(import.meta.url))).digest("hex");
const server = await preview({ configFile: false, build: { outDir: buildDir }, preview: { host: "127.0.0.1", port: 0 } });
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
let browser;
const result = { source, fixture, fixtureSHA256, harnessSHA256,
  engineProfile, historyChecks, buildIdentity,
  allocation: { maxRuntimeMs, absoluteEndUTC: Number.isFinite(absoluteEnd) ? new Date(absoluteEnd).toISOString() : null },
  synthetic: true, bridge: "existing read-only app API bridge", variants: [] };
const deadline = setTimeout(() => { console.error("Absolute research deadline"); process.exitCode = 1; browser?.close(); server.httpServer.close(); }, maxRuntimeMs);

function text(bytes) {
  const xml = strFromU8(unzipSync(bytes)["word/document.xml"]);
  return [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m => m[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")).join("");
}
async function instrumentation(page) {
  await page.addInitScript(({ engineProfile }) => {
    localStorage.setItem("openaec-office-instellingen", JSON.stringify({ taal: "en", thema: "light", spelling: { controleren: true, autocorrectie: true } }));
    const log = window.__pasteDiagnostic = { events: [], longtasks: [], frames: [], workerCounts: {}, started: performance.now(), recording: false };
    const note = (kind, details = {}) => { if (log.recording && log.events.length < 4000) log.events.push({ t: performance.now(), kind, ...details }); };
    for (const kind of ["keydown", "paste", "beforeinput", "input"]) document.addEventListener(kind, e => note(kind, { key: e.key, inputType: e.inputType, clipboardTypes: e.clipboardData ? [...e.clipboardData.types] : undefined }), true);
    new PerformanceObserver(list => { if (log.recording) for (const x of list.getEntries()) if (log.longtasks.length < 2000) log.longtasks.push({ start: x.startTime, duration: x.duration }); }).observe({ type: "longtask" });
    document.fonts.addEventListener("loading", () => note("font-loading"));
    document.fonts.addEventListener("loadingdone", e => note("font-loadingdone", { count: e.fontfaces.length }));
    const NativeWorker = window.Worker;
    let serial = 0;
    window.Worker = class extends NativeWorker {
      constructor(url, options) {
        super(url, options);
        const id = ++serial;
        const observe = (direction, data) => {
          if (!log.recording) return;
          const type = data?.type ?? data?.kind ?? data?.method ?? typeof data;
          const key = `${id}:${direction}:${String(type)}`;
          log.workerCounts[key] = (log.workerCounts[key] ?? 0) + 1;
          const scalarProfile = value => value && typeof value === "object" ? Object.fromEntries(Object.entries(value).slice(0, 40).filter(([,v]) => ["number", "boolean", "string"].includes(typeof v))) : undefined;
          note("worker", { id, url: String(url).split("/").at(-1), direction, type: String(type), keys: data && typeof data === "object" ? Object.keys(data).slice(0, 12) : [],
            requestId: data?.id, ok: data?.ok, engineMs: data?.engineMs, workerTotalMs: data?.workerTotalMs, replayMs: data?.replayMs,
            layoutRevision: data?.layoutRevision, documentVersion: data?.documentVersion, layoutProvisional: data?.layoutProvisional,
            expectedFrameEpoch: data?.expectedFrameEpoch,
            engineProfile: scalarProfile(data?.engineProfile), replayedPages: Array.isArray(data?.replayedPages) ? data.replayedPages.length : data?.replayedPages,
            requestedPages: Array.isArray(data?.pages) ? data.pages.length : undefined,
            activePageIds: Array.isArray(data?.activePageIds) ? data.activePageIds.slice(0, 30) : undefined, displayWindow: scalarProfile(data?.displayWindow), background: data?.background,
            frame: data?.frame && { epoch: data.frame.epoch, pages: data.frame.pages?.length, version: data.frame.version },
            // A bounded call stack identifies a redundant host request without copying payloads.
            hostStack: direction === "send" && type === "sync" ? new Error().stack?.slice(0, 1800) : undefined });
        };
        this.addEventListener("message", e => observe("receive", e.data));
        const send = this.postMessage.bind(this);
        this.postMessage = (...args) => {
          // Explicit diagnostic variant only: SDK's existing profiler, no input/result edits.
          if (engineProfile && args[0]?.type === "applyInput") args[0] = { ...args[0], profile: true };
          observe("send", args[0]); return send(...args);
        };
      }
    };
    let last = performance.now();
    function frame(t) { if (log.recording && t - last > 40 && log.frames.length < 2000) log.frames.push({ t, gap: t - last }); last = t; requestAnimationFrame(frame); }
    requestAnimationFrame(frame);
  }, { engineProfile });
}
async function ready(page, file) {
  await page.locator("input[type=file]").first().setInputFiles(file);
  await page.waitForFunction(() => window.__appApis?.tekst()?.getEditorRef()?.getYrsSession() && document.querySelector(".canvas-page canvas"), null, { timeout: 90000 });
  await page.evaluate(() => document.fonts.ready);
}
async function snapshot(page) {
  return page.evaluate(() => {
    const ref = window.__appApis.tekst();
    const layout = ref.getEditorRef().getLayout();
    const scroller = document.querySelector(".docx-editor__scroll-container");
    return { t: performance.now(), pages: ref.getTotalPages(), layoutPages: layout?.pages?.length, partial: layout?.partial, fontStatus: document.fonts.status,
      scroll: scroller && { top: scroller.scrollTop, height: scroller.scrollHeight },
      canvases: [...document.querySelectorAll(".canvas-page")].map(p => { const r = p.getBoundingClientRect(), c = p.querySelector("canvas"); return { page: p.getAttribute("data-page-index"), visible: r.top < innerHeight && r.bottom > 160, width: c?.width, height: c?.height }; }),
      spellingPaths: document.querySelectorAll(".spelling-golflijnen path").length };
  });
}
try {
  browser = await chromium.launch({ headless: true });
  result.browser = browser.version();
  for (const mode of modes) {
    const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(45000);
      const record = { mode, errors: [], snapshots: [], rounds: [] };
      result.variants.push(record);
      page.on("pageerror", e => record.errors.push(e.message));
      await instrumentation(page);
      await page.goto(base + (mode === "offscreenReplay0" ? "?offscreenReplay=0" : ""));
      await ready(page, fixture);
      assert.equal(await page.evaluate(() => window.__appApis.tekst().getEditorRef().getYrsSession().paragraphs("body").map(p => p.text).join("")), seed);
      await page.locator(".canvas-page canvas:visible").first().click({ position: { x: 200, y: 120 } });
      await page.keyboard.press("Control+End");
      await page.evaluate(() => { window.__pasteDiagnostic.recording = true; });
      for (let round = 1; round <= 3; round++) {
        await page.keyboard.press("Control+a");
        await page.keyboard.press("Control+c");
        await page.keyboard.press("Control+End");
        const started = await page.evaluate(() => performance.now());
        await page.keyboard.press("Control+v");
        const r = { round, started, keyboardReturn: await page.evaluate(() => performance.now()), samples: [] };
        record.rounds.push(r);
        for (const after of round === 3 ? [250, 1000, 2500, 5000, 6500, 8500, 11000, 15000, 35000] : [250, 1000, 3000]) {
          const remaining = started + after - await page.evaluate(() => performance.now());
          if (remaining > 0) await page.waitForTimeout(remaining);
          const snap = await snapshot(page); r.samples.push(snap);
          if (round === 3 && [250, 1000, 2500, 5000, 6500, 8500, 11000, 35000].includes(after)) {
            const screenshotStart = await page.evaluate(() => performance.now());
            await page.screenshot({ path: `${dir}/${mode}-round3-${after}.png` });
            snap.screenshot = { scheduled: after, started: screenshotStart, completed: await page.evaluate(() => performance.now()) };
          }
        }
        const actual = await page.evaluate(() => window.__appApis.tekst().getEditorRef().getYrsSession().paragraphs("body").map(p => p.text).join(""));
        assert.equal(actual, seed.repeat(2 ** round));
        r.characters = actual.length;
        console.log(mode, "round", round, "chars", actual.length, "pages", r.samples.at(-1).pages);
      }
      record.diagnostics = await page.evaluate(() => { window.__pasteDiagnostic.recording = false; return window.__pasteDiagnostic; });
      if (historyChecks) {
        // Strict functional checks after the timed idle window; no history operation forces the timing result.
        const history = record.history = [];
        for (const [key, copies, suffix] of [["Control+z", 4, "undo"], ["Control+y", 8, "redo"]]) {
          if (suffix === "redo") {
            await page.locator(".canvas-page canvas:visible").last().click({ position: { x: 200, y: 120 } });
          }
          await page.keyboard.press(key);
          await page.waitForFunction(expected => window.__appApis.tekst().getEditorRef().getYrsSession().paragraphs("body").map(p => p.text).join("") === expected, seed.repeat(copies));
          await page.keyboard.press("Control+Shift+s");
          const saveAs = page.getByRole("dialog", { name: "Save as", exact: true });
          await saveAs.getByLabel(/File name/i).fill(`paste-${label}-${mode}-${suffix}`);
          const pending = page.waitForEvent("download");
          await saveAs.getByRole("button", { name: "Save", exact: true }).click();
          const saved = await pending, file = `${dir}/${mode}-${suffix}.docx`;
          await saved.saveAs(file);
          const bytes = fs.readFileSync(file); assert.equal(text(bytes), seed.repeat(copies));
          history.push({ key, copies, characters: seed.length * copies, path: file, sha256: createHash("sha256").update(bytes).digest("hex"), exact: true });
        }
        // Save As may move focus to the application chrome. Requalify body focus before the final Ctrl+S.
        await page.locator(".canvas-page canvas:visible").last().click({ position: { x: 200, y: 120 } });
      }
      await page.keyboard.press(historyChecks ? "Control+Shift+s" : "Control+s");
      const dialog = page.getByRole("dialog", { name: "Save as", exact: true });
      await dialog.getByLabel(/File name/i).fill(`paste-${label}-${mode}`);
      const downloadPromise = page.waitForEvent("download");
      await dialog.getByRole("button", { name: "Save", exact: true }).click();
      const download = await downloadPromise;
      const path = `${dir}/${mode}.docx`; await download.saveAs(path);
      const bytes = fs.readFileSync(path); assert.equal(text(bytes), seed.repeat(8));
      record.output = { path, sha256: createHash("sha256").update(bytes).digest("hex"), characters: text(bytes).length, exact: true };
      const reopen = await browser.newContext({ viewport: { width: 1366, height: 900 } });
      try {
        const next = await reopen.newPage(); await instrumentation(next); await next.goto(base); await ready(next, path);
        assert.equal(await next.evaluate(() => window.__appApis.tekst().getEditorRef().getYrsSession().paragraphs("body").map(p => p.text).join("")), seed.repeat(8));
        record.freshContextReopen = await snapshot(next);
      } finally { await reopen.close(); }
    } finally { await context.close(); fs.writeFileSync(`${dir}/results.json`, JSON.stringify(result, null, 2)); }
  }
  result.complete = true;
} catch (error) {
  result.failure = { message: error.message, stack: error.stack }; process.exitCode = 1; console.error(error);
} finally {
  clearTimeout(deadline);
  await browser?.close();
  await new Promise(resolve => server.httpServer.close(resolve));
  result.cleanup = { browserClosed: true, serverClosed: true };
  fs.writeFileSync(`${dir}/results.json`, JSON.stringify(result, null, 2));
}
