/** Uitsluitend RTF via het klembord naar echte DOCX-, XLSX- en PPTX-bestanden (#20). */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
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

async function openBestand(browser, extensie, invoer) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(20000);
  await page.addInitScript(() => localStorage.setItem("openaec-office-instellingen", JSON.stringify({
    taal: "en", spelling: { controleren: false },
  })));
  await page.goto(server.resolvedUrls.local[0]);
  await page.locator(".office > input[type=file]").setInputFiles(invoer ?? `public/templates/nieuw.${extensie}`);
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
  {
    const z = unzipSync(await readFile("public/templates/nieuw.docx"));
    const outer = '<w:tbl><w:tblPr><w:tblW w:type="dxa" w:w="6000"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid><w:tr>' +
      ["Here", "Outside"].map(t => `<w:tc><w:tcPr><w:tcW w:type="dxa" w:w="3000"/></w:tcPr><w:p><w:r><w:t>${t}</w:t></w:r></w:p></w:tc>`).join("") + "</w:tr></w:tbl><w:p/>";
    z["word/document.xml"] = strToU8(strFromU8(z["word/document.xml"]).replace(/<w:body>[\s\S]*?<w:sectPr/, `<w:body>${outer}<w:sectPr`));
    const page = await openBestand(browser,"docx",{ name:"Nested.docx", mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer:Buffer.from(zipSync(z)) });
    try {
      const canvas = page.locator(".canvas-page").first();
      await canvas.waitFor();
      await page.waitForLoadState("networkidle");
      const bounds = await canvas.boundingBox();
      await page.mouse.click(bounds.x+135,bounds.y+105);
      const input = page.locator("[data-testid=yrs-input]:visible");
      await input.evaluate(el => {
        const data = new DataTransfer();
        data.setData("text/html","<table><tr><td>North</td><td>East</td></tr><tr><td>South</td><td>West</td></tr></table>");
        el.dispatchEvent(new ClipboardEvent("paste",{bubbles:true,cancelable:true,clipboardData:data}));
      });
      await page.locator(".office-tab.is-gewijzigd").waitFor();
      const saved = await opslaan(page);
      const content = strFromU8(unzipSync(saved)["word/document.xml"]);
      const result = await page.evaluate(xml => {
        const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
        const doc = new DOMParser().parseFromString(xml,"application/xml");
        const outer = doc.getElementsByTagNameNS(ns,"tbl")[0];
        const inner = outer.getElementsByTagNameNS(ns,"tbl")[0];
        return inner && {
          text: Array.from(inner.getElementsByTagNameNS(ns,"tc"), c => c.textContent),
          width: Number(inner.getElementsByTagNameNS(ns,"tblW")[0].getAttributeNS(ns,"w")),
          outside: outer.getElementsByTagNameNS(ns,"tc")[outer.getElementsByTagNameNS(ns,"tc").length-1].textContent,
        };
      },content);
      assert.deepEqual(result?.text,["North","East","South","West"]);
      assert.ok(result.width>0 && result.width<=3000);
      assert.equal(result.outside,"Outside");
      await page.locator(".office > input[type=file]").setInputFiles({name:"Reopened.docx",mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",buffer:saved});
      await page.locator("[data-testid=yrs-input]:visible").waitFor();
      await page.getByRole("tab", {name:/Reopened.docx/}).waitFor();
      console.log("OK: a rich table pasted into a Writer cell retains its own grid, cells and parent width on save and reopen");
    } finally { await page.close(); }
  }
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
