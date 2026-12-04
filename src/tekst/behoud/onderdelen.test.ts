import { readFileSync } from "node:fs";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { controleerDocumentbehoud } from "./onderdelen";

const origineel = unzipSync(readFileSync("public/templates/nieuw.docx"));
const rels = "word/_rels/document.xml.rels";
const custom = "word/extensions/model.bin";
origineel[custom] = Uint8Array.of(7, 42);
origineel[rels] = strToU8(strFromU8(origineel[rels]).replace("</Relationships>",
  '<Relationship Id="rModel" Type="urn:example:model" Target="extensions/model.bin"/></Relationships>'));
origineel["vendor/orphan.dat"] = Uint8Array.of(3);
origineel["word/extensions/unreferenced.xml"] = strToU8("<application/>");
const bron = zipSync(origineel);

describe("DOCX opaque parts at the Writer save boundary", () => {
  it("allows unrelated edits to the document and headers", () => {
    const uit = { ...origineel, "word/header1.xml": strToU8("<header/>"),
      "word/document.xml": strToU8(strFromU8(origineel["word/document.xml"]).replace("</w:body>", "<w:p/></w:body>")) };
    expect(() => controleerDocumentbehoud(bron, zipSync(uit))).not.toThrow();
  });
  it.each([custom, "customXml/item1.xml", "vendor/orphan.dat", "word/extensions/unreferenced.xml"])("rejects replacement or omission of %s", pad => {
    const uit = { ...origineel, [pad]: Uint8Array.of(99) };
    expect(() => controleerDocumentbehoud(bron, zipSync(uit))).toThrow();
    delete uit[pad];
    expect(() => controleerDocumentbehoud(bron, zipSync(uit))).toThrow();
  });
  it("rejects a severed relationship even when the payload survives", () => {
    const uit = { ...origineel, [rels]: strToU8(strFromU8(origineel[rels]).replace(/<Relationship Id="rModel"[^>]+\/>/, "")) };
    expect(() => controleerDocumentbehoud(bron, zipSync(uit))).toThrow();
  });
});
