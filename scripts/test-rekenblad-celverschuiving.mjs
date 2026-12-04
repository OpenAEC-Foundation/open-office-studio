/** Ribbon and context-menu edits through the shipping editor, checked from its XLSX download. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { initWasm, openWorkbook } from "@betteroffice/xlsx";
import { preview } from "vite";
import { chromium } from "playwright";

await initWasm(await readFile("vendor/rekenbladengine/xlsx_wasm_bg.wasm"));
const seed = openWorkbook(await readFile("public/templates/nieuw.xlsx"));
seed.editCell(0, 0, 0, "7");
seed.editCell(0, 1, 0, "=A1*2");
const fixture = Buffer.from(seed.save());
seed.dispose();

const server = await preview({
  configFile: false, build: { outDir: process.env.OFFICE_TEST_DIST ?? "dist" },
  preview: { host: "127.0.0.1", port: 0 },
});
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(20000);
  await page.addInitScript(() => localStorage.setItem("openaec-office-instellingen", JSON.stringify({ taal: "en" })));
  await page.goto(server.resolvedUrls.local[0]);
  await page.locator(".office > input[type=file]").setInputFiles({
    name: "Structure.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: fixture,
  });
  const nameBox = page.locator(".rekenblad-naamvak:visible");
  async function selectA1() {
    await nameBox.fill("A1");
    await nameBox.press("Enter");
  }
  async function checkSave(shifted) {
    const download = page.waitForEvent("download");
    const dialog = page.getByRole("dialog", { name: "Save as", exact: true });
    const first = Promise.race([download.then(() => "download"), dialog.waitFor().then(() => "dialog")]);
    await page.keyboard.press("Control+s");
    if (await first === "dialog") await dialog.getByRole("button", { name: "Save", exact: true }).click();
    const book = openWorkbook(await readFile(await (await download).path()));
    try {
      assert.equal(book.cell(0, 0, shifted ? 1 : 0).input, "7");
      assert.equal(book.cell(0, 1, 0).input, shifted ? "=B1*2" : "=A1*2");
      const values = book.readCells({ ranges: [{sheetId: book.sheetInfo().sheetIds[0], range: {kind: "a1", a1: "A2"}}] });
      assert.deepEqual(values.ranges[0].cells[0][0].value, {kind: "number", value: 14});
    } finally { book.dispose(); }
  }
  await selectA1();
  await page.getByRole("tab", { name: "Insert", exact: true }).click();
  await page.getByRole("button", { name: "Insert Cells: Shift Right", exact: true }).click();
  await page.locator(".office-tab.is-gewijzigd").waitFor();
  await checkSave(true);
  await selectA1();
  const grid = page.locator('[data-testid="xlsx-scroll"]:visible');
  await grid.click({ button: "right", position: { x: 8, y: 8 } });
  await page.getByText("Delete cells…", {exact: true}).click();
  const pane = page.getByRole("dialog", { name: "Delete cells" });
  await pane.getByLabel("Shift cells left").check();
  await pane.getByRole("button", { name: "Delete", exact: true }).click();
  await pane.waitFor({state: "hidden"});
  await checkSave(false);
  console.log("OK: ribbon insertion and context-menu deletion update persisted references and values.");
} finally {
  await browser?.close();
  await new Promise(done => server.httpServer.close(done));
}
