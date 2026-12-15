import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { openWorkbook, type WorkbookHandle } from "@betteroffice/xlsx";
import type { XlsxEditorApi } from "@betteroffice/xlsx-react";
import { DOMParser } from "@xmldom/xmldom";
import { strFromU8, unzipSync } from "fflate";
import { vulSelectie } from "../lint/rekenblad-toetsen";
import { bewaarWerkmapregio, leesWerkmapregio, metBeginregio } from "./werkmapregio";

// Only UI notifications are stubbed. All edits, parsing, history and saving use the real core.
vi.mock("../lint/editorApi", () => ({ zichtbaarElement: () => null, meldWijziging: vi.fn() }));
const bereik = { top: 0, left: 0, bottom: 1, right: 0 };
const actief = { row: 0, col: 0 };
function api(handle: WorkbookHandle) {
  return {
    handle, version: async () => handle.version(),
    commands: { getState: () => ({ enabled: true }) },
    applyEdits: async (r: Parameters<WorkbookHandle["applyEdits"]>[0]) => handle.applyEdits(r),
  } as unknown as XlsxEditorApi;
}
function save(h: WorkbookHandle, name: string, stage: string, region: string, value: number, sum: number) {
  // Persist before reading results/reopening; an independent oracle checks these exact bytes.
  const bytes = h.save();
  if (process.env.OOS448_SAVE_PROOF) {
    mkdirSync(process.env.OOS448_SAVE_PROOF, { recursive: true });
    writeFileSync(join(process.env.OOS448_SAVE_PROOF, `${name}__${stage}.xlsx`), bytes, { flag: "wx" });
  }
  const parts = unzipSync(bytes), parser = new DOMParser();
  const xml = parser.parseFromString(strFromU8(parts["xl/worksheets/sheet1.xml"]), "application/xml");
  const cells = new Map(Array.from(xml.getElementsByTagNameNS("*", "c")).map(c => [c.getAttribute("r"), c]));
  for (const [address, number] of [["A1", value], ["A2", value], ["B1", sum], ["B2", 0]] as const) {
    const c = cells.get(address)!;
    expect(c.getAttribute("t") || "n").toBe("n");
    const raw = c.getElementsByTagNameNS("*", "v")[0]?.textContent;
    expect(raw).not.toBeNull();
    expect(raw).not.toBeUndefined();
    expect(raw?.trim()).not.toBe("");
    expect(Number(raw)).toBe(number);
  }
  expect(cells.get("B1")!.getElementsByTagNameNS("*", "f")[0]?.textContent).toBe("SUM(A1:A2,0.5)");
  expect(cells.get("B2")!.getElementsByTagNameNS("*", "f")[0]?.textContent).toBe("A1-A2");
  const workbook = parser.parseFromString(strFromU8(parts["xl/workbook.xml"]), "application/xml");
  const names = Array.from(workbook.getElementsByTagNameNS("*", "definedName"))
    .filter(n => n.getAttribute("name") === "_OpenAEC_NumberLocale");
  expect(names).toHaveLength(1);
  expect(names[0].getAttribute("hidden")).toBe("1");
  expect(names[0].textContent).toBe(JSON.stringify(region));
  return bytes;
}
function check(h: WorkbookHandle, region: string, value: number, sum: number) {
  expect(leesWerkmapregio(api(h))).toBe(region);
  const result = h.readCells({ ranges: [{ sheetId: h.sheetInfo().sheetIds[0], range: { kind: "a1", a1: "A1:B2" } }] });
  if (!result.ok) throw new Error(result.failure.message);
  expect(result.ranges[0].cells.map(row => row.map(c => c.value))).toEqual([
    [{ kind: "number", value }, { kind: "number", value: sum }],
    [{ kind: "number", value }, { kind: "number", value: 0 }],
  ]);
  expect(h.cell(0, 0, 1).input).toBe("=SUM(A1:A2,0.5)");
  expect(h.cell(0, 1, 1).input).toBe("=A1-A2");
  expect(h.cell(0, 0, 2).input).toBe("QA448_UNTOUCHED");
}

describe("Ctrl+Enter: regionale vervolginvoer na opgeslagen regiowissel (#448)", () => {
  it.each([
    ["en-US", "nl-NL", 1.234, 2.968, 1234, 2468.5],
    ["nl-NL", "en-US", 1234, 2468.5, 1.234, 2.968],
  ] as const)("bewaart %s → %s zonder oude numerieke waarden te herinterpreteren", async (from, to, oldValue, oldSum, newValue, newSum) => {
    const name = `${from}--${to}`, handles: WorkbookHandle[] = [];
    const open = (bytes: Uint8Array) => { const h = openWorkbook(bytes); handles.push(h); return h; };
    try {
      const first = open(metBeginregio(readFileSync("public/templates/nieuw.xlsx"), from));
      first.editCell(0, 0, 0, "2"); first.editCell(0, 1, 0, "7");
      first.editCell(0, 0, 1, "=SUM(A1:A2,0.5)"); first.editCell(0, 1, 1, "=A1-A2");
      first.editCell(0, 0, 2, "QA448_UNTOUCHED");
      await vulSelectie(api(first), first.sheetInfo().sheetIds[0], bereik, actief, "1.234");
      const initial = save(first, name, "initial", from, oldValue, oldSum); check(first, from, oldValue, oldSum);

      const h = open(initial);
      await bewaarWerkmapregio(api(h), to);
      save(h, name, "locale-only", to, oldValue, oldSum); check(h, to, oldValue, oldSum);
      const before = h.historyState().undoDepth;
      await vulSelectie(api(h), h.sheetInfo().sheetIds[0], bereik, actief, "1.234");
      save(h, name, "changed", to, newValue, newSum); check(h, to, newValue, newSum);
      expect(h.historyState().undoDepth).toBe(before + 1);
      h.undo(); save(h, name, "undo", to, oldValue, oldSum); check(h, to, oldValue, oldSum);
      h.redo(); const redo = save(h, name, "redo", to, newValue, newSum); check(h, to, newValue, newSum);
      const fresh = open(redo);
      save(fresh, name, "reopened", to, newValue, newSum); check(fresh, to, newValue, newSum);
    } finally {
      handles.forEach(h => h.dispose());
    }
  });
});
