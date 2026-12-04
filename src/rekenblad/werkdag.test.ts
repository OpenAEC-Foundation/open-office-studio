import { readFileSync } from "node:fs";
import { openWorkbook } from "@betteroffice/xlsx";
import { expect, it } from "vitest";

// 40580 is Sunday, 6 February 2011. A full five-day offset lands on Friday
// 11 February going forward and Monday 31 January going backward.
it("counts whole working weeks from weekends, including negative offsets and custom weekends", () => {
  const cases: [string, number][] = [
    ["WORKDAY(40580,5)", 40585], ["WORKDAY(40580,-5)", 40574],
    ["WORKDAY(40580,10)", 40592], ["WORKDAY(40580,0)", 40580],
    ['WORKDAY.INTL(40580,6,"0000001")', 40586],
    ["WORKDAY(40580,5,40581)", 40588],
  ];
  const book = openWorkbook(readFileSync("public/templates/nieuw.xlsx"));
  try {
    for (const [formula, expected] of cases) {
      book.editCell(0, 0, 0, "=" + formula);
      const result = book.readCells({ ranges: [{ sheetId: book.sheetInfo().sheetIds[0], range: { kind: "a1", a1: "A1" } }] });
      if (!result.ok) throw new Error(result.failure.message);
      expect(result.ranges[0].cells[0][0].value, formula).toEqual({ kind: "number", value: expected });
    }
  } finally { book.dispose(); }
});
