/** Uitsluitend RTF via het klembord naar echte DOCX-, XLSX- en PPTX-bestanden (#20). */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { strFromU8, unzipSync } from "fflate";
import { chromium } from "playwright";
import { preview } from "vite";

const server = await preview({
  configFile: false,
  build: { outDir: process.env.OFFICE_TEST_DIST ?? "dist" },
  preview: { host: "127.0.0.1", port: 0 },
});
async function opslaan(page) {
  const download = page.waitForEvent("download");
  const dialog = page.getByRole("dialog", { name: "Save as", exact: true });
  const action = Promise.race([download.then(() => "download"), dialog.waitFor().then(() => "dialog")]);
  await page.keyboard.press("Control+s");
  if (await action === "dialog") await dialog.getByRole("button", { name: "Save", exact: true }).click();
  return readFile(await (await download).path());
}

async function openBestand(browser, extensie) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(20000);
  await page.addInitScript(() => localStorage.setItem("openaec-office-instellingen", JSON.stringify({
    taal: "en", spelling: { controleren: false },
  })));
  await page.goto(server.resolvedUrls.local[0]);
  await page.locator(".office > input[type=file]").setInputFiles(`public/templates/nieuw.${extensie}`);
  return page;
}

async function plakViaLint(page, rtf) {
  await page.evaluate(tekst => Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { read: async () => [{ types: ["application/rtf"], getType: async () => new Blob([tekst]) }] },
  }), rtf);
  await page.getByRole("button", { name: "Paste", exact: true }).click();
}

async function plakBij(element, rtf) {
  await element.evaluate((el, tekst) => {
    const data = new DataTransfer();
    data.setData("text/rtf", tekst);
    el.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }));
  }, rtf);
}

let browser;
try {
  browser = await chromium.launch();
  for (const route of ["paste", "ribbon"]) {
    const page = await openBestand(browser, "docx");
    try {
      const rtf = String.raw`{\rtf1\ansi {\b Vertex} slab}`;
      const input = page.locator("[data-testid=yrs-input]:visible");
      await input.focus();
      await page.keyboard.type("Anchor ");
      await page.locator(".office-tab.is-gewijzigd").waitFor();
      if (route === "ribbon") {
        await plakViaLint(page, rtf);
      } else {
        await plakBij(input, rtf);
      }
      await page.locator(".tekst-plakopties").waitFor();
      await input.focus();
      const xml = strFromU8(unzipSync(await opslaan(page))["word/document.xml"]);
      const runs = [...xml.matchAll(/<w:r(?:\s[^>]*)?>[\s\S]*?<\/w:r>/g)].map(m => m[0]);
      assert.ok(runs.some(r => /<w:b(?:\s[^>]*)?\s*\/>/.test(r) && />Vertex\s*</.test(r)), JSON.stringify(runs));
      assert.equal((xml.match(/Vertex/g) ?? []).length, 1, route);
      assert.ok(runs.some(r => !r.includes("<w:b") && r.includes(">slab<")), route);
      console.log(`OK: ${route} with RTF-only clipboard retained text and bold in DOCX`);
    } finally { await page.close(); }
  }
  const slidePage = await openBestand(browser, "pptx");
  try {
    const canvas = slidePage.locator("[data-testid=pptx-slide-canvas]:visible").first();
    await plakBij(canvas, String.raw`{\rtf1\ansi {\b Vertex} slab}`);
    await slidePage.locator(".office-tab.is-gewijzigd").waitFor();
    const xml = strFromU8(unzipSync(await opslaan(slidePage))["ppt/slides/slide1.xml"]);
    const runs = await slidePage.evaluate(xml => {
      const doc = new DOMParser().parseFromString(xml, "text/xml");
      return Array.from(doc.getElementsByTagNameNS("*", "r"), r => ({
        text: r.getElementsByTagNameNS("*", "t")[0]?.textContent,
        bold: r.getElementsByTagNameNS("*", "rPr")[0]?.getAttribute("b"),
      }));
    }, xml);
    assert.ok(runs.some(r => r.text?.trim() === "Vertex" && ["1", "true"].includes(r.bold)), JSON.stringify(runs));
    assert.ok(runs.some(r => r.text?.trim() === "slab" && !["1", "true"].includes(r.bold)), JSON.stringify(runs));
    console.log("OK: a rich RTF text box retains mixed formatting in the saved PPTX");
  } finally { await slidePage.close(); }
  const tabel = String.raw`{\rtf1\ansi\trowd\cellx1000\cellx2000\pard\intbl North\cell East\cell\row ` +
    String.raw`\trowd\cellx1000\cellx2000\pard\intbl South\cell West\cell\row}`;
  for (const ext of ["xlsx", "pptx"]) {
    const page = await openBestand(browser, ext);
    try {
      if (ext === "xlsx") {
        await page.locator(".rekenblad-naamvak:visible").waitFor();
        await plakViaLint(page, tabel);
      } else {
        const canvas = page.locator("[data-testid=pptx-slide-canvas]:visible").first();
        await plakBij(canvas, tabel);
      }
      await page.locator(".office-tab.is-gewijzigd").waitFor();
      const bytes = await opslaan(page);
      if (ext === "xlsx") {
        const { initWasm, openWorkbook } = await import("@betteroffice/xlsx");
        await initWasm(await readFile("vendor/rekenbladengine/xlsx_wasm_bg.wasm"));
        const boek = openWorkbook(bytes);
        try {
          assert.deepEqual(boek.rangeCells(0, "A1:B2").map(rij => rij.map(cel => cel.input)),
            [["North", "East"], ["South", "West"]]);
        } finally { boek.dispose(); }
      } else {
        const xml = strFromU8(unzipSync(bytes)["ppt/slides/slide1.xml"]);
        const cellen = await page.evaluate(xml => {
          const doc = new DOMParser().parseFromString(xml, "text/xml");
          return Array.from(doc.getElementsByTagNameNS("*", "tr"), rij =>
            Array.from(rij.getElementsByTagNameNS("*", "tc"), cel => cel.textContent));
        }, xml);
        assert.deepEqual(cellen, [["North", "East"], ["South", "West"]]);
      }
      console.log(`OK: ${ext} retained all four RTF table cells after saving`);
    } finally { await page.close(); }
  }
} finally {
  await browser?.close();
  await new Promise(done => server.httpServer.close(done));
}
