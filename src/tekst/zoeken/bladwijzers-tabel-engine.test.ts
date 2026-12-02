import { readFileSync } from "node:fs";
import { DOMParser } from "@xmldom/xmldom";
import type { DocxEditorRef } from "@betteroffice/docx-react";
import { createYrsSession, saveYrsDocx, type YrsSession } from "@betteroffice/docx/yrs";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it, vi } from "vitest";
import { bladwijzerDoelen } from "./ganaar";

const tabel = '<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="4000"/></w:tblGrid><w:tr><w:tc><w:tcPr/><w:p><w:r><w:t>CELL </w:t></w:r><w:bookmarkStart w:id="2" w:name="CellTarget"/><w:r><w:t>target tail</w:t></w:r><w:bookmarkEnd w:id="2"/></w:p></w:tc></w:tr></w:tbl>';
const tekst = (t: string) => `<w:r><w:t xml:space="preserve">${t}</w:t></w:r>`;
function bron({ tabellen = 1, voorTabel = false, offset = 5, inline = false, paginaEinde = false } = {}) {
  const inhoud = "BODY target tail";
  const p = `<w:p>${paginaEinde ? '<w:r><w:br w:type="page"/></w:r>' : ""}${tekst(inhoud.slice(0, offset))}${inline ? '<w:r><w:tab/><w:br/></w:r>' : ""}<w:bookmarkStart w:id="1" w:name="BodyTarget"/>${tekst(inhoud.slice(offset))}<w:bookmarkEnd w:id="1"/></w:p>`;
  const tabellenXml = Array.from({ length: tabellen }, (_, i) => tabel.replaceAll('w:id="2"', `w:id="${i + 2}"`).replace('w:name="CellTarget"', `w:name="CellTarget${i || ""}"`)).join("");
  const delen = unzipSync(readFileSync("public/templates/nieuw.docx"));
  delen["word/document.xml"] = strToU8(strFromU8(delen["word/document.xml"]).replace(/<w:body>[\s\S]*?<w:sectPr/,
    `<w:body>${voorTabel ? p : ""}${tabellenXml}${voorTabel ? "" : p}<w:sectPr`));
  return zipSync(delen);
}
function ref(s: YrsSession) {
  return { focus: vi.fn(), getEditorRef: () => ({ getYrsSession: () => s,
    syncYrsInputState: vi.fn(), yrsLocToDisplayPosition: () => 42, scrollToPosition: vi.fn() }) } as unknown as DocxEditorRef;
}
// Read the saved XML independently of the session's coordinate projections.
async function opgeslagen(s: YrsSession) {
  const bytes = (await saveYrsDocx(s)).bytes;
  const xml = strFromU8(unzipSync(bytes)["word/document.xml"]);
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const ps = Array.from(doc.getElementsByTagName("w:p"));
  const teksten = ps.map(p => Array.from(p.getElementsByTagName("*")).map(n =>
    n.tagName === "w:t" ? n.textContent : n.tagName === "w:tab" ? "\t" : n.tagName === "w:br" && n.getAttribute("w:type") !== "page" ? "\n" : "").join(""));
  return { bytes, teksten, xml };
}
function typBij(s: YrsSession, api: DocxEditorRef, naam: string, marker = "MARK_") {
  const doel = bladwijzerDoelen(api).find(d => d.label === naam);
  expect(doel).toBeDefined();
  doel!.ga(api);
  s.insertText(s.selection()!.head, marker);
}

describe("bladwijzertekstposities na tabellen (#401)", () => {
  it.each([
    { tabellen: 0, offset: 5 },
    { tabellen: 1, voorTabel: true, offset: 5 },
    { tabellen: 1, offset: 0 },
    { tabellen: 1, offset: 5 },
    { tabellen: 1, offset: 16 },
    { tabellen: 2, offset: 5 },
    { tabellen: 1, offset: 5, inline: true },
    { tabellen: 1, offset: 5, paginaEinde: true },
  ])("typt op de zichtbare doelpositie: %j", async opties => {
    const s = await createYrsSession();
    try {
      s.openDocx(bron(opties), true);
      typBij(s, ref(s), "BodyTarget");
      const { teksten } = await opgeslagen(s);
      const body = `BODY target tail`.slice(0, opties.offset) + (opties.inline ? "\t\n" : "") + "MARK_" + `BODY target tail`.slice(opties.offset);
      expect(teksten).toEqual(opties.voorTabel ? [body, ...Array(opties.tabellen).fill("CELL target tail")] : [...Array(opties.tabellen).fill("CELL target tail"), body]);
    } finally { s.destroy(); }
  });
  it("laat een tabelceldoel op dezelfde tekstpositie staan", async () => {
    const s = await createYrsSession();
    try {
      s.openDocx(bron(), true);
      typBij(s, ref(s), "CellTarget");
      expect((await opgeslagen(s)).teksten).toEqual(["CELL MARK_target tail", "BODY target tail"]);
    } finally { s.destroy(); }
  });
  it("neemt blokken niet mee naar een volgende alinea zonder die blokken", async () => {
    const s = await createYrsSession();
    try {
      const delen = unzipSync(bron());
      delen["word/document.xml"] = strToU8(strFromU8(delen["word/document.xml"]).replace("</w:tbl>", `</w:tbl><w:p>${tekst("Unmarked")}</w:p>`));
      s.openDocx(zipSync(delen), true);
      typBij(s, ref(s), "BodyTarget");
      expect((await opgeslagen(s)).teksten).toEqual(["CELL target tail", "Unmarked", "BODY MARK_target tail"]);
    } finally { s.destroy(); }
  });
  it("resolvet het bewaarde doel opnieuw na bewerken, Undo/Redo en DOCX-heropenen", async () => {
    const s = await createYrsSession(), terug = await createYrsSession();
    try {
      s.openDocx(bron(), true);
      const api = ref(s), doel = bladwijzerDoelen(api).find(d => d.label === "BodyTarget")!;
      const paraId = s.paragraphs("body")[0].paraId;
      s.beginUndoCapture(); s.setUndoCaptureMode("manual"); s.addUndoBoundary();
      s.insertText({ story: "body", paraId, offset: 1 }, "Nieuw "); s.addUndoBoundary();
      doel.ga(api); expect(s.selection()!.head.offset).toBe(12);
      expect(s.undo()).toBe(true); doel.ga(api); expect(s.selection()!.head.offset).toBe(6);
      expect(s.redo()).toBe(true); doel.ga(api); expect(s.selection()!.head.offset).toBe(12);
      const voor = await opgeslagen(s);
      expect(voor.teksten).toEqual(["CELL target tail", "Nieuw BODY target tail"]);
      terug.openDocx(voor.bytes, true);
      typBij(terug, ref(terug), "BodyTarget");
      const na = await opgeslagen(terug);
      expect(na.teksten).toEqual(["CELL target tail", "Nieuw BODY MARK_target tail"]);
      expect(na.xml).toContain('w:name="BodyTarget"');
      expect(na.xml).toContain('w:name="CellTarget"');
    } finally { s.destroy(); terug.destroy(); }
  });
  it("herstelt tekst en doel bij Undo/Redo van de invoeging op de bladwijzer", async () => {
    const s = await createYrsSession();
    try {
      s.openDocx(bron(), true);
      s.beginUndoCapture(); s.setUndoCaptureMode("manual"); s.addUndoBoundary();
      typBij(s, ref(s), "BodyTarget"); s.addUndoBoundary();
      expect((await opgeslagen(s)).teksten).toEqual(["CELL target tail", "BODY MARK_target tail"]);
      expect(s.undo()).toBe(true);
      expect((await opgeslagen(s)).teksten).toEqual(["CELL target tail", "BODY target tail"]);
      expect(s.redo()).toBe(true);
      expect((await opgeslagen(s)).teksten).toEqual(["CELL target tail", "BODY MARK_target tail"]);
    } finally { s.destroy(); }
  });
  it("weigert een ongeldig geworden tekstoffset zonder selectie of focus te wijzigen", async () => {
    const s = await createYrsSession();
    try {
      s.openDocx(bron(), true);
      const api = ref(s), doel = bladwijzerDoelen(api).find(d => d.label === "BodyTarget")!;
      const at = { paraId: s.paragraphs("body")[0].paraId, offset: 0 };
      const voor = s.selection();
      for (const offset of [-1, 1.5, 999, "5", null]) {
        s.setParagraphAttrs({ story: "body", start: at, end: at }, { bookmarks: [{ kind: "start", name: "BodyTarget", offset }] } as never);
        expect(() => doel.ga(api)).toThrow();
        expect(s.selection()).toEqual(voor);
      }
      expect(api.focus).not.toHaveBeenCalled();
    } finally { s.destroy(); }
  });
});
