/** Isolated current-core regression; no app, UI, network or alternative SDK pin. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { openProductieTekstkern } from "./tekstkern-productieproef.mjs";

const part = "word/document.xml";
const parts = unzipSync(await readFile("public/templates/nieuw.docx"));
function fixture(depth) {
  const starts = Array.from({ length: depth }, (_, i) =>
    `<w:sdt><w:sdtPr><w:id w:val="${i + 1}"/></w:sdtPr><w:sdtContent>`,
  ).join("");
  return zipSync({ ...parts, [part]: strToU8(strFromU8(parts[part]).replace(
    /<w:body>[\s\S]*?<\/w:body>/,
    `<w:body>${starts}<w:p><w:r><w:t>Nesting control</w:t></w:r></w:p>${"</w:sdtContent></w:sdt>".repeat(depth)}<w:sectPr/></w:body>`,
  )) });
}
const runtime = await openProductieTekstkern(".local/review-400/core-child-cache");
try {
  assert.equal(runtime.route, "productiekern");
  const hostile = await runtime.sdk.createYrsSession();
  let failure;
  try {
    try { hostile.openDocx(fixture(40), true); } catch (error) { failure = error; }
    assert.ok(failure !== undefined);
    assert.ok(!(failure instanceof WebAssembly.RuntimeError));
    assert.match(String(failure), /nestingDepth/);
  } finally { hostile.destroy(); }
  const ordinary = await runtime.sdk.createYrsSession();
  try {
    ordinary.openDocx(fixture(0), true);
    const paragraph = ordinary.paragraphs("body")[0];
    ordinary.insertText({ story: "body", paraId: paragraph.paraId, offset: 0 }, "Recovered ");
    const saved = (await runtime.sdk.saveYrsDocx(ordinary)).bytes;
    assert.ok(strFromU8(unzipSync(saved)[part]).includes("Recovered Nesting control"));
    const reopened = await runtime.sdk.createYrsSession();
    try {
      reopened.openDocx(saved, true);
      assert.equal(reopened.paragraphs("body")[0].text, "Recovered Nesting control");
    } finally { reopened.destroy(); }
  } finally { ordinary.destroy(); }
  console.log(JSON.stringify({ passed: true, depth: 40, controlledRefusal: String(failure),
    wasmTrap: false, newSessionSameModuleEditSaveReopen: true,
    kernels: runtime.kernen, UI: false }));
} finally { await runtime.sluit(); }
