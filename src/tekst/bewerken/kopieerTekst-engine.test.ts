import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { createYrsSession } from "@betteroffice/docx/yrs";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { kopieerTekstHtml } from "./kopieerTekst";
import { leesHtml } from "./plakopties";

it("keeps direct formatting in a partial real-session text selection", async () => {
  const s = await createYrsSession();
  try {
    s.openDocx(readFileSync("public/templates/nieuw.docx"), true);
    const paraId = s.paragraphs("body")[0].paraId;
    s.insertText({ story: "body", paraId, offset: 0 }, "before Selected after");
    const range = { story: "body", start: { paraId, offset: 7 }, end: { paraId, offset: 15 } };
    s.formatRange(range, { bold: true, italic: true });
    const html = kopieerTekstHtml(s, range, "Selected");
    expect(html).not.toBeNull();
    const parsed = leesHtml(html!); expect(parsed.tekst).toBe("Selected");
    expect(parsed.opmaak.every(o => o.bold && o.italic)).toBe(true);
    expect(kopieerTekstHtml(s, range, "different text")).toBeNull();
  } finally { s.destroy(); }
});

it("keeps resolved bold inherited from a named paragraph style in rich copy", async () => {
  const zip = unzipSync(readFileSync("public/templates/nieuw.docx"));
  zip["word/styles.xml"] = strToU8(strFromU8(zip["word/styles.xml"]).replace("</w:styles>", '<w:style w:type="paragraph" w:styleId="ClipboardReviewBold"><w:name w:val="Clipboard Review Bold"/><w:basedOn w:val="Normal"/><w:rPr><w:b/></w:rPr></w:style></w:styles>'));
  zip["word/document.xml"] = strToU8(strFromU8(zip["word/document.xml"]).replace(/<w:body>[\s\S]*?<w:sectPr/, '<w:body><w:p><w:pPr><w:pStyle w:val="ClipboardReviewBold"/></w:pPr><w:r><w:t>Style copy</w:t></w:r></w:p><w:sectPr'));
  const s = await createYrsSession();
  try {
    s.openDocx(zipSync(zip), true);
    const paraId = s.paragraphs("body")[0].paraId;
    const range = { story: "body", start: { paraId, offset: 0 }, end: { paraId, offset: 10 } };
    expect(s.selectionContext(range).bold).toBe(true);
    const html = kopieerTekstHtml(s, range, "Style copy"); expect(html).not.toBeNull();
    expect(leesHtml(html!).opmaak.every(o => o.bold === true)).toBe(true);
  } finally { s.destroy(); }
});
