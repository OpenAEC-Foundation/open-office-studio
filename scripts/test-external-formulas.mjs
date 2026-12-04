// Independent recalculation of published Apache POI workbooks with IronCalc 0.9.1.
// Install the Python reference with: python3 -m pip install ironcalc==0.9.1
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { initWasm, openWorkbook } from "@betteroffice/xlsx";

const revision = "d91a76448f0963a93b6cd95fb97fbe1d8bad82c6";
const cases = [
  { file: "formula-eval.xlsx", hash: "b82ba9d02f362acd061b4e0018dedc8b59db4c616c8768d89383a0806014eaa8",
    change: [1, 1, "10"], cells: ["D1"] },
  { file: "50755_workday_formula_example.xlsx", hash: "c519f7c90b74d2c92500c47370a6b85a0a19430a0ee6470254fcbeaaa71fc505",
    change: [2, 1, "40580"], cells: ["B2", "B3", "B4"] },
  { file: "NewlineInFormulas.xlsx", hash: "3ec9c0c59a6e3f1ec66ca023c4a4ba0235c8047a41bf859fd223f352146637de",
    change: [1, 2, "10"], cells: ["A1", "B3", "B4", "B5", "B6", "B7", "B8", "B9", "B10"] },
];
const reference = `
import json,sys,ironcalc
from importlib.metadata import version
assert version("ironcalc") == "0.9.1"
case = json.loads(sys.argv[2])
model = ironcalc.UserModel.from_xlsx(sys.argv[1])
def values():
    model.evaluate()
    return [model.get_cell_value(0,int(cell[1:]),ord(cell[0])-64) for cell in case["cells"]]
for cell in case["cells"]:
    assert model.get_cell_formula(0, int(cell[1:]), ord(cell[0])-64), cell
before = values()
if sys.argv[3] == "edit":
    model.set_user_input(0,*case["change"])
    print(json.dumps([before,values()]))
else:
    print(json.dumps(before))
`;
function independent(path, item, mode) {
  return JSON.parse(execFileSync(process.env.OOS_PYTHON ?? "python3",
    ["-c", reference, path, JSON.stringify(item), mode], { encoding: "utf8", timeout: 60000 }));
}
const dir = await mkdtemp(join(tmpdir(), "office-formulas-"));
try {
  await initWasm(await readFile("vendor/rekenbladengine/xlsx_wasm_bg.wasm"));
  for (const item of cases) {
    const url = "https://raw.githubusercontent.com/apache/poi/" + revision + "/test-data/spreadsheet/" + item.file;
    const response = await fetch(url);
    assert.ok(response.ok, item.file + ": " + response.status);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(createHash("sha256").update(bytes).digest("hex"), item.hash);
    const path = join(dir, item.file);
    await writeFile(path, bytes);
    const [before, after] = independent(path, item, "edit");
    assert.notDeepEqual(before, after);
    const values = book => item.cells.map(a1 => book.readCells({
      ranges: [{ sheetId: book.sheetInfo().sheetIds[0], range: { kind: "a1", a1 } }],
    }).ranges[0].cells[0][0].value.value);
    const book = openWorkbook(bytes);
    let saved;
    try {
      assert.deepEqual(values(book), before, item.file + " original");
      const [row, column, input] = item.change;
      book.editCell(0, row - 1, column - 1, input);
      assert.deepEqual(values(book), after, item.file + " edit");
      saved = book.save();
    } finally { book.dispose(); }
    const reopened = openWorkbook(saved);
    try { assert.deepEqual(values(reopened), after, item.file + " reopen"); }
    finally { reopened.dispose(); }
    await writeFile(path, saved);
    assert.deepEqual(independent(path, item, "read"), after, item.file + " independent reopen");
    console.log("PASS", item.file, item.cells.length, "independently evaluated formulas before and after edit and reopen");
  }
} finally { await rm(dir, { recursive: true, force: true }); }
