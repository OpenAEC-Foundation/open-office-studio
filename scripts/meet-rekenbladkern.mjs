/** Meet de echte productie-WASM geïsoleerd; dit is geen bewijs voor de GUI-workerroute. */
import assert from "node:assert/strict";
import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from "node:worker_threads";
import { appendFile, readFile, writeFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { createHash } from "node:crypto";
import {
  DREMPELS,
  maakSamenvatting,
  toetsDrempels,
} from "./rekenblad-drempels.mjs";
const map = process.env.OOS_PRESTATIE_UIT ?? ".local/prestatie/rekenbladen";
const wasmPad =
  process.env.OOS_PRESTATIE_WASM ?? "vendor/rekenbladengine/xlsx_wasm_bg.wasm";
if (!isMainThread) {
  const { initWasm, openWorkbook } = await import("@betteroffice/xlsx");
  await initWasm(await readFile(wasmPad));
  const bytes = new Uint8Array(await readFile(`${map}/${workerData.bestand}`));
  const start = performance.now();
  parentPort.postMessage({ stap: "open" });
  let h = openWorkbook(bytes);
  const openMs = performance.now() - start;
  try {
    const begin = performance.now();
    h.displayList({ x: 0, y: 0, width: 1200, height: 800 });
    const tekenMs = performance.now() - begin;
    assert.equal(h.cell(0, 0, 0).input, "1");
    if (!workerData.formules) {
      assert.equal(
        h.cell(0, workerData.rijen - 1, workerData.kolommen - 1).input,
        String((workerData.rijen + workerData.kolommen - 1) % 1000),
      );
    }
    let editMs = null;
    if (workerData.formules) {
      parentPort.postMessage({ stap: "recalculate" });
      const edit = performance.now();
      h.editCell(0, 0, 0, "2");
      editMs = performance.now() - edit;
      const r = h.readCells({
        ranges: [
          {
            sheetId: h.sheetInfo().sheetIds[0],
            range: { kind: "a1", a1: "B50000" },
          },
        ],
      });
      assert.equal(r.ok, true);
      assert.deepEqual(r.ranges[0].cells[0][0].value, {
        kind: "number",
        value: 50004,
      });
    }
    const viewportMs = [];
    if (!workerData.formules) {
      parentPort.postMessage({ stap: "scroll" });
      const col = workerData.kolommen - 1;
      for (let index = 0; index <= 10; index++) {
        const row = Math.floor(((workerData.rijen - 1) * index) / 10);
        const rect = h.cellRect(0, row, col);
        const startFrame = performance.now();
        const frame = h.displayList({
          x: Math.max(0, rect.x - 800), y: Math.max(0, rect.y - 400),
          width: 1200, height: 800,
        });
        viewportMs.push(Math.round(performance.now() - startFrame));
        const grid = frame.grid;
        assert.ok(grid && !frame.truncated, "Missing or incomplete viewport");
        const visible = (target, indices, first, offsets) =>
          indices ? indices.includes(target) : target >= first && target < first + offsets.length - 1;
        assert.ok(visible(row, grid.rowIndices, grid.startRow, grid.rowOffsets), `Missing row ${row + 1}`);
        assert.ok(visible(col, grid.colIndices, grid.startCol, grid.colOffsets), `Missing column ${col + 1}`);
        const expected = h.cell(0, row, col).input;
        assert.ok(frame.commands.some(c => c.op === "text" && c.text === expected), `Missing cell text ${expected}`);
      }
    }
    let bewerken = null;
    if (!workerData.formules && process.env.OOS_PRESTATIE_BEWERKEN === "1") {
      parentPort.postMessage({ stap: "edit-save-reopen" });
      const row = workerData.rijen - 1,
        col = workerData.kolommen - 1;
      const original = h.cell(0, row, col).input;
      const began = performance.now();
      h.editCell(0, row, col, "314159");
      assert.equal(h.cell(0, row, col).input, "314159");
      h.undo();
      assert.equal(h.cell(0, row, col).input, original);
      h.redo();
      assert.equal(h.cell(0, row, col).input, "314159");
      const editHistoryMs = Math.round(performance.now() - began);
      const saving = performance.now(),
        saved = h.save();
      const saveMs = Math.round(performance.now() - saving);
      h.dispose();
      h = null;
      const reopening = performance.now();
      h = openWorkbook(saved);
      const reopenMs = Math.round(performance.now() - reopening);
      assert.equal(h.cell(0, row, col).input, "314159");
      assert.equal(h.cell(0, 0, 0).input, "1");
      bewerken = { editHistoryMs, saveMs, reopenMs, viewportMs };
    }
    parentPort.postMessage({
      resultaat: {
        naam: workerData.naam,
        openMs: Math.round(openMs),
        tekenMs: Math.round(tekenMs),
        viewportMs,
        herberekenMs: editMs === null ? null : Math.round(editMs),
        bewerken,
        rssBytes: process.memoryUsage().rss,
      },
    });
  } finally {
    h?.dispose();
  }
} else {
  const rapport = [];
  const wasmSha256 = createHash("sha256")
    .update(await readFile(wasmPad))
    .digest("hex");
  const fixtures = JSON.parse(await readFile(`${map}/manifest.json`, "utf8"));
  const vereist = process.env.OOS_PRESTATIE_GEVAL ? [process.env.OOS_PRESTATIE_GEVAL] : Object.keys(DREMPELS);
  for (const naam of vereist)
    assert.equal(fixtures.filter(f => f.naam === naam).length, 1, "Missing or duplicate benchmark reference: " + naam);
  for (const fixture of fixtures) {
    if (
      process.env.OOS_PRESTATIE_GEVAL &&
      fixture.naam !== process.env.OOS_PRESTATIE_GEVAL
    )
      continue;
    const invoerSha256 = createHash("sha256")
      .update(await readFile(`${map}/${fixture.bestand}`))
      .digest("hex");
    if (fixture.sha256)
      assert.equal(
        invoerSha256,
        fixture.sha256,
        "Reference input checksum differs",
      );
    const omgeving = {
      wasmSha256,
      invoerSha256,
      platform: process.platform,
      architectuur: process.arch,
      node: process.version,
    };
    let timer, limiet, worker;
    const gestart = performance.now();
    let fase = "initialisatie",
      piekRssMiB = process.memoryUsage().rss / 1048576;
    try {
      const resultaat = await new Promise((resolve, reject) => {
        worker = new Worker(new URL(import.meta.url), {
          workerData: fixture,
          resourceLimits: { maxOldGenerationSizeMb: 1024 },
        });
        // De afbreekgrenzen volgen de bewaakwaarden, zodat het proces niet eerder stopt dan de grens.
        const drempel = DREMPELS[fixture.naam] ?? {};
        const maxMs = Number(
            process.env.OOS_OPEN_MAX_MS ??
              Math.max(60000, (drempel.openMs ?? 0) + 30000),
          ),
          maxMiB = Number(
            process.env.OOS_OPEN_MAX_MIB ?? drempel.piekRssMiB ?? 1800,
          );
        timer = setTimeout(() => {
          void worker.terminate();
          reject(new Error(`${maxMs}-ms benchmark limit`));
        }, maxMs);
        limiet = setInterval(() => {
          const rss = process.memoryUsage().rss;
          piekRssMiB = Math.max(piekRssMiB, rss / 1048576);
          if (rss > maxMiB * 1048576) {
            void worker.terminate();
            reject(new Error(`${maxMiB}-MiB benchmark process limit`));
          }
        }, 100);
        worker.on("message", (m) => {
          if (m.resultaat) {
            piekRssMiB = Math.max(piekRssMiB, m.resultaat.rssBytes / 1048576);
            if (piekRssMiB > maxMiB) {
              void worker.terminate();
              reject(new Error(`${maxMiB}-MiB benchmark process limit`));
            } else resolve(m.resultaat);
          } else {
            fase = m.stap;
            console.log(`${fixture.naam}: ${m.stap}`);
          }
        });
        worker.on("error", reject);
        worker.on("exit", (code) => {
          if (code) reject(new Error(`worker exit ${code}`));
        });
      });
      const { rssBytes, ...tijden } = resultaat;
      const gemeten = {
        ...tijden,
        rssMiB: Math.round(rssBytes / 1048576),
        piekRssMiB: Math.round(piekRssMiB),
        ...omgeving,
      };
      const overschreden = toetsDrempels(gemeten);
      if (overschreden.length) {
        gemeten.fout = `Guard value exceeded: ${overschreden.join("; ")}`;
        console.error(gemeten.fout);
      }
      rapport.push(gemeten);
      console.log(JSON.stringify(gemeten));
    } catch (e) {
      const gemeten = {
        naam: fixture.naam,
        fout: String(e),
        fase,
        verstrekenMs: Math.round(performance.now() - gestart),
        piekRssMiB: Math.round(piekRssMiB),
        ...omgeving,
      };
      rapport.push(gemeten);
      console.log(JSON.stringify(gemeten));
    } finally {
      clearTimeout(timer);
      clearInterval(limiet);
      // Wacht tot de worker weg is, zodat zijn geheugen niet bij de volgende referentie telt.
      await worker?.terminate();
      await writeFile(
        `${map}/kern-rapport.json`,
        JSON.stringify(rapport, null, 2),
      );
    }
  }
  if (process.env.GITHUB_STEP_SUMMARY)
    await appendFile(
      process.env.GITHUB_STEP_SUMMARY,
      maakSamenvatting(rapport),
    );
  if (rapport.some((r) => r.fout)) process.exitCode = 1;
}
