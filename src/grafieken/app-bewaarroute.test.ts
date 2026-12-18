import "../rekenblad/kern-testopzet";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { openWorkbook, type WorkbookHandle } from "@betteroffice/xlsx";
import {
  DOMParser,
  type Document,
  type Element,
  type Node,
} from "@xmldom/xmldom";
import { strFromU8, unzipSync } from "fflate";
import { bereidOpenen } from "../import/openen";
import {
  laadFilters,
  leesAutoFilters,
  werkboekBytes,
} from "../lint/rekenblad-filter";
import { metBeginregio } from "../rekenblad/werkmapregio";
import { metValidatieAnkers } from "../rekenblad/validatieAnkers";
import {
  laadCelnotities,
  metCelnotitieAnkers,
} from "../rekenblad/celnotitieAnkers";
import {
  laadTekenobjecten,
  metTekenAnkers,
  tekenobjecten,
} from "../rekenblad/tekenAnkers";
import { laadSplitsing } from "../rekenblad/splitsingBestand";
import { vergeetSplitsing } from "../rekenblad/splitsing";
import { voegGrafiekToeXlsx } from "./documenten";
import { gegevensUitRaster, herkenKoppen, standaardModel } from "./model";
import { Pakket } from "./pakket";

const C = "http://schemas.openxmlformats.org/drawingml/2006/chart";
const S = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const KEEP = "urn:chart66:app-save:unknown";
if (process.env.OOS_REKENBLAD_WASM)
  throw new Error(
    "This app-route regression requires the app's default vendored engine",
  );
const sha = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");
const xml = (bytes: Uint8Array, part: string) =>
  new DOMParser().parseFromString(
    strFromU8(unzipSync(bytes)[part]),
    "application/xml",
  );
const all = (node: Document | Element, ns: string, local: string) =>
  Array.from(node.getElementsByTagNameNS(ns, local));
const text = (node: Element, ns: string, local: string) =>
  all(node, ns, local).map((e) => e.textContent);
// Independent DOM comparison, rather than the app's chart reader/serializer.
// Namespace prefix spelling and attribute order have no XML meaning; all
// expanded names, other attributes, text, comments and child order remain strict.
function structure(node: Node): unknown {
  if (node.nodeType !== 1) return [node.nodeType, node.nodeValue];
  const e = node as Element;
  return [
    e.namespaceURI,
    e.localName,
    Array.from(e.attributes)
      .filter((a) => a.namespaceURI !== "http://www.w3.org/2000/xmlns/")
      .map((a) => [a.namespaceURI, a.localName, a.value])
      .sort(),
    Array.from(e.childNodes).map(structure),
  ];
}

function onlyDeclaredXmlChanges(
  source: Uint8Array,
  output: Uint8Array,
  chart: string,
) {
  const before = unzipSync(source),
    after = unzipSync(output);
  expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());
  for (const name of Object.keys(before)) {
    if (
      ![chart, "xl/workbook.xml", "xl/worksheets/sheet1.xml"].includes(name)
    ) {
      expect(after[name], name).toEqual(before[name]);
      continue;
    }
    const a = xml(source, name),
      b = xml(output, name);
    if (name === chart) {
      // Cache contents were separately asserted against literal source-cell
      // expectations. Only those scalar v texts may differ anywhere in chart XML.
      const old = all(a, C, "v"),
        next = all(b, C, "v");
      expect(next).toHaveLength(old.length);
      next.forEach((v, i) => {
        v.textContent = old[i].textContent;
      });
    } else if (name === "xl/workbook.xml") {
      const names = all(b, S, "definedName");
      expect(names).toHaveLength(1);
      expect(names[0].getAttribute("name")).toBe("_OpenAEC_NumberLocale");
      expect(names[0].getAttribute("hidden")).toBe("1");
      expect(names[0].textContent).toBe('"en-US"');
      names[0].parentNode!.removeChild(names[0]);
    } else {
      const expected = new Map([
        [
          "B1",
          `<c xmlns="${S}" r="B1" t="inlineStr"><is><t xml:space="preserve">Hout</t></is></c>`,
        ],
        ["B2", `<c xmlns="${S}" r="B2"><v>77</v></c>`],
        ["A3", `<c xmlns="${S}" r="A3"><v>2030</v></c>`],
        ["C3", `<c xmlns="${S}" r="C3"><f>B3*2</f><v>28</v></c>`],
      ]);
      for (const c of all(b, S, "c")) {
        const address = c.getAttribute("r")!;
        if (!expected.has(address)) continue;
        expect(structure(c), address).toEqual(
          structure(
            new DOMParser().parseFromString(
              expected.get(address)!,
              "application/xml",
            ).documentElement!,
          ),
        );
        const old = all(a, S, "c").find(
          (c) => c.getAttribute("r") === address,
        )!;
        c.parentNode!.replaceChild(old.cloneNode(true), c);
      }
    }
    expect(structure(b.documentElement!), name).toEqual(
      structure(a.documentElement!),
    );
  }
}

function fixture() {
  const h = openWorkbook(readFileSync("public/templates/nieuw.xlsx"));
  try {
    const sheet = h.sheetInfo().sheetNames[0];
    const rows = [
      ["", "Aantal", "Prijs"],
      ["Jan", "12", "1200"],
      ["Feb", "14", "1400"],
      ["Mar", "16", "1600"],
    ];
    h.editCells(
      0,
      rows.flatMap((r, row) => r.map((input, col) => ({ row, col, input }))),
    );
    const model = standaardModel({
      soort: "lijn",
      titel: "Aantal en prijs",
      asTitelY: "Aantal",
      asTitelY2: "Euro",
      asY: { min: 0, max: 100, stap: 10 },
      asY2: { min: 0, max: 2000, stap: 500 },
      ...gegevensUitRaster(rows, herkenKoppen(rows), {
        blad: sheet,
        top: 0,
        left: 0,
      }),
    });
    model.reeksen[0].trendlijnen = [
      {
        soort: "linear",
        naam: "Aantal trend",
        toonVergelijking: true,
        toonR2: true,
      },
    ];
    model.reeksen[1].tweedeAs = true;
    const result = voegGrafiekToeXlsx(h.save(), model, {
      blad: 0,
      col: 5,
      row: 1,
    });
    const p = new Pakket(result.bytes);
    p.schrijf(
      result.chartPad,
      p
        .lees(result.chartPad)
        .replace(
          "</c:chartSpace>",
          `<c:extLst><c:ext uri="chart66-app-save"><keep xmlns="${KEEP}" token="do-not-drop"/></c:ext></c:extLst></c:chartSpace>`,
        ),
    );
    return { bytes: p.inpakken(), chart: result.chartPad, sheet };
  } finally {
    h.dispose();
  }
}

/** The actual public open decision and editor byte preprocessors; no mocked loader or private state injection. */
async function openViaApp(bytes: Uint8Array, key: string) {
  const opened = await bereidOpenen("Chart66.xlsx", bytes, {
    converteer: async () => {
      throw new Error("Ordinary XLSX must not use a converter");
    },
  });
  if (!opened || opened.soort !== "xlsx" || opened.bytes !== bytes)
    throw new Error("Expected the ordinary unchanged XLSX engine-open route");
  const prepared = metTekenAnkers(
    metCelnotitieAnkers(
      metValidatieAnkers(metBeginregio(opened.bytes, "en-US")),
    ),
  );
  const h = openWorkbook(prepared);
  // Same public source loaders as gereedXlsx. Filters are loaded synchronously
  // here rather than waiting for its UI setTimeout; the parsed source is real.
  laadFilters(h, leesAutoFilters(opened.bytes));
  laadCelnotities(h, prepared);
  laadTekenobjecten(h, opened.bytes);
  laadSplitsing(h, key, opened.bytes);
  return h;
}

/** This is the real app wrapper, with save bound to the real public handle.
 * It does not mount React or claim pending keyboard-input/version-barrier coverage.
 */
const saveViaApp = (h: WorkbookHandle) =>
  werkboekBytes({ handle: h, save: h.save.bind(h) });

function chartState(bytes: Uint8Array, part: string) {
  const root = xml(bytes, part);
  return {
    series: all(root, C, "ser").map((s) => ({
      refs: text(s, C, "f"),
      names: all(s, C, "tx").flatMap((tx) => text(tx, C, "v")),
      categories: all(s, C, "cat").flatMap((cat) => text(cat, C, "v")),
      values: all(s, C, "val")
        .flatMap((v) => text(v, C, "v"))
        .map(Number),
    })),
    axes: all(root, C, "valAx").map((axis) => axis.toString()),
    chartAxes: all(root, C, "lineChart").map((chart) =>
      all(chart, C, "axId").map((e) => e.getAttribute("val")),
    ),
    trends: all(root, C, "trendline").map((t) => t.toString()),
    unknown: all(root, KEEP, "keep").map((e) => e.toString()),
  };
}

function actualCells(bytes: Uint8Array) {
  const z = unzipSync(bytes);
  const strings = z["xl/sharedStrings.xml"]
    ? all(xml(bytes, "xl/sharedStrings.xml"), S, "si").map((si) =>
        text(si, S, "t").join(""),
      )
    : [];
  return Object.fromEntries(
    all(xml(bytes, "xl/worksheets/sheet1.xml"), S, "c").map((c) => {
      const v = text(c, S, "v")[0] ?? text(c, S, "t").join("");
      return [
        c.getAttribute("r"),
        {
          value: c.getAttribute("t") === "s" ? strings[Number(v)] : v,
          formula: text(c, S, "f")[0],
        },
      ];
    }),
  );
}

describe("grafiekbrondata via de echte app-open- en bewaarroutes (#66)", () => {
  it("ververst broncellen/formule en grafiekcaches en behoudt referenties, tweede as, trendlijn en onbekende XML na heropenen", async () => {
    const original = fixture();
    mkdirSync(resolve(".local"), { recursive: true });
    const dir = process.env.OOS_CHART66_PROOF
      ? resolve(process.env.OOS_CHART66_PROOF)
      : mkdtempSync(resolve(".local/chart66-app-save-"));
    if (process.env.OOS_CHART66_PROOF) mkdirSync(dir); // never overwrite earlier proof
    writeFileSync(resolve(dir, "source.xlsx"), original.bytes);
    const originalHash = sha(original.bytes);
    let h: WorkbookHandle | undefined;
    const keys = ["chart66-app-first", "chart66-app-fresh"];
    let saved!: Uint8Array, resaved!: Uint8Array;
    try {
      h = await openViaApp(original.bytes, keys[0]);
      const loadedObjects = tekenobjecten(h, 0).length;
      h.editCell(0, 1, 1, "77");
      h.editCell(0, 2, 2, "=B3*2");
      h.editCell(0, 0, 1, "Hout");
      h.editCell(0, 2, 0, "2030");
      saved = saveViaApp(h);
      // Preserve actual output before any oracle assertion, including on RED.
      writeFileSync(resolve(dir, "saved.xlsx"), saved);
      h.dispose();
      h = undefined;
      h = await openViaApp(saved, keys[1]);
      resaved = saveViaApp(h);
      writeFileSync(resolve(dir, "fresh-resaved.xlsx"), resaved);
      writeFileSync(
        resolve(dir, "run.json"),
        JSON.stringify(
          {
            route:
              "bereidOpenen / editor byte preprocessing / public source loaders / werkboekBytes / fresh open / werkboekBytes",
            sourceSha256: originalHash,
            savedSha256: sha(saved),
            resavedSha256: sha(resaved),
            chart: original.chart,
            sheet: original.sheet,
            loadedObjects,
            wasmSha256: sha(
              readFileSync("vendor/rekenbladengine/xlsx_wasm_bg.wasm"),
            ),
            limitation:
              "Node/WASM app functions; no React pending-input flush, browser or native UI",
          },
          null,
          2,
        ) + "\n",
      );
      expect(process.env.OOS_REKENBLAD_WASM).toBeUndefined();
      // This chart fixture produces no objects in the real drawing loader;
      // no fabricated private state is added to alter wrapper behaviour.
      expect(loadedObjects).toBe(0);
      const before = chartState(original.bytes, original.chart);
      for (const bytes of [saved, resaved]) {
        const after = chartState(bytes, original.chart);
        expect(actualCells(bytes)).toMatchObject({
          B1: { value: "Hout" },
          B2: { value: "77" },
          A3: { value: "2030" },
          C3: { formula: "B3*2", value: "28" },
        });
        expect(after.series.map((s) => s.values)).toEqual([
          [77, 14, 16],
          [1200, 28, 1600],
        ]);
        expect(after.series.map((s) => s.names)).toEqual([["Hout"], ["Prijs"]]);
        expect(after.series.map((s) => s.categories)).toEqual([
          ["Jan", "2030", "Mar"],
          ["Jan", "2030", "Mar"],
        ]);
        expect(after.series.map((s) => s.refs)).toEqual(
          before.series.map((s) => s.refs),
        );
        expect(after.axes).toEqual(before.axes);
        expect(after.chartAxes).toEqual(before.chartAxes);
        expect(after.chartAxes[0]).not.toEqual(after.chartAxes[1]);
        expect(after.trends).toEqual(before.trends);
        expect(after.trends).toHaveLength(1);
        expect(after.unknown).toEqual(before.unknown);
        expect(after.unknown).toHaveLength(1);
        onlyDeclaredXmlChanges(original.bytes, bytes, original.chart);
        const parts = unzipSync(bytes),
          source = unzipSync(original.bytes);
        for (const name of Object.keys(source).filter((n) =>
          /(?:\.rels$|^xl\/drawings\/)/.test(n),
        ))
          expect(parts[name], name).toEqual(source[name]);
      }
      expect(sha(original.bytes)).toBe(originalHash);
      expect(sha(readFileSync(resolve(dir, "source.xlsx")))).toBe(originalHash);
    } finally {
      h?.dispose();
      keys.forEach(vergeetSplitsing);
    }
  });
});
