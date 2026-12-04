import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { openWorkbook, type WorkbookHandle } from "@betteroffice/xlsx";
import {
  bladgroep,
  groepsStappen,
  installeerBladgroep,
  invoerStappen,
  kiesGroep,
  stappenVoorBladen,
  zetBladgroep,
} from "./bladgroep";

const boeken: WorkbookHandle[] = [];
afterEach(() => boeken.splice(0).forEach((h) => h.dispose()));
function werkmap() {
  const h = openWorkbook(readFileSync("public/templates/nieuw.xlsx"));
  boeken.push(h);
  h.applyOps([
    { type: "addSheet", index: 1, name: "Twee" },
    { type: "addSheet", index: 2, name: "Drie" },
  ]);
  installeerBladgroep(h);
  return h;
}
const invoer = (h: WorkbookHandle, cel = [0, 0]) =>
  [0, 1, 2].map((blad) => h.cell(blad, cel[0], cel[1]).input);

describe("bladen groeperen (#61)", () => {
  it("kiest met Ctrl-klik losse bladen en met Shift-klik een reeks", () => {
    const zichtbaar = [0, 1, 3, 4];
    expect(kiesGroep([], 0, 3, false, zichtbaar)).toEqual([0, 3]);
    expect(kiesGroep([0, 3], 0, 4, false, zichtbaar)).toEqual([0, 3, 4]);
    expect(kiesGroep([0, 3, 4], 0, 3, false, zichtbaar)).toEqual([0, 4]);
    // Het actieve blad blijft erin; één blad is geen groep.
    expect(kiesGroep([0, 4], 0, 0, false, zichtbaar)).toEqual([0, 4]);
    expect(kiesGroep([0, 4], 0, 4, false, zichtbaar)).toEqual([]);
    // Shift slaat het verborgen blad 2 over.
    expect(kiesGroep([], 1, 4, true, zichtbaar)).toEqual([1, 3, 4]);
    expect(kiesGroep([0, 1], 3, 0, true, zichtbaar)).toEqual([0, 1, 3]);
    expect(kiesGroep([0, 1], 1, 1, true, zichtbaar)).toEqual([]);
  });

  it("herhaalt stappen per blad en houdt de oorspronkelijke vooraan", () => {
    const stap = invoerStappen("a", [{ row: 1, col: 2, input: "x" }])[0];
    const uit = stappenVoorBladen(
      [{ ...stap, expect: { cells: [[{}]] } }],
      ["a", "b", "c"],
    );
    expect(uit.map((s) => s.target.sheetId)).toEqual(["a", "b", "c"]);
    expect(uit[0].expect).toBeDefined();
    expect(uit[1].expect).toBeUndefined();
    expect(uit[2]).toMatchObject({ op: "setCellInputs", inputs: [["x"]] });
  });

  it("maakt van een gevuld blok één stap en van losse cellen een stap per cel", () => {
    const blok = invoerStappen("a", [
      { row: 1, col: 1, input: "1" },
      { row: 1, col: 2, input: "2" },
      { row: 2, col: 1, input: "3" },
      { row: 2, col: 2, input: "4" },
    ]);
    expect(blok).toHaveLength(1);
    expect(blok[0]).toMatchObject({
      inputs: [
        ["1", "2"],
        ["3", "4"],
      ],
    });
    expect(
      invoerStappen("a", [
        { row: 0, col: 0, input: "1" },
        { row: 5, col: 5, input: "2" },
      ]),
    ).toHaveLength(2);
    expect(
      invoerStappen("a", [
        { row: 0, col: 0, input: "", copyFrom: { row: 1, col: 1 } },
      ]),
    ).toEqual([]);
  });

  it("schrijft getypte invoer, wissen en opmaak op elk blad van de groep in één stap terug", () => {
    const h = werkmap();
    h.editCell(2, 0, 0, "blijft");
    zetBladgroep(h, [0, 1]);
    expect(bladgroep(h)).toEqual([0, 1]);
    const diepte = h.historyState().undoDepth;

    expect(h.editCell(0, 0, 0, "12").applied).toBe(true);
    expect(invoer(h)).toEqual(["12", "12", "blijft"]);
    expect(h.historyState().undoDepth).toBe(diepte + 1);
    h.undo();
    expect(invoer(h)).toEqual(["", "", "blijft"]);
    h.redo();
    expect(invoer(h)).toEqual(["12", "12", "blijft"]);

    h.editCells(0, [
      { row: 0, col: 0, input: "" },
      { row: 0, col: 1, input: "" },
    ]);
    expect(invoer(h)).toEqual(["", "", "blijft"]);

    h.patchRangeStyle(0, "A1:B2", { bold: true });
    h.setNumberFormat(0, "A1:B2", { type: "custom", pattern: "0.00" });
    expect(h.historyState().undoDepth).toBe(diepte + 4);
    for (const blad of [0, 1]) {
      expect(h.selectionFormatting(blad, "A1:B2").bold).toBe(true);
      expect(h.captureFormat(blad, "A1:B2")).toEqual(
        h.captureFormat(0, "A1:B2"),
      );
    }
    expect(h.selectionFormatting(2, "A1:B2").bold).not.toBe(true);
  });

  it("laat bewerkingen buiten de groep en op een niet-actief blad met rust", () => {
    const h = werkmap();
    h.editCell(0, 0, 0, "alleen");
    expect(invoer(h)).toEqual(["alleen", "", ""]);
    zetBladgroep(h, [0, 1]);
    h.editCell(1, 3, 0, "los");
    expect(invoer(h, [3, 0])).toEqual(["", "los", ""]);
    const info = h.sheetInfo();
    const ander = invoerStappen(info.sheetIds[2], [
      { row: 0, col: 0, input: "x" },
    ]);
    expect(groepsStappen(h, ander)).toEqual(ander);
    expect(
      groepsStappen(
        h,
        invoerStappen(info.sheetIds[0], [{ row: 0, col: 0, input: "x" }]),
      ),
    ).toHaveLength(2);
  });

  it("heft de groep op bij een blad buiten de groep en na verwijderen", () => {
    const h = werkmap();
    zetBladgroep(h, [0, 1]);
    h.setActiveSheet(1);
    expect(bladgroep(h)).toEqual([0, 1]);
    h.setActiveSheet(2);
    expect(bladgroep(h)).toEqual([]);
    h.setActiveSheet(0);
    expect(bladgroep(h)).toEqual([]);

    zetBladgroep(h, [0, 1, 2]);
    const diepte = h.historyState().undoDepth;
    h.applyOps([
      { type: "removeSheet", index: 2 },
      { type: "removeSheet", index: 1 },
    ]);
    expect(h.sheetInfo().sheetNames).toHaveLength(1);
    expect(h.historyState().undoDepth).toBe(diepte + 1);
    expect(bladgroep(h)).toEqual([]);
  });
});
