import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { preview } from "vite";

const server = await preview({ build: { outDir: "dist" }, preview: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  await page.addInitScript(() => {
    localStorage.setItem("openaec-office-instellingen", JSON.stringify({ taal: "en" }));
    const lees = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function () {
      if (this.name === "unreadable.docx") throw Error("The selected document could not be read");
      if (this.name.startsWith("pending-")) {
        await new Promise(resolve => { window.hervatLezen = resolve; });
      }
      return lees.call(this);
    };
  });
  const buffer = await readFile("public/templates/nieuw.docx");
  const document = name => ({ name: name + ".docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer });
  await page.goto(server.resolvedUrls.local[0]);
  await page.locator('input[type="file"]').first().setInputFiles(document("Current"));
  await page.locator(".canvas-page").first().waitFor();
  await page.getByRole("tab", { name: "Review", exact: true }).click();
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  const dialoog = page.getByRole("dialog");
  const vergelijk = dialoog.getByRole("button", { name: "Compare", exact: true });
  const combineer = dialoog.getByRole("button", { name: "Combine", exact: true });
  async function wachtOpBestand(invoer, knop) {
    await invoer.setInputFiles(document("pending-original"));
    await page.waitForFunction(() => typeof window.hervatLezen === "function");
    assert.ok(await knop.isDisabled(), "Submission must wait for the selected file");
    await page.evaluate(() => { window.hervatLezen(); delete window.hervatLezen; });
    await dialoog.getByText("pending-original.docx", { exact: true }).waitFor();
    assert.ok(await knop.isEnabled());
  }
  const kies = dialoog.locator('input[type="file"]');
  await kies.setInputFiles(document("Original"));
  await dialoog.getByText("Original.docx", { exact: true }).waitFor();
  assert.ok(await vergelijk.isEnabled());
  await wachtOpBestand(kies, vergelijk);

  await dialoog.getByRole("button", { name: "Combine…", exact: true }).click();
  await dialoog.locator('input[multiple]').setInputFiles([document("Reviewer A"), document("Reviewer B")]);
  await dialoog.getByRole("textbox", { name: /Reviewer B\.docx/ }).waitFor();
  assert.ok(await combineer.isEnabled());
  await wachtOpBestand(dialoog.locator('input[type="file"]:not([multiple])'), combineer);
  await dialoog.locator('input[type="file"]:not([multiple])').setInputFiles(document("unreadable"));
  await dialoog.getByText("The selected document could not be read", { exact: true }).waitFor();
  assert.ok(await combineer.isDisabled(), "A failed replacement cannot use the previous original");
  console.log("Compare and Combine wait for the new original, including a failed replacement.");

} finally {
  await browser?.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
