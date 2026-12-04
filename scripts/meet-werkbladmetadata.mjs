/** Measure the production metadata reader on the same XLSX as the kernel benchmark. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { appendFile, readFile, writeFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { join } from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { createServer } from "vite";

const map = process.env.OOS_PRESTATIE_UIT ?? ".local/prestatie/rekenbladen";
const manifest = JSON.parse(await readFile(join(map, "manifest.json"), "utf8"));
const bron = manifest.find(entry => entry.naam === "100k-rijen-30-kolommen");
assert.equal(bron.cellen, 3_000_000);
const bytes = await readFile(join(map, bron.bestand));
assert.equal(createHash("sha256").update(bytes).digest("hex"), bron.sha256);
const pad = "xl/worksheets/sheet1.xml";
const xml = strFromU8(unzipSync(bytes, { filter: part => part.name === pad })[pad]);
const server = await createServer({
  configFile: false, appType: "custom", server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
});
try {
  const { attr, kind, leesWerkbladXml } = await server.ssrLoadModule("/src/grafieken/xml.ts");
  const samples = [];
  for (let i = 0; i < 5; i++) {
    const start = performance.now();
    const root = leesWerkbladXml(xml);
    samples.push(Math.round(performance.now() - start));
    assert.equal(attr(kind(root, "dimension"), "ref"), "A1:AD100000");
    assert.equal(attr(kind(root, "autoFilter"), "ref"), "A1:AD100000");
    assert.equal(kind(root, "sheetData").kinderen.length, 0);
  }
  const medianMs = [...samples].sort((a, b) => a - b)[2];
  const result = { sha256: bron.sha256, xmlLength: xml.length, samples, medianMs, limitMs: 750 };
  await writeFile(join(map, "metadata-report.json"), JSON.stringify(result, null, 2) + "\n");
  console.log(result);
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY,
      `\nWorksheet metadata for 3,000,000 cells: median ${medianMs} ms (limit ${result.limitMs} ms).\n`);
  }
  assert.ok(medianMs <= result.limitMs, "Worksheet metadata exceeded the time limit");
} finally {
  await server.close();
}
