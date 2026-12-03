/** Regressie #412 voor de zichtbare Writer-knop tijdens typen en na ongedaan maken. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { strFromU8, unzipSync } from "fflate";
import { chromium } from "playwright";
import { preview } from "vite";

const server = await preview({
  configFile: false,
  build: { outDir: process.env.OOS_TEST_DIST ?? "dist" },
  preview: { host: "127.0.0.1", port: 0 },
});
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1450, height: 1000 } });
  page.setDefaultTimeout(15000);
  await page.addInitScript(() => localStorage.setItem("openaec-office-instellingen", JSON.stringify({
    taal: "en", spelling: { controleren: false },
  })));
  await page.goto(server.resolvedUrls.local[0]);
  await page.locator(".office > input[type=file]").setInputFiles("public/templates/nieuw.docx");
  const input = page.locator("[data-testid=yrs-input]:visible");
  const redo = page.getByRole("button", { name: "Redo", exact: true });
  await input.focus();
  assert.equal(await redo.isDisabled(), true);
  await redo.evaluate(knop => {
    window.redoActiveringen = 0;
    new MutationObserver(wijzigingen => {
      // Bij verwijderen van 'disabled' was de vorige waarde aanwezig, ook
      // wanneer de knop binnen dezelfde observer-beurt weer is uitgeschakeld.
      window.redoActiveringen += wijzigingen.filter(w => w.oldValue !== null).length;
    }).observe(knop, { attributes: true, attributeOldValue: true, attributeFilter: ["disabled"] });
  });
  const tekst = "Writer redo history";
  await page.keyboard.type(tekst, { delay: 75 });
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  await undo.click();
  await redo.click();
  await page.waitForFunction(knop => knop.disabled, await redo.elementHandle(), { timeout: 5000 });
  assert.equal(await page.evaluate(() => window.redoActiveringen), 1, "Only Undo may enable Redo");

  const download = page.waitForEvent("download");
  const dialog = page.getByRole("dialog", { name: "Save as", exact: true });
  const route = Promise.race([download.then(() => "download"), dialog.waitFor().then(() => "dialog")]);
  await input.focus();
  await page.keyboard.press("Control+s");
  if (await route === "dialog") await dialog.getByRole("button", { name: "Save", exact: true }).click();
  const bytes = await readFile(await (await download).path());
  assert.ok(strFromU8(unzipSync(bytes)["word/document.xml"]).includes(tekst), "Redo restored the typed text");
  console.log("Writer Redo stayed disabled while typing and restored the actual edit after Undo.");
} finally {
  await browser?.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
