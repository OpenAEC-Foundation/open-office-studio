import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { Pakket } from "../../grafieken/pakket";
import { leesNummering, numPicBulletXml, pasNummeringToe, plaatjeSoort, sjabloon, voegPlaatjeToe, vrijPlaatjeId } from "./nummering";
import { planLijst } from "./plan";

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
// PNG-kop van 32 × 16 pixels: genoeg voor soort en afmeting.
const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 32, 0, 0, 0, 16, 8, 6, 0, 0, 0,
]);

function docx(nummering?: string) {
  const delen: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    ),
    "word/document.xml": strToU8(`<w:document ${W}><w:body><w:p/></w:body></w:document>`),
  };
  if (nummering) {
    delen["word/numbering.xml"] = strToU8(nummering);
    delen["word/_rels/document.xml.rels"] = strToU8(
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>',
    );
  }
  return zipSync(delen);
}

describe("afbeelding als opsommingsteken (#46)", () => {
  it("herkent PNG, JPEG en GIF en weigert de rest", () => {
    expect(plaatjeSoort(PNG)).toEqual({ extensie: "png", type: "image/png" });
    expect(plaatjeSoort(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))?.type).toBe("image/jpeg");
    expect(plaatjeSoort(strToU8("GIF89a"))?.extensie).toBe("gif");
    expect(plaatjeSoort(strToU8("BM"))).toBeNull();
    expect(plaatjeSoort(new Uint8Array())).toBeNull();
  });

  it("zet numPicBullet vóór de lijstdefinities en kiest een vrij id", () => {
    const bestaand = `<w:numbering ${W}><w:numPicBullet w:numPicBulletId="4"/><w:abstractNum w:abstractNumId="0"/><w:num w:numId="1"/></w:numbering>`;
    expect(vrijPlaatjeId(bestaand)).toBe(5);
    expect(vrijPlaatjeId(`<w:numbering ${W}><w:num w:numId="1"/></w:numbering>`)).toBe(0);
    const uit = voegPlaatjeToe(bestaand, numPicBulletXml(5, "rId9", { breedte: 32, hoogte: 16 }));
    expect([...uit.matchAll(/<w:(numPicBullet|abstractNum|num) /g)].map((m) => m[1])).toEqual(["numPicBullet", "numPicBullet", "abstractNum", "num"]);
    expect(uit).toContain('style="width:18pt;height:9pt"');
    expect(uit).toContain('r:id="rId9"');
    expect(numPicBulletXml(0, "rId1", null)).toContain("width:9pt;height:9pt");
  });

  it("geeft de afbeelding alleen bij een opsomming door in het plan", () => {
    const alle = [{ paraId: "a", properties: {} }];
    expect(planLijst(alle, 0, 0, { sjabloon: "teken:•", plaatje: PNG }, leesNummering(null)).pakket).toMatchObject({ plaatje: PNG });
    expect(planLijst(alle, 0, 0, { sjabloon: "num:1.", plaatje: PNG }, leesNummering(null)).pakket).not.toHaveProperty("plaatje");
  });

  it("schrijft de afbeelding, de relatie, het inhoudstype en de verwijzing in het pakket", () => {
    const uit = new Pakket(
      pasNummeringToe(docx(), { soort: "sjabloon", sjabloon: sjabloon("teken:•")!, numId: 1, abstractNumId: 0, plaatje: PNG }),
    );
    expect(uit.bytes("word/media/image1.png")).toEqual(PNG);
    expect(uit.heeftStandaard("png")).toBe(true);
    const rel = uit.relaties("word/numbering.xml");
    expect(rel).toHaveLength(1);
    expect(rel[0]).toMatchObject({ type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image", target: "media/image1.png" });
    const xml = uit.lees("word/numbering.xml");
    expect(xml).toContain(`<w:numPicBullet w:numPicBulletId="0">`);
    expect(xml).toContain(`r:id="${rel[0].id}"`);
    // Alleen het eerste niveau krijgt de afbeelding; het teken blijft als terugval staan.
    expect(xml.match(/<w:lvlPicBulletId /g)).toHaveLength(1);
    expect(xml).toContain('<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlPicBulletId w:val="0"/><w:lvlJc');
    expect(xml.indexOf("<w:numPicBullet")).toBeLessThan(xml.indexOf("<w:abstractNum"));
    expect(leesNummering(xml).nums.get(1)?.abstractNumId).toBe(0);
  });

  it("hergebruikt geen bestaand id of mediapad en weigert een onbekende soort", () => {
    const bestaand = `<w:numbering ${W}><w:numPicBullet w:numPicBulletId="0"/><w:abstractNum w:abstractNumId="0"/><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
    const eerste = pasNummeringToe(docx(bestaand), { soort: "sjabloon", sjabloon: sjabloon("teken:•")!, numId: 2, abstractNumId: 1, plaatje: PNG });
    const uit = new Pakket(
      pasNummeringToe(eerste, { soort: "sjabloon", sjabloon: sjabloon("teken:✓")!, numId: 3, abstractNumId: 2, plaatje: PNG }),
    );
    expect(uit.heeft("word/media/image2.png")).toBe(true);
    const xml = uit.lees("word/numbering.xml");
    expect([...xml.matchAll(/w:numPicBulletId="(\d+)"/g)].map((m) => m[1])).toEqual(["0", "1", "2"]);
    expect([...xml.matchAll(/<w:lvlPicBulletId w:val="(\d+)"/g)].map((m) => m[1])).toEqual(["1", "2"]);
    expect(() =>
      pasNummeringToe(docx(), { soort: "sjabloon", sjabloon: sjabloon("teken:•")!, numId: 1, abstractNumId: 0, plaatje: strToU8("geen beeld") }),
    ).toThrow();
  });
});
