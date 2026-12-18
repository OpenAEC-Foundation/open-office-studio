import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
import { DOMParser } from "@xmldom/xmldom";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const children = (node) =>
  Array.from(node?.childNodes ?? []).filter((n) => n.nodeType === 1);
const child = (node, name) =>
  children(node).find((n) => n.namespaceURI === W && n.localName === name);
const attr = (node, name) => node?.getAttributeNS(W, name);
function parse(bytes) {
  const errors = [];
  const doc = new DOMParser({
    onError: (level, message) => errors.push({ level, message }),
  }).parseFromString(strFromU8(bytes), "application/xml");
  assert.deepEqual(errors, [], "Invalid fixture/output XML");
  return doc;
}

/** Independent OOXML oracle for this plain, synthetic heading fixture. */
export function readDocx(bytes) {
  const parts = unzipSync(bytes);
  assert.ok(parts["word/document.xml"], "DOCX body missing");
  const doc = parse(parts["word/document.xml"]);
  const bodies = doc.getElementsByTagNameNS(W, "body");
  assert.equal(bodies.length, 1);
  const rows = children(bodies[0]);
  assert.ok(
    rows.every(
      (n) => n.namespaceURI === W && ["p", "sectPr"].includes(n.localName),
    ),
    "Unexpected body block",
  );
  const styles = new Map();
  if (parts["word/styles.xml"]) {
    for (const style of Array.from(
      parse(parts["word/styles.xml"]).getElementsByTagNameNS(W, "style"),
    )) {
      styles.set(attr(style, "styleId"), {
        level: attr(child(child(style, "pPr"), "outlineLvl"), "val"),
        base: attr(child(style, "basedOn"), "val"),
      });
    }
  }
  const paragraphs = [],
    headings = [];
  for (const p of rows.filter((n) => n.localName === "p")) {
    assert.equal(
      p.getElementsByTagNameNS(W, "delText").length,
      0,
      "Unexpected revision text",
    );
    assert.equal(
      p.getElementsByTagNameNS(W, "drawing").length,
      0,
      "Unexpected drawing",
    );
    const textOf = (node) => {
      if (node.nodeType === 1 && node.namespaceURI === W) {
        if (node.localName === "t") return node.textContent;
        if (node.localName === "tab") return "\t";
        if (["br", "cr"].includes(node.localName)) return "\n";
        if (
          ["instrText", "fldSimple", "object", "pict"].includes(node.localName)
        )
          throw new Error("Unexpected non-plain content");
        if (["pPr", "rPr"].includes(node.localName)) return "";
      }
      return children(node).map(textOf).join("");
    };
    const text = textOf(p),
      properties = child(p, "pPr");
    let level = attr(child(properties, "outlineLvl"), "val");
    let style = attr(child(properties, "pStyle"), "val");
    const visited = new Set();
    while ((level === undefined || level === null || level === "") && style) {
      assert.ok(
        !visited.has(style) && visited.size < 64,
        "Invalid style inheritance",
      );
      visited.add(style);
      const source = styles.get(style);
      if (!source) break;
      level = source.level;
      style = source.base;
    }
    if (
      level !== undefined &&
      level !== null &&
      level !== "" &&
      Number(level) < 9
    ) {
      assert.match(level, /^[0-8]$/);
      headings.push({ index: paragraphs.length, text, level: Number(level) });
    }
    paragraphs.push(text);
  }
  return { paragraphs, headings };
}
