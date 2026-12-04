import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createYrsSession, saveYrsDocx, type YrsSession } from "@betteroffice/docx/yrs";
import { Pakket } from "../../grafieken/pakket";
import { attr, kind, leesXml, zoekAlle } from "../../grafieken/xml";
import { leesOmloop, tabelMetOmloop, type Omloop } from "./logica";

const BRON = readFileSync("public/templates/nieuw.docx");
const tblPr = (s: YrsSession) => (s.tablePayload("body", 0) as { tblPr?: Record<string, unknown> }).tblPr;

/** Zet de terugloop zoals `zetOmloop` dat doet: tblPr van het tabel-embed vervangen. */
function zet(s: YrsSession, omloop: Omloop) {
  let index = 0;
  for (const deel of s.storySegments("body")) {
    if (deel.kind === "embed" && deel.embedKind === "table") break;
    index += deel.kind === "text" ? deel.text.length : 1;
  }
  s.applyRawOps("body", [{ op: "setEmbedAttr", index, key: "tblPr", value: tabelMetOmloop(tblPr(s), omloop) }] as Parameters<YrsSession["applyRawOps"]>[1]);
}

async function opslaan(s: YrsSession) {
  const bytes = (await saveYrsDocx(s)).bytes;
  const tabel = zoekAlle(leesXml(new Pakket(bytes).lees("word/document.xml")), "tbl")[0];
  return { bytes, plaatsing: kind(kind(tabel, "tblPr"), "tblpPr") };
}

async function heropen(bytes: Uint8Array) {
  const s = await createYrsSession();
  s.openDocx(bytes, true);
  return s;
}

describe("tekstterugloop rond een tabel (#48)", () => {
  it("leest geen terugloop zonder zwevende plaatsing", () => {
    expect(leesOmloop(undefined)).toEqual({ soort: "geen" });
    expect(leesOmloop({ width: 9360 })).toEqual({ soort: "geen" });
  });

  it("leest plek en afstand; een vaste plek telt als links", () => {
    expect(leesOmloop({ floating: { tblpXSpec: "center", leftFromText: 141, rightFromText: 200 } })).toEqual({ soort: "rondom", positie: "center", afstand: 141 });
    expect(leesOmloop({ floating: { tblpX: 2000, rightFromText: 90 } })).toEqual({ soort: "rondom", positie: "left", afstand: 90 });
  });

  it("behoudt de verticale plaatsing en de overige eigenschappen", () => {
    const uit = tabelMetOmloop(
      { width: 9360, floating: { vertAnchor: "page", tblpY: 3000, tblpX: 2000, horzAnchor: "page", topFromText: 50 } },
      { soort: "rondom", positie: "right", afstand: 283.4 },
    );
    expect(uit).toEqual({
      width: 9360,
      floating: { vertAnchor: "page", tblpY: 3000, topFromText: 50, horzAnchor: "margin", tblpXSpec: "right", leftFromText: 283, rightFromText: 283 },
    });
  });

  it("wist de plaatsing ook uit de bewaarde bronopmaak", () => {
    const uit = tabelMetOmloop({ floating: { tblpXSpec: "left" }, _originalFormatting: { floating: { tblpXSpec: "left" }, overlap: "never", borders: {} } }, { soort: "geen" });
    expect(uit).toEqual({ _originalFormatting: { borders: {} } });
  });

  it("schrijft w:tblpPr, leest hem terug na heropenen en haalt hem weer weg", async () => {
    const s = await createYrsSession();
    try {
      s.openDocx(BRON, true);
      s.insertTable({ story: "body", paraId: s.paragraphs("body")[0].paraId, offset: 0 }, 2, 2);
      expect((await opslaan(s)).plaatsing).toBeNull();
      zet(s, { soort: "rondom", positie: "right", afstand: 180 });
      const eerste = await opslaan(s);
      expect(attr(eerste.plaatsing, "horzAnchor")).toBe("margin");
      expect(attr(eerste.plaatsing, "tblpXSpec")).toBe("right");
      expect(attr(eerste.plaatsing, "leftFromText")).toBe("180");
      expect(attr(eerste.plaatsing, "rightFromText")).toBe("180");

      // Na heropenen bewaart de engine de bronopmaak; wijzigen moet dan nog steeds doorkomen.
      const terug = await heropen(eerste.bytes);
      try {
        expect(leesOmloop(tblPr(terug))).toEqual({ soort: "rondom", positie: "right", afstand: 180 });
        zet(terug, { soort: "rondom", positie: "center", afstand: 360 });
        const tweede = await opslaan(terug);
        expect(attr(tweede.plaatsing, "tblpXSpec")).toBe("center");
        expect(attr(tweede.plaatsing, "leftFromText")).toBe("360");
        zet(terug, { soort: "geen" });
        const derde = await opslaan(terug);
        expect(derde.plaatsing).toBeNull();
        const leeg = await heropen(derde.bytes);
        try {
          expect(leesOmloop(tblPr(leeg))).toEqual({ soort: "geen" });
        } finally { leeg.destroy(); }
      } finally { terug.destroy(); }
    } finally { s.destroy(); }
  });
});
