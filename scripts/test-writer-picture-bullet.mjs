import { createServer } from "vite";
import { chromium } from "playwright";
import { mkdir, readFile, writeFile, realpath } from "node:fs/promises";
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const vite = await createServer({
  server: {
    host: "127.0.0.1",
    port: 14581,
    strictPort: false,
    fs: { allow: [process.cwd(), await realpath("node_modules")] },
  },
  logLevel: "error",
});
let browser;
try {
  await vite.listen();
  const url = vite.resolvedUrls.local[0];
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PAD,
    headless: true,
  });
  const page = await browser.newPage({
    viewport: { width: 1360, height: 960 },
  });
  page.on("pageerror", (err) => console.error("Page error", err.message));
  await page.addInitScript(() => {
    localStorage.setItem("open-tekst-pakketroute-bevestigd", "1");
    localStorage.setItem(
      "openaec-office-instellingen",
      JSON.stringify({ taal: "en", spelling: { controleren: false } }),
    );
  });
  await page.goto(url);
  const png = Buffer.from(
    await page.evaluate(() => {
      let c = document.createElement("canvas");
      c.width = 12;
      c.height = 12;
      let cx = c.getContext("2d");
      cx.fillStyle = "#ff00eb";
      cx.fillRect(0, 0, 12, 12);
      return c.toDataURL("image/png").split(",")[1];
    }),
    "base64",
  );
  const { sjabloon, pasNummeringToe } = await vite.ssrLoadModule(
    "/src/tekst/lijst/nummering.ts",
  );
  const delen = unzipSync(await readFile("public/templates/nieuw.docx"));
  delen["word/document.xml"] = strToU8(
    strFromU8(delen["word/document.xml"]).replace(
      /<w:body>[\s\S]*?<\/w:body>/,
      '<w:body><w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="77"/></w:numPr></w:pPr><w:r><w:t>Picture bullet</w:t></w:r></w:p></w:body>',
    ),
  );
  const doc = pasNummeringToe(zipSync(delen), {
    soort: "sjabloon",
    sjabloon: sjabloon("teken:•"),
    numId: 77,
    abstractNumId: 77,
    plaatje: png,
  });
  await page
    .locator(".office input[type=file]")
    .first()
    .setInputFiles({
      name: "Bullet.docx",
      mimeType: "application/octet-stream",
      buffer: Buffer.from(doc),
    });
  await page.waitForFunction(() => {
    const el = document.querySelector(
      ".office-tabpaneel:not([hidden]) .office-tekst",
    );
    for (
      let f = el?.[Object.keys(el).find((k) => k.startsWith("__reactFiber$"))];
      f;
      f = f.return
    )
      for (let s = f.memoizedState, i = 0; s && i < 200; i++, s = s.next) {
        const v = s.memoizedState?.current;
        if (v?.getEditorRef?.()?.getYrsSession() && v.commands) {
          window.editor = v;
          return true;
        }
      }
  });
  const resultaat = await page.evaluate(async () => {
    const { tekstPaginas } = await import("/src/afdrukken/bronTekst.ts");
    const afdruk = await tekstPaginas(window.editor, "Bullet");
    const { canvas } = await afdruk.paginas[0].teken(1);
    const pixels = canvas
      .getContext("2d")
      .getImageData(0, 0, canvas.width, canvas.height).data;
    let n = 0;
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i] > 240 && pixels[i + 1] < 10 && pixels[i + 2] > 220) n++;
    const { maakPdf } = await import("/src/export/pdf/index.ts");
    return { pixels: n, pdf: Array.from(await maakPdf(afdruk)) };
  });
  console.log("Picture bullet pixels in printed page:", resultaat.pixels);
  assert(resultaat.pixels > 30);
  await mkdir(".local/writer-picture-bullet", { recursive: true });
  await writeFile(
    ".local/writer-picture-bullet/bullet.pdf",
    Uint8Array.from(resultaat.pdf),
  );
  // Vergelijk ook de werkelijk gerenderde eerste PDF-pagina met de markeerkleur.
  const ppm = execFileSync(
    "pdftoppm",
    [
      "-f",
      "1",
      "-l",
      "1",
      "-r",
      "96",
      "-singlefile",
      ".local/writer-picture-bullet/bullet.pdf",
    ],
    { maxBuffer: 8 * 1024 * 1024 },
  );
  const kop = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(
    ppm.subarray(0, 100).toString("ascii"),
  );
  assert(kop, "Expected an RGB raster from Poppler");
  const rgb = ppm.subarray(kop[0].length);
  assert.equal(rgb.length, Number(kop[1]) * Number(kop[2]) * 3);
  let magenta = 0;
  for (let i = 0; i < rgb.length; i += 3)
    if (rgb[i] > 240 && rgb[i + 1] < 10 && rgb[i + 2] > 220) magenta++;
  assert(magenta > 20, "Picture bullet missing from exported PDF");
  console.log("Picture bullet pixels in rendered PDF:", magenta);
} finally {
  await browser?.close();
  await vite.close();
}
