/** Clipboard interoperability through the editors and their saved DOCX, XLSX and PPTX files (#20). */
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

async function opslaanAls(page) {
  await page.getByRole("button", { name: "Save as", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Save as", exact: true });
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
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

async function plakWerkbladInEditors(browser) {
  const { initWasm, openWorkbook } = await import("@betteroffice/xlsx");
  await initWasm(await readFile("vendor/rekenbladengine/xlsx_wasm_bg.wasm"));
  const boek = openWorkbook(await readFile("public/templates/nieuw.xlsx"));
  let bytes;
  try {
    boek.editCell(0, 0, 0, "Ledger");
    boek.editCell(0, 0, 1, "0.125");
    boek.setNumberFormat(0, "B1", { type: "custom", pattern: "0.0%" });
    boek.patchRangeStyle(0, "A1", { bold: true });
    boek.patchRangeStyle(0, "B1", { italic: true });
    bytes = Buffer.from(boek.save());
  } finally { boek.dispose(); }
  const context = await browser.newContext({ viewport: {width: 1440, height: 1000}, permissions: ["clipboard-read", "clipboard-write"] });
  try {
    const sheet = await openBestand(context, "xlsx", {name: "Ledger.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: bytes});
    const range = sheet.locator(".rekenblad-naamvak:visible");
    await range.fill("A1:B1");
    await range.press("Enter");
    await sheet.keyboard.press("Control+c");
    const clipboard = await sheet.evaluate(async () => {
      const [item] = await navigator.clipboard.read();
      return { html: await (await item.getType("text/html")).text(), text: await (await item.getType("text/plain")).text() };
    });
    assert.match(clipboard.html, /font-weight:\s*bold/i);
    assert.match(clipboard.text, /Ledger\t12[.,]5%/);
    const parts = unzipSync(await readFile("public/templates/nieuw.docx"));
    const partName = "word/document.xml";
    parts[partName] = strToU8(strFromU8(parts[partName]).replace(/<w:body>[\s\S]*?<w:sectPr/,
      "<w:body><w:p><w:r><w:t>Overview</w:t></w:r></w:p><w:sectPr"));
    for (const ext of ["docx", "pptx"]) {
      const page = await openBestand(context, ext, ext === "docx" ? {
        name: "Overview.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        buffer: Buffer.from(zipSync(parts)),
      } : undefined);
      await page.bringToFront();
      const input = page.locator(ext === "docx" ? "[data-testid=yrs-input]:visible" : "[data-testid=pptx-slide-canvas]:visible").first();
      await input.waitFor();
      await page.waitForLoadState("networkidle");
      await input.focus();
      if (ext === "docx") {
        const canvas = page.locator(".canvas-page").first();
        const bounds = await canvas.boundingBox();
        await page.mouse.click(bounds.x + 120, bounds.y + 105);
        await input.focus();
        await page.keyboard.press("End");
      } else {
        const bounds = await input.boundingBox();
        await page.mouse.click(bounds.x + bounds.width * 0.94, bounds.y + bounds.height * 0.92);
      }
      if (ext === "docx") {
        await page.evaluate(() => {
          window.addEventListener("paste", e => {
            window.copiedCellHtml = e.clipboardData?.getData("text/html");
          }, {capture: true, once: true});
        });
      }
      const vorigeCanvas = ext === "pptx" ? await input.elementHandle() : null;
      await page.keyboard.press("Control+v");
      if (vorigeCanvas) {
        await vorigeCanvas.waitForElementState("hidden");
        await input.waitFor();
      }
      await page.locator(".office-tab.is-gewijzigd").waitFor();
      if (ext === "docx") {
        assert.match(await page.evaluate(() => window.copiedCellHtml), /font-weight:\s*bold/i);
      }
      const part = ext === "docx" ? "word/document.xml" : "ppt/slides/slide1.xml";
      const file = await opslaanAls(page);
      const xml = strFromU8(unzipSync(file)[part]);
      const cells = await page.evaluate(xml => {
        const doc = new DOMParser().parseFromString(xml, "text/xml");
        return Array.from(doc.getElementsByTagNameNS("*", "tc"), cell => {
          const content = [...cell.getElementsByTagNameNS("*", "t")].map(e => e.textContent).join("");
          const props = [...cell.getElementsByTagNameNS("*", "rPr")];
          const has = (k) => props.some(e => ["true", "1"].includes(e.getAttribute(k)) ||
            [...e.getElementsByTagNameNS("*", k)].some(v => !["0","false"].includes(v.getAttributeNS(e.namespaceURI, "val"))));
          return {content, bold: has("b"), italic: has("i")};
        });
      }, xml);
      assert.deepEqual(cells.map(c => c.content), ["Ledger", "12.5%"], ext);
      assert.equal(cells[0].bold, true, JSON.stringify({ ext, cells }));
      assert.equal(cells[1].italic, true, JSON.stringify(cells));
      await page.locator(".office > input[type=file]").setInputFiles({name: "Reopened." + ext,
        mimeType: "application/octet-stream", buffer: file});
      await page.getByRole("tab", {name: new RegExp("Reopened[.]" + ext)}).waitFor();
      await input.waitFor();
      console.log("OK: actual Spreadsheet clipboard copied formatted text and a displayed percentage into " + ext);
      await page.close();
    }
  } finally { await context.close(); }
}

async function plakDiaTekstInWerkblad(browser) {
  const pptx = await import("@betteroffice/pptx");
  const xlsx = await import("@betteroffice/xlsx");
  await pptx.initWasm(
    await readFile(
      "node_modules/@betteroffice/pptx/dist/generated/pptx_wasm_bg.wasm",
    ),
  );
  await xlsx.initWasm(
    await readFile("vendor/rekenbladengine/xlsx_wasm_bg.wasm"),
  );
  const deck = pptx.openPresentation(
    await readFile("public/templates/nieuw.pptx"),
  );
  const snap = deck.snapshot(),
    width = snap.widthEmu,
    height = snap.heightEmu;
  deck.addTextBox(snap.slides[0].id, {
    name: "Clipboard source",
    rect: {
      x: Math.round(width * 0.15),
      y: Math.round(height * 0.7),
      width: Math.round(width * 0.42),
      height: Math.round(height * 0.2),
    },
    text: "North example",
    style: { bold: true, fontSizePt: 22 },
  });
  const parts = unzipSync(deck.save());
  deck.dispose();
  const part = "ppt/slides/slide1.xml";
  const xml = strFromU8(parts[part]);
  const at = xml.indexOf("North example");
  assert.ok(at > 0);
  const pEnd = xml.indexOf("</a:p>", at) + 6;
  parts[part] = strToU8(
    xml.slice(0, pEnd) +
      '<a:p><a:r><a:rPr i="1"/><a:t>South example</a:t></a:r></a:p>' +
      xml.slice(pEnd),
  );
  const ctx = await browser.newContext({
    permissions: ["clipboard-read", "clipboard-write"],
  });
  try {
    const source = await openBestand(ctx, "pptx", {
      name: "Source.pptx",
      mimeType: "application/octet-stream",
      buffer: Buffer.from(zipSync(parts)),
    });
    const canvas = source
      .locator("[data-testid=pptx-slide-canvas]:visible")
      .first();
    await canvas.waitFor();
    await source.waitForLoadState("networkidle");
    const r = await canvas.boundingBox();
    await source.mouse.click(r.x + r.width * 0.152, r.y + r.height * 0.8);
    await source
      .locator("[data-testid=pptx-resize-nw]:visible")
      .first()
      .waitFor();
    await source.keyboard.press("Control+c");
    const contents = await source.evaluate(async () => {
      const items = await navigator.clipboard.read();
      return {
        plain: await (await items[0].getType("text/plain")).text(),
        html: await (await items[0].getType("text/html")).text(),
      };
    });
    assert.match(contents.plain, /North example\s+South example/);
    assert.match(contents.html, /bold/);
    assert.match(contents.html, /italic/);
    const sheet = await openBestand(ctx, "xlsx");
    await sheet.bringToFront();
    const cell = sheet.locator(".rekenblad-naamvak:visible");
    await cell.fill("C3");
    await cell.press("Enter");
    await sheet.keyboard.press("Control+v");
    await sheet.locator(".office-tab.is-gewijzigd").waitFor();
    const bytes = await opslaanAls(sheet);
    const wb = xlsx.openWorkbook(bytes);
    try {
      assert.equal(wb.cell(0, 2, 2).input, "North example");
      assert.equal(wb.selectionFormatting(0, "C3").bold, true);
      assert.equal(wb.cell(0, 3, 2).input, "South example");
      assert.equal(wb.selectionFormatting(0, "C4").italic, true);
    } finally {
      wb.dispose();
    }
    console.log(
      "OK: actual Presentation clipboard copied two paragraphs into independently formatted Spreadsheet rows",
    );
  } finally {
    await ctx.close();
  }
}

async function plakWriterTekstInEditors(browser) {
  const context = await browser.newContext({
    permissions: ["clipboard-read", "clipboard-write"],
  });
  try {
    const parts = unzipSync(await readFile("public/templates/nieuw.docx"));
    const file = "word/document.xml";
    const xml = strFromU8(parts[file]);
    parts[file] = strToU8(
      xml.replace(
        /<w:body>[\s\S]*?<w:sectPr/,
        "<w:body><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>North example</w:t></w:r></w:p><w:p><w:r><w:rPr><w:i/></w:rPr><w:t>South example</w:t></w:r></w:p><w:sectPr",
      ),
    );
    const page = await openBestand(context, "docx", {
      name: "Source.docx",
      mimeType: "application/octet-stream",
      buffer: Buffer.from(zipSync(parts)),
    });
    const canvas = page.locator(".canvas-page").first();
    await canvas.waitFor();
    await page.waitForLoadState("networkidle");
    const bounds = await canvas.boundingBox();
    await page.mouse.click(bounds.x + 120, bounds.y + 105);
    await page.locator("[data-testid=yrs-input]:visible").first().focus();
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Control+c");
    const clipboard = await page.evaluate(async () => {
      const [item] = await navigator.clipboard.read();
      return {
        html: await (await item.getType("text/html")).text(),
        text: await (await item.getType("text/plain")).text(),
      };
    });
    assert.equal(clipboard.text, "North example\nSouth example");
    assert.match(clipboard.html, /font-weight:bold/);
    assert.match(clipboard.html, /font-style:italic/);

    const sheet = await openBestand(context, "xlsx");
    await sheet.bringToFront();
    const cell = sheet.locator(".rekenblad-naamvak:visible");
    await cell.fill("C3");
    await cell.press("Enter");
    await sheet.keyboard.press("Control+v");
    await sheet.locator(".office-tab.is-gewijzigd").waitFor();
    const xlsx = await import("@betteroffice/xlsx");
    await xlsx.initWasm(
      await readFile("vendor/rekenbladengine/xlsx_wasm_bg.wasm"),
    );
    const workbook = xlsx.openWorkbook(await opslaanAls(sheet));
    try {
      assert.equal(workbook.cell(0, 2, 2).input, "North example");
      assert.equal(workbook.selectionFormatting(0, "C3").bold, true);
      assert.equal(workbook.cell(0, 3, 2).input, "South example");
      assert.equal(workbook.selectionFormatting(0, "C4").italic, true);
    } finally {
      workbook.dispose();
    }
    const slide = await openBestand(context, "pptx");
    await slide.bringToFront();
    const surface = slide
      .locator("[data-testid=pptx-slide-canvas]:visible")
      .first();
    await surface.waitFor();
    await slide.waitForLoadState("networkidle");
    const rect = await surface.boundingBox();
    await slide.mouse.click(
      rect.x + rect.width * 0.94,
      rect.y + rect.height * 0.92,
    );
    await slide.keyboard.press("Control+v");
    await slide.locator(".office-tab.is-gewijzigd").waitFor();
    const saved = strFromU8(
      unzipSync(await opslaanAls(slide))["ppt/slides/slide1.xml"],
    );
    const runs = await slide.evaluate((xml) => {
      const doc = new DOMParser().parseFromString(xml, "text/xml");
      return [...doc.getElementsByTagNameNS("*", "r")].map((r) => ({
        text: r.getElementsByTagNameNS("*", "t")[0]?.textContent,
        bold: r.getElementsByTagNameNS("*", "rPr")[0]?.getAttribute("b"),
        italic: r.getElementsByTagNameNS("*", "rPr")[0]?.getAttribute("i"),
      }));
    }, saved);
    assert.match(
      String(runs.find((r) => r.text === "North example")?.bold),
      /^(?:true|1)$/,
    );
    assert.match(
      String(runs.find((r) => r.text === "South example")?.italic),
      /^(?:true|1)$/,
    );
    console.log(
      "OK: actual Writer clipboard preserves distinct paragraph formatting in saved Spreadsheet and Presentation files",
    );
    await page.bringToFront();
    await page.locator("[data-testid=yrs-input]:visible").first().focus();
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Control+x");
    await page.locator(".office-tab.is-gewijzigd").waitFor();
    const geknipt = await page.evaluate(async () => {
      const [item] = await navigator.clipboard.read();
      return {
        html: await (await item.getType("text/html")).text(),
        text: await (await item.getType("text/plain")).text(),
      };
    });
    assert.equal(geknipt.text, clipboard.text);
    assert.match(geknipt.html, /font-weight:bold/);
    assert.match(geknipt.html, /font-style:italic/);
    const naKnip = strFromU8(unzipSync(await opslaanAls(page))[file]);
    assert.doesNotMatch(naKnip, /North example|South example/);
    await page.locator("[data-testid=yrs-input]:visible").first().focus();
    await page.keyboard.press("Control+z");
    const ongedaan = strFromU8(unzipSync(await opslaanAls(page))[file]);
    assert.match(ongedaan, /North example/);
    assert.match(ongedaan, /South example/);
    console.log("OK: actual Writer cut writes rich clipboard data, removes the selection and can be undone.");
  } finally {
    await context.close();
  }
}

async function plakExterneAfbeelding(browser) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 }, permissions: ["clipboard-read", "clipboard-write"],
  });
  try {
    for (const ext of ["docx", "xlsx", "pptx"]) {
      const page = await openBestand(context, ext);
      await page.bringToFront();
      const invoer = page.locator({
        docx: "[data-testid=yrs-input]:visible",
        xlsx: "[data-testid=xlsx-scroll]:visible",
        pptx: "[data-testid=pptx-slide-canvas]:visible",
      }[ext]).first();
      await invoer.waitFor();
      await page.waitForLoadState("networkidle");
      if (ext === "docx") {
        const canvas = page.locator(".canvas-page").first();
        const bounds = await canvas.boundingBox();
        await page.mouse.click(bounds.x + 120, bounds.y + 105);
        await invoer.focus();
      } else if (ext === "xlsx") {
        const name = page.locator(".rekenblad-naamvak:visible");
        await name.fill("B2");
        await name.press("Enter");
      } else {
        const bounds = await invoer.boundingBox();
        await page.mouse.click(bounds.x + bounds.width * .94, bounds.y + bounds.height * .92);
      }
      await page.evaluate(async () => {
        const c = document.createElement("canvas");
        c.width = 18;
        c.height = 12;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#9642ba";
        ctx.fillRect(0, 0, c.width, c.height);
        const png = await new Promise(resolve => c.toBlob(resolve, "image/png"));
        await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
      });
      await page.keyboard.press("Control+v");
      await page.locator(".office-tab.is-gewijzigd").waitFor();
      const file = await opslaanAls(page);
      const parts = unzipSync(file);
      const images = Object.entries(parts).filter(([name]) => /\/media\/[^/]+\.png$/i.test(name));
      let found = false;
      for (const [, bytes] of images) {
        const color = await page.evaluate(async data => {
          const image = await createImageBitmap(new Blob([Uint8Array.from(data)], { type: "image/png" }));
          const c = new OffscreenCanvas(image.width, image.height);
          const ctx = c.getContext("2d");
          ctx.drawImage(image, 0, 0);
          return [image.width, image.height, ...ctx.getImageData(4, 4, 1, 1).data];
        }, Array.from(bytes));
        if (color.join(",") === "18,12,150,66,186,255") found = true;
      }
      assert.ok(found, ext + " saved the copied pixels");
      await page.locator(".office > input[type=file]").setInputFiles({
        name: "Reopened." + ext, mimeType: "application/octet-stream", buffer: file,
      });
      await page.getByRole("tab", { name: new RegExp("Reopened[.]" + ext) }).waitFor();
      await invoer.waitFor();
      console.log("OK: external PNG clipboard pixels saved and reopened in " + ext);
      await page.close();
    }
  } finally { await context.close(); }
}

async function plakPlatteTekst(browser) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 }, permissions: ["clipboard-read", "clipboard-write"],
  });
  try {
    for (const ext of ["pptx", "xlsx", "docx"]) {
      const page = await openBestand(context, ext);
      await page.bringToFront();
      const invoer = page.locator({
        docx: "[data-testid=yrs-input]:visible",
        xlsx: "[data-testid=xlsx-scroll]:visible",
        pptx: "[data-testid=pptx-slide-canvas]:visible",
      }[ext]).first();
      await invoer.waitFor();
      await page.waitForLoadState("networkidle");
      await invoer.focus();
      const cellen = page.locator(".rekenblad-naamvak:visible");
      if (ext === "xlsx") { await cellen.fill("C3"); await cellen.press("Enter"); }
      if (ext === "pptx") {
        const bounds = await invoer.boundingBox();
        await page.mouse.click(bounds.x + bounds.width * .94, bounds.y + bounds.height * .92);
      }
      await page.evaluate(async () => {
        await navigator.clipboard.write([new ClipboardItem({
          "text/plain": new Blob(["Plain clipping"], { type: "text/plain" }),
          "text/html": new Blob(["<b>Formatted clipping</b>"], { type: "text/html" }),
        })]);
      });
      await page.keyboard.press("Control+Shift+v");
      await page.locator(".office-tab.is-gewijzigd").waitFor();
      const bytes = await opslaanAls(page);
      const parts = unzipSync(bytes);
      if (ext === "xlsx") {
        const { initWasm, openWorkbook } = await import("@betteroffice/xlsx");
        await initWasm(await readFile("vendor/rekenbladengine/xlsx_wasm_bg.wasm"));
        const boek = openWorkbook(bytes);
        try { assert.equal(boek.cell(0, 2, 2).input, "Plain clipping"); } finally { boek.dispose(); }
      } else {
        const xml = strFromU8(parts[ext === "docx" ? "word/document.xml" : "ppt/slides/slide1.xml"]);
        assert.ok(xml.includes("Plain clipping") && !xml.includes("Formatted clipping"), ext);
      }
      console.log("OK: keyboard Paste as Plain Text used only text/plain in " + ext);
      await page.close();
    }
  } finally { await context.close(); }
}

let browser;
try {
  browser = await chromium.launch();
  await plakWerkbladInEditors(browser);
  await plakDiaTekstInWerkblad(browser);
  await plakWriterTekstInEditors(browser);
  await plakExterneAfbeelding(browser);
  await plakPlatteTekst(browser);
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
        data.setData("text/html",'<table><tr><td style="background-color:#bada55"><b>North</b></td><td>East</td></tr><tr><td>South</td><td>West</td></tr><tr><td colspan="2">Footer</td></tr></table>');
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
          span: inner.getElementsByTagNameNS(ns,"gridSpan")[0]?.getAttributeNS(ns,"val"),
          fill: inner.getElementsByTagNameNS(ns,"shd")[0]?.getAttributeNS(ns,"fill"),
          outside: outer.getElementsByTagNameNS(ns,"tc")[outer.getElementsByTagNameNS(ns,"tc").length-1].textContent,
        };
      },content);
      assert.deepEqual(result?.text,["North","East","South","West","Footer"]);
      assert.equal(result.span, "2");
      assert.equal(result.fill?.toUpperCase(), "BADA55");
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
      assert.ok(runs.some(r => !r.includes("<w:b") && />\s*slab\s*</.test(r)), route);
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
        const vorig = await canvas.elementHandle();
        await plakBij(canvas, tabel);
        await vorig.waitForElementState("hidden");
        await canvas.waitFor();
        await canvas.focus();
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
