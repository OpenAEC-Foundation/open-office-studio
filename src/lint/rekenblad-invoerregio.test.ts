import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { openWorkbook, type WorkbookHandle } from "@betteroffice/xlsx";
import type { XlsxEditorApi } from "@betteroffice/xlsx-react";
import { strFromU8, unzipSync } from "fflate";
import { vulSelectie } from "./rekenblad-toetsen";
import { metBeginregio } from "../rekenblad/werkmapregio";
import { regionaleInvoer } from "../rekenblad/regionaleInvoer";

const bereik = { top: 0, left: 0, bottom: 1, right: 0 };
const actief = { row: 0, col: 0 };
function api(handle: WorkbookHandle) {
  return {
    handle,
    commands: { getState: () => ({ enabled: true }) },
    version: async () => handle.version(),
    applyEdits: async (r: Parameters<WorkbookHandle["applyEdits"]>[0]) => handle.applyEdits(r),
  } as unknown as XlsxEditorApi;
}
function waarden(h: WorkbookHandle) {
  const result = h.readCells({ ranges: [{ sheetId: h.sheetInfo().sheetIds[0], range: { kind: "a1", a1: "A1:A2" } }] });
  if (!result.ok) throw new Error(result.failure.message);
  return result.ranges[0].cells.map((row) => row[0].value);
}

describe("Ctrl+Enter volgt dezelfde bestandsregio als gewone invoer (#59)", () => {
  it.each([
    ["en-US", "1.234", 1.234],
    ["nl-NL", "1.234", 1234],
    ["nl-NL", "12,5", 12.5],
  ] as const)("vult %s %s zonder een andere getalwaarde op te slaan", async (regio, invoer, verwacht) => {
    const bytes = metBeginregio(readFileSync("public/templates/nieuw.xlsx"), regio);
    const direct = openWorkbook(bytes);
    const selectie = openWorkbook(bytes);
    try {
      expect(direct.applyEdits({ expectVersion: direct.version(), steps: [regionaleInvoer(
        { sheetId: direct.sheetInfo().sheetIds[0], range: { kind: "a1", a1: "A1:A2" } }, [[invoer], [invoer]],
      )] }).ok).toBe(true);
      expect(waarden(direct)).toEqual(Array(2).fill({ kind: "number", value: verwacht }));
      const voor = selectie.historyState().undoDepth;
      await vulSelectie(api(selectie), selectie.sheetInfo().sheetIds[0], bereik, actief, invoer);
      expect(waarden(selectie)).toEqual(waarden(direct));
      expect(selectie.historyState().undoDepth).toBe(voor + 1);
      selectie.undo();
      expect(waarden(selectie)).toEqual([{ kind: "empty" }, { kind: "empty" }]);
      selectie.redo();
      const opgeslagen = selectie.save();
      const xml = strFromU8(unzipSync(opgeslagen)["xl/worksheets/sheet1.xml"]);
      for (const adres of ["A1", "A2"]) {
        const cel = xml.match(new RegExp(`<c\\b[^>]*\\br="${adres}"[^>]*>[\\s\\S]*?</c>`))?.[0];
        expect(cel).toContain(`<v>${verwacht}</v>`);
        expect(cel).not.toContain('t="s"');
      }
      const heropend = openWorkbook(opgeslagen);
      try {
        expect(waarden(heropend)).toEqual(Array(2).fill({ kind: "number", value: verwacht }));
      } finally {
        heropend.dispose();
      }
    } finally {
      selectie.dispose();
      direct.dispose();
    }
  });

  it("behoudt verschoven standaardformules en herberekent na Nederlandse vervolginvoer", async () => {
    const h = openWorkbook(metBeginregio(readFileSync("public/templates/nieuw.xlsx"), "nl-NL"));
    try {
      const sid = h.sheetInfo().sheetIds[0];
      await vulSelectie(api(h), sid, bereik, actief, "1,5");
      await vulSelectie(api(h), sid, { ...bereik, left: 1, right: 1 }, { row: 0, col: 1 }, "=SUM(A1,2.5)");
      const opgeslagen = h.save();
      const xml = strFromU8(unzipSync(opgeslagen)["xl/worksheets/sheet1.xml"]);
      expect(xml).toContain("<f>SUM(A1,2.5)</f><v>4</v>");
      expect(xml).toContain("<f>SUM(A2,2.5)</f><v>4</v>");
      const heropend = openWorkbook(opgeslagen);
      try {
        expect(heropend.cell(0, 0, 1).input).toBe("=SUM(A1,2.5)");
        expect(heropend.cell(0, 1, 1).input).toBe("=SUM(A2,2.5)");
        await vulSelectie(api(heropend), heropend.sheetInfo().sheetIds[0], bereik, actief, "2,5");
        const tweede = heropend.save();
        const tweedeXml = strFromU8(unzipSync(tweede)["xl/worksheets/sheet1.xml"]);
        expect(tweedeXml).toContain("<f>SUM(A1,2.5)</f><v>5</v>");
        expect(tweedeXml).toContain("<f>SUM(A2,2.5)</f><v>5</v>");
      } finally {
        heropend.dispose();
      }
    } finally {
      h.dispose();
    }
  });
});
