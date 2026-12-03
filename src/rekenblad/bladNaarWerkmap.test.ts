import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { openWorkbook, type WorkbookHandle } from "@betteroffice/xlsx";
import type { XlsxEditorApi } from "@betteroffice/xlsx-react";
import {
  andereWerkmappen,
  bladNaarWerkmap,
  celStappen,
  naamInDoel,
  registreerWerkmap,
} from "./bladNaarWerkmap";

const leeg = new Uint8Array(readFileSync("public/templates/nieuw.xlsx"));
function nepApi(h: WorkbookHandle) {
  return {
    handle: h,
    version: async () => h.version(),
    readCells: async (r: any) => h.readCells(r),
    applyEdits: async (r: any) => h.applyEdits(r),
    commands: { getState: () => ({ enabled: true }) },
  } as unknown as XlsxEditorApi;
}
const cel = (h: WorkbookHandle, blad: number, a1: string) => {
  const r = h.readCells({
    ranges: [
      { sheetId: h.sheetInfo().sheetIds[blad], range: { kind: "a1", a1 } },
    ],
  });
  if (!r.ok) throw Error(r.failure.message);
  return r.ranges[0].cells[0][0];
};
const breedte = (h: WorkbookHandle, blad: number, kolom: number) =>
  h.cellPosition(blad, 0, kolom + 1).x - h.cellPosition(blad, 0, kolom).x;
const merges = (h: WorkbookHandle, blad: number) => {
  const r = h.exportStructured({ scope: [{ sheet: blad }], maxCells: 1 });
  if (!r.ok) throw Error(r.failure.message);
  return r.content.sheets[0].merges.map((m) =>
    m.anchor.kind === "range" ? m.anchor.a1 : "",
  );
};

describe("blad naar een andere werkmap", () => {
  it("houdt de naam als die vrij is en maakt hem anders uniek", () => {
    expect(naamInDoel("Kosten", ["Blad1"])).toBe("Kosten");
    expect(naamInDoel("Blad1", ["blad1", "Blad1 (2)"])).toBe("Blad1 (3)");
  });

  it("maakt per rij stappen van aaneengesloten waarden en formules", () => {
    const w = (value: number) => ({
      a1: "",
      value: { kind: "number" as const, value },
      formula: null as string | null,
      displayText: "",
    });
    const f = (formula: string) => ({ ...w(0), formula });
    const niets = { ...w(0), value: { kind: "empty" as const } };
    const bereik = (van: number, tot: number) => ({
      sheetId: "s",
      range: {
        kind: "rowCol",
        start: { row: 2, col: van },
        end: { row: 2, col: tot },
      },
    });
    expect(
      celStappen(
        "s",
        { top: 2, left: 1, bottom: 2, right: 5 },
        [[w(1), w(2), niets, f("B3"), f("C3")]],
        (x) => x.toLowerCase(),
      ),
    ).toEqual([
      {
        op: "setCellValues",
        target: bereik(1, 2),
        values: [[w(1).value, w(2).value]],
      },
      { op: "setFormulas", target: bereik(4, 5), formulas: [["b3", "c3"]] },
    ]);
  });

  it("geeft alleen de andere open werkmappen", () => {
    const a = {} as XlsxEditorApi,
      b = {} as XlsxEditorApi;
    const stopA = registreerWerkmap(a, () => "a.xlsx");
    const stopB = registreerWerkmap(b, () => "b.xlsx");
    expect(andereWerkmappen(a)).toEqual([{ api: b, naam: "b.xlsx" }]);
    stopB();
    expect(andereWerkmappen(a)).toEqual([]);
    stopA();
  });

  it("kopieert invoer, formules, opmaak, samenvoeging en kolombreedte", async () => {
    const bron = openWorkbook(leeg),
      doel = openWorkbook(leeg);
    try {
      const naam = bron.sheetInfo().sheetNames[0];
      bron.applyEdits({
        expectVersion: bron.version(),
        steps: [
          {
            op: "setCellValues",
            target: {
              sheetId: bron.sheetInfo().sheetIds[0],
              range: { kind: "a1", a1: "A1" },
            },
            values: [[{ kind: "text", value: "007" }]],
          },
        ],
      });
      bron.editCell(0, 1, 1, "12");
      bron.editCell(0, 2, 1, `=B2*2+'${naam}'!B2`);
      bron.patchRangeStyle(0, "B2", { bold: true, fillColor: "#FFCC00" });
      bron.applyOps([
        {
          type: "setRangeNumberFormat",
          sheet: 0,
          range: { start: { row: 1, col: 1 }, end: { row: 1, col: 1 } },
          format: { type: "custom", pattern: "0.000" },
        },
        { type: "setColWidth", sheet: 0, col: 1, width: 30 },
        {
          type: "mergeCells",
          sheet: 0,
          range: { start: { row: 4, col: 0 }, end: { row: 4, col: 2 } },
        },
      ]);
      const voor = doel.sheetInfo().sheetNames;
      const index = await bladNaarWerkmap(
        nepApi(bron),
        0,
        nepApi(doel),
        "Kopie",
      );
      expect(index).toBe(voor.length);
      expect(doel.sheetInfo().sheetNames).toEqual([...voor, "Kopie"]);
      expect(cel(doel, index, "A1").value).toEqual({
        kind: "text",
        value: "007",
      });
      expect(cel(bron, 0, "B2").displayText).toMatch(/^12.000$/);
      expect(cel(doel, index, "B2").displayText).toBe(
        cel(bron, 0, "B2").displayText,
      );
      expect(cel(doel, index, "B3").formula).toBe("B2*2+'Kopie'!B2");
      expect(cel(doel, index, "B3").value).toEqual({
        kind: "number",
        value: 36,
      });
      expect(doel.captureFormat(index, "B2").formats).toEqual(
        bron.captureFormat(0, "B2").formats,
      );
      expect(breedte(doel, index, 1)).toBe(breedte(bron, 0, 1));
      expect(breedte(doel, index, 1)).not.toBe(breedte(doel, index, 0));
      expect(merges(bron, 0)).toHaveLength(1);
      expect(merges(doel, index)).toEqual(merges(bron, 0));
      // De bronwerkmap blijft ongewijzigd.
      expect(bron.sheetInfo().sheetNames).toEqual([naam]);
    } finally {
      bron.dispose();
      doel.dispose();
    }
  });

  it("weigert een naam die in de doelwerkmap al bestaat", async () => {
    const bron = openWorkbook(leeg),
      doel = openWorkbook(leeg);
    try {
      const versie = doel.version();
      await expect(
        bladNaarWerkmap(
          nepApi(bron),
          0,
          nepApi(doel),
          doel.sheetInfo().sheetNames[0],
        ),
      ).rejects.toThrow();
      expect(doel.version()).toBe(versie);
    } finally {
      bron.dispose();
      doel.dispose();
    }
  });
});
