import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { createYrsSession, saveYrsDocx } from "@betteroffice/docx/yrs";
import { NUMMERRUIMTE, pasNummeringToe, sjabloon } from "./nummering";
import { opsommingsplaatjes, plaatjePlek, vormmaat } from "./plaatjeWeergave";

const BRON = readFileSync("public/templates/nieuw.docx");
// PNG-kop van 32 × 16 pixels.
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 32, 0, 0, 0, 16, 8, 6, 0, 0, 0]);
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

function docx(nummering: string, beeld = true) {
  return zipSync({
    "[Content_Types].xml": strToU8('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
    "word/document.xml": strToU8(`<w:document ${W}><w:body><w:p/></w:body></w:document>`),
    "word/_rels/document.xml.rels": strToU8(
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>',
    ),
    "word/numbering.xml": strToU8(nummering),
    "word/_rels/numbering.xml.rels": strToU8(
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/bol.png"/></Relationships>',
    ),
    ...(beeld ? { "word/media/bol.png": PNG } : {}),
  });
}

const bullet = (id: number, stijl: string) =>
  `<w:numPicBullet w:numPicBulletId="${id}"><w:pict><v:shape xmlns:v="urn:schemas-microsoft-com:vml" style="${stijl}"><v:imagedata ${R} r:id="rId5"/></v:shape></w:pict></w:numPicBullet>`;
const lvl = (ilvl: number, plaatje?: number, hangend = 360) =>
  `<w:lvl w:ilvl="${ilvl}"><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/>${plaatje === undefined ? "" : `<w:lvlPicBulletId w:val="${plaatje}"/>`}<w:pPr><w:ind w:left="720" w:hanging="${hangend}"/></w:pPr></w:lvl>`;

describe("afbeelding als opsommingsteken in de editor (#46)", () => {
  it("vindt per lijst en niveau de afbeelding, de maat en de hangende ruimte", () => {
    const xml =
      `<w:numbering ${W}>${bullet(3, "width:12pt;height:6pt")}` +
      `<w:abstractNum w:abstractNumId="0">${lvl(0, 3)}${lvl(1)}</w:abstractNum>` +
      `<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>` +
      `<w:num w:numId="2"><w:abstractNumId w:val="0"/><w:lvlOverride w:ilvl="1">${lvl(1, 3, 240)}</w:lvlOverride></w:num>` +
      `</w:numbering>`;
    const p = opsommingsplaatjes(docx(xml));
    expect([...p.keys()].sort()).toEqual(["1:0", "2:0", "2:1"]);
    expect(p.get("1:0")).toMatchObject({ type: "image/png", breedte: 12, hoogte: 6, hangend: 360 });
    expect(p.get("1:0")!.bytes).toEqual(PNG);
    expect(p.get("2:1")!.hangend).toBe(240);
  });

  it("slaat ontbrekende of onbekende afbeeldingen en documenten zonder lijsten over", () => {
    const xml = `<w:numbering ${W}>${bullet(0, "")}<w:abstractNum w:abstractNumId="0">${lvl(0, 0)}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
    expect(opsommingsplaatjes(docx(xml, false)).size).toBe(0);
    expect(opsommingsplaatjes(BRON).size).toBe(0);
    expect(opsommingsplaatjes(strToU8("geen pakket")).size).toBe(0);
  });

  it("leest de maat van de vorm in punten, pixels of centimeters", () => {
    expect(vormmaat("width:18pt;height:9pt")).toEqual({ breedte: 18, hoogte: 9 });
    expect(vormmaat("height:12px; width:24px")).toEqual({ breedte: 18, hoogte: 9 });
    expect(vormmaat("width:1cm;height:1cm").hoogte).toBeCloseTo(28.35, 1);
    expect(vormmaat(undefined)).toEqual({ breedte: 9, hoogte: 9 });
  });

  it("legt de afbeelding in de hangende ruimte vóór de tekst, gecentreerd op de regel", () => {
    // 360 twips = 18 pt = 24 px bij 100 %; 9 pt hoog = 12 px.
    const plek = plaatjePlek({ x: 100, y: 50, height: 20 }, { breedte: 18, hoogte: 9, hangend: 360 }, 1);
    expect(plek).toMatchObject({ x: 76, y: 54, breedte: 24, hoogte: 12 });
    expect(plek.dekking).toBe(24);
    // Bij 200 % schaalt alles mee, maar nooit hoger dan de regel.
    const groot = plaatjePlek({ x: 200, y: 0, height: 20 }, { breedte: 9, hoogte: 9, hangend: 360 }, 2);
    expect(groot).toMatchObject({ x: 152, hoogte: 20, breedte: 20 });
  });

  it("de afbeelding overleeft openen en opslaan in de engine en blijft te vinden", async () => {
    const met = pasNummeringToe(BRON, { soort: "sjabloon", sjabloon: sjabloon("teken:•")!, numId: 77, abstractNumId: 77, plaatje: PNG });
    const sessie = await createYrsSession();
    try {
      sessie.openDocx(met, true);
      const { bytes } = await saveYrsDocx(sessie);
      const p = opsommingsplaatjes(bytes).get("77:0");
      expect(p?.bytes).toEqual(PNG);
      expect(p).toMatchObject({ type: "image/png", breedte: 18, hoogte: 9, hangend: NUMMERRUIMTE });
    } finally {
      sessie.destroy();
    }
  });
});
