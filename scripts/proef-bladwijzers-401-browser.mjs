/** #401: real browser input and downloaded DOCX oracle; no editor bridge/setters. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { strFromU8, unzipSync } from "fflate";
import { createServer } from "vite";
import { chromium } from "playwright";

const output = resolve(".local/bookmarks-401-browser");
mkdirSync(output, { recursive: true });
const fixture = readFileSync(process.argv[2]);
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
assert.equal(sha(fixture), "b738970e9a07f801dfac273640a01e6d01840f8a69f65dfdf5a64baec226272d");
const source = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const oracle = bytes => {
  const xml = strFromU8(unzipSync(bytes)["word/document.xml"]);
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const paragraphs = Array.from(doc.getElementsByTagName("w:p"));
  const bookmarks = {};
  const text = paragraphs.map((p, index) => {
    let text = "";
    for (const n of Array.from(p.getElementsByTagName("*"))) {
      if (n.tagName === "w:t") text += n.textContent;
      if (n.tagName === "w:bookmarkStart") bookmarks[n.getAttribute("w:name")] = { index, offset: text.length };
    }
    return text;
  });
  return { text, bookmarks };
};
const original = oracle(fixture);
assert.equal(original.text[original.bookmarks.BodyTarget.index], "BODY target tail");
assert.equal(original.bookmarks.BodyTarget.offset, 5);
assert.equal(original.text[original.bookmarks.CellTarget.index], "CELL target tail");
const report = { source, fixtureSha256: sha(fixture), route: "Vite development server / normal browser UI", platform: process.platform, cases: [], errors: [], cleanup: {} };
let browser, server;
const watchdog = setTimeout(() => { report.deadlineExceeded = true; void browser?.close(); }, 240_000);
try {
  server = await createServer({ server: { host: "127.0.0.1", port: 0, strictPort: false, open: false } });
  await server.listen();
  browser = await chromium.launch({ headless: true, timeout: 30_000 });
  report.browser = browser.version();
  const url = `http://127.0.0.1:${server.httpServer.address().port}/`;
  async function open(bytes, name) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: "en-US" });
    await context.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    page.on("pageerror", e => report.errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem("openaec-office-instellingen", JSON.stringify({ taal: "en", thema: "light", spelling: { controleren: false, autocorrectie: false } })));
    await page.goto(url);
    await page.locator(".office input[type=file]").first().setInputFiles({ name, mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: bytes });
    await page.locator(".office-tabpaneel:not([hidden]) .canvas-page canvas").first().waitFor({ timeout: 60_000 });
    await page.evaluate(() => document.fonts.ready);
    await page.locator(".office-tabpaneel:not([hidden]) .canvas-page canvas").first().click({ position: { x: 200, y: 100 } });
    return { context, page };
  }
  async function go(page, route, target) {
    await page.keyboard.press("Control+g");
    const dialog = page.getByRole("dialog", { name: "Go To", exact: true });
    await dialog.getByRole("option", { name: "Bookmark", exact: true }).click();
    const list = dialog.getByRole("list", { name: "Bookmarks", exact: true });
    assert.deepEqual(await list.getByRole("button").allTextContents(), ["BodyTarget", "CellTarget"]);
    const button = list.getByRole("button", { name: target, exact: true });
    if (route === "single") {
      await button.click();
      await page.keyboard.press("Escape");
    } else if (route === "double") await button.dblclick();
    else {
      await dialog.getByRole("textbox").fill(target === "BodyTarget" ? "1" : "2");
      await dialog.getByRole("button", { name: "Go To", exact: true }).click();
    }
    await dialog.waitFor({ state: "hidden" });
    assert.equal(await page.evaluate(() => document.activeElement?.tagName), "TEXTAREA", "Editor input must own focus before typing");
  }
  async function save(page, label) {
    const firstSave = !savedPages.has(page);
    const pending = page.waitForEvent("download");
    await page.keyboard.press("Control+s");
    if (firstSave) {
      const dialog = page.getByRole("dialog", { name: "Save as", exact: true });
      await dialog.getByLabel(/File name/i).fill(label);
      await dialog.getByRole("button", { name: "Save", exact: true }).click();
    }
    const download = await pending;
    savedPages.add(page);
    assert.match(download.suggestedFilename(), /\.docx$/);
    const path = resolve(output, `${label}.docx`);
    await download.saveAs(path);
    return readFileSync(path);
  }
  const savedPages = new WeakSet();
  for (const [route, target] of [["single", "BodyTarget"], ["double", "BodyTarget"], ["number", "BodyTarget"], ["double", "CellTarget"]]) {
    const label = `${route}-${target}`;
    const result = { route, target, passed: false };
    report.cases.push(result);
    let session, reopened;
    try {
      session = await open(fixture, `${label}.docx`);
      await go(session.page, route, target);
      // One actual key gives one deterministic Undo step; multi-key typing can
      // legitimately span several engine capture groups during initialisation.
      await session.page.keyboard.type("X");
      const undo = await session.page.getByRole("button", { name: "Undo", exact: true }).first().elementHandle();
      const redo = await session.page.getByRole("button", { name: "Redo", exact: true }).first().elementHandle();
      await session.page.waitForFunction(button => !button.disabled, undo);
      await session.page.keyboard.press("Control+z");
      await session.page.waitForFunction(button => !button.disabled, redo);
      const undone = await save(session.page, `${label}-undo`);
      assert.deepEqual(oracle(undone).text, original.text, "Undo preserves all body/cell text");
      await session.page.keyboard.press("Control+y");
      await session.page.waitForFunction(button => button.disabled, redo);
      const saved = await save(session.page, `${label}-saved`);
      const after = oracle(saved), expected = [...original.text];
      const loc = original.bookmarks[target];
      expected[loc.index] = expected[loc.index].slice(0, loc.offset) + "X" + expected[loc.index].slice(loc.offset);
      assert.deepEqual(after.text, expected, "Exact marker position; every other paragraph/cell unchanged");
      await session.page.screenshot({ path: resolve(output, `${label}.png`) });
      await session.context.close(); session = null;
      reopened = await open(saved, `${label}-reopened.docx`);
      await go(reopened.page, route, target);
      await reopened.page.keyboard.type("R");
      await reopened.page.waitForFunction(button => !button.disabled, await reopened.page.getByRole("button", { name: "Undo", exact: true }).first().elementHandle());
      const resaved = await save(reopened.page, `${label}-reopened`);
      const stored = after.bookmarks[target];
      expected[stored.index] = expected[stored.index].slice(0, stored.offset) + "R" + expected[stored.index].slice(stored.offset);
      assert.deepEqual(oracle(resaved).text, expected, "Fresh browser context resolves saved XML bookmark and inserts exactly there");
      Object.assign(result, { passed: true, savedSha256: sha(saved), reopenedSha256: sha(resaved), undoExact: true, markerExact: true, freshContextReopen: true, storedTarget: stored });
    } catch (e) {
      await (reopened ?? session)?.page.screenshot({ path: resolve(output, `${label}-failure.png`), timeout: 3000 }).catch(() => {});
      throw e;
    } finally {
      await session?.context.close();
      await reopened?.context.close();
    }
  }
  assert.deepEqual(report.errors, []);
  report.passed = true;
} catch (e) {
  report.passed = false;
  report.error = String(e.stack ?? e);
  throw e;
} finally {
  clearTimeout(watchdog);
  await browser?.close(); report.cleanup.browserClosed = true;
  await server?.close(); report.cleanup.serverClosed = true;
  writeFileSync(resolve(output, "report.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
}
