/** Independent offline XML/structure check of the already downloaded UI outputs. */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { unzipSync, strFromU8 } from "fflate";
const dir = resolve(process.argv[2] ?? ".local/bookmarks-401-browser");
function shape(bytes) {
  const doc = new DOMParser().parseFromString(strFromU8(unzipSync(bytes)["word/document.xml"]), "application/xml");
  return {
    tables: doc.getElementsByTagName("w:tbl").length,
    cells: doc.getElementsByTagName("w:tc").length,
    bold: Array.from(doc.getElementsByTagName("w:r")).filter(r => r.getElementsByTagName("w:b").length).map(r => Array.from(r.getElementsByTagName("w:t")).map(t => t.textContent).join("")),
    names: Array.from(doc.getElementsByTagName("w:bookmarkStart")).map(n => n.getAttribute("w:name")).sort(),
    ends: Array.from(doc.getElementsByTagName("w:bookmarkEnd")).map(n => n.getAttribute("w:id")).sort(),
  };
}
const expected = shape(readFileSync(process.argv[3]));
assert.equal(expected.tables, 1); assert.equal(expected.cells, 9); assert.deepEqual(expected.bold, ["bold"]);
const report = JSON.parse(readFileSync(resolve(dir, "report.json"), "utf8"));
assert.equal(report.passed, true);
const files = [];
for (const c of report.cases) {
  assert.equal(c.passed, true);
  for (const [suffix, expectedSha] of [["saved", c.savedSha256], ["reopened", c.reopenedSha256]]) {
    const name = `${c.route}-${c.target}-${suffix}.docx`;
    const bytes = readFileSync(resolve(dir, name));
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    assert.equal(sha256, expectedSha);
    assert.deepEqual(shape(bytes), expected, `${name}: original table/cells/bold/bookmark pairing`);
    files.push({ name, sha256, structureExact: true });
  }
}
const audit = { passed: true, method: "Offline original/saved XML structure comparison; no additional app input", source: report.source, expected, files };
writeFileSync(resolve(dir, "structure-audit.json"), JSON.stringify(audit, null, 2) + "\n");
console.log(JSON.stringify(audit, null, 2));
