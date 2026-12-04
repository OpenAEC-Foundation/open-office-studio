import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { zipSync, unzipSync, strFromU8, strToU8 } from "fflate";
import { openProductieTekstkern } from "./tekstkern-productieproef.mjs";

const source = unzipSync(await readFile("public/templates/nieuw.docx"));
const controls = [101, 202]
  .map(
    (id) =>
      `<w:sdt><w:sdtPr><w:id w:val="${id}"/></w:sdtPr><w:sdtContent><w:p><w:r><w:t>Control ${id}</w:t></w:r></w:p></w:sdtContent></w:sdt>`,
  )
  .join("");
const body = controls + "<w:p><w:r><w:t>Editable paragraph</w:t></w:r></w:p>";
source["word/document.xml"] = strToU8(
  strFromU8(source["word/document.xml"]).replace(
    /<w:body>[\s\S]*?<w:sectPr/,
    "<w:body>" + body + "<w:sectPr",
  ),
);

const runtime = await openProductieTekstkern(".local/control-test-cache");
try {
  assert.equal(runtime.route, "productiekern");
  const session = await runtime.sdk.createYrsSession();
  try {
    assert.throws(() => session.openDocx(new Uint8Array(), true));
    session.openDocx(zipSync(source), true);
    const paragraph = session
      .paragraphs("body")
      .find((p) => p.text === "Editable paragraph");
    assert.ok(paragraph);
    session.insertText(
      { story: "body", paraId: paragraph.paraId, offset: 0 },
      "Edited: ",
    );
    const saved = (await runtime.sdk.saveYrsDocx(session)).bytes;
    const xml = strFromU8(unzipSync(saved)["word/document.xml"]);
    for (const id of [101, 202]) {
      assert.match(xml, new RegExp(`<w:id w:val="${id}"`));
      assert.ok(xml.includes(`Control ${id}`));
    }
    const reopened = await runtime.sdk.createYrsSession();
    try {
      reopened.openDocx(saved, true);
      assert.ok(
        reopened
          .paragraphs("body")
          .some((p) => p.text === "Edited: Editable paragraph"),
      );
    } finally {
      reopened.destroy();
    }
    console.log(
      "PASS Writer opened, edited, saved and reopened both sibling controls after rejecting an empty file.",
      runtime.kernen.edit.sha256,
    );
  } finally {
    session.destroy();
  }
} finally {
  await runtime.sluit();
}
