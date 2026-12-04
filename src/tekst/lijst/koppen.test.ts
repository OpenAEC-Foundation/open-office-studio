import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createYrsSession, saveYrsDocx } from "@betteroffice/docx/yrs";
import { Pakket } from "../../grafieken/pakket";
import { kind, leesXml } from "../../grafieken/xml";
import { kopStijlen, koppenGenummerd, leesKopnummering, nummerKoppen, ontkoppelStijlen } from "./koppen";
import { leesNummeringUitPakket } from "./nummering";

const BRON = new Uint8Array(readFileSync("public/templates/nieuw.docx"));
const stijlen = (bytes: Uint8Array) => new Pakket(bytes).lees("word/styles.xml");

/** Het sjabloon met drie koppen (niveau 1, 2, 1) als hoofdtekst. */
function metKoppen(bytes: Uint8Array) {
  const pakket = new Pakket(bytes);
  const xml = pakket.lees("word/document.xml");
  const body = kind(leesXml(xml), "body")!;
  const kop = (stijl: string, tekst: string) => `<w:p><w:pPr><w:pStyle w:val="${stijl}"/></w:pPr><w:r><w:t>${tekst}</w:t></w:r></w:p>`;
  pakket.schrijf(
    "word/document.xml",
    xml.slice(0, body.inhoudStart) + kop("Heading1", "Een") + kop("Heading2", "Twee") + kop("Heading1", "Drie") + xml.slice(body.inhoudStart),
  );
  return pakket.inpakken();
}

describe("koppen nummeren (#46)", () => {
  it("vindt de kopstijlen op hun ingebouwde naam", () => {
    const koppen = kopStijlen(stijlen(BRON));
    expect(koppen.get(0)).toBe("Heading1");
    expect(koppen.get(8)).toBe("Heading9");
    expect(koppen.size).toBe(9);
  });

  it("koppelt elk niveau van één lijst 1 / 1.1 / 1.1.1 aan zijn kopstijl, in beide richtingen", () => {
    expect(koppenGenummerd(stijlen(BRON))).toBe(false);
    const uit = nummerKoppen(BRON, true);
    const koppen = leesKopnummering(uit);
    expect(koppen).toHaveLength(9);
    const numId = koppen[0].lijst!.numId;
    expect(numId).toBeGreaterThan(0);
    for (const k of koppen) {
      expect(k.lijst).toEqual({ numId, ilvl: k.ilvl });
      expect(k.pStyle).toBe(k.styleId);
      expect(k.lvlText).toBe(Array.from({ length: k.ilvl + 1 }, (_, j) => `%${j + 1}`).join("."));
    }
    expect(koppenGenummerd(stijlen(uit))).toBe(true);
    // Geldige onderdelen: beide blijven leesbaar en de lijst staat in de nummering.
    expect(leesNummeringUitPakket(uit).nums.has(numId)).toBe(true);
  });

  it("vervangt een eerdere kopnummering in plaats van er een tweede naast te zetten", () => {
    const een = nummerKoppen(BRON, true);
    const twee = nummerKoppen(een, true);
    const nummering = new Pakket(twee).lees("word/numbering.xml");
    expect(nummering.match(/<w:pStyle w:val="Heading1"\/>/g)).toHaveLength(1);
    const koppen = leesKopnummering(twee);
    expect(koppen[0].lijst!.numId).not.toBe(leesKopnummering(een)[0].lijst!.numId);
    expect(koppen.every((k) => k.pStyle === k.styleId)).toBe(true);
  });

  it("haalt de nummering weg en laat andere lijsten staan", () => {
    const aan = nummerKoppen(BRON, true);
    const voor = leesNummeringUitPakket(aan);
    const uit = nummerKoppen(aan, false);
    expect(koppenGenummerd(stijlen(uit))).toBe(false);
    expect(leesKopnummering(uit).every((k) => k.lijst === null && k.pStyle === null)).toBe(true);
    expect(new Pakket(uit).lees("word/numbering.xml")).not.toMatch(/<w:pStyle w:val="Heading\d"/);
    expect([...leesNummeringUitPakket(uit).nums.keys()]).toEqual([...voor.nums.keys()]);
    // Zonder kopnummering verandert er niets.
    expect(nummerKoppen(BRON, false)).toBe(BRON);
  });

  it("ontkoppelt alleen de genoemde stijlen", () => {
    const xml =
      '<w:numbering xmlns:w="x"><w:abstractNum w:abstractNumId="0">' +
      '<w:lvl w:ilvl="0"><w:pStyle w:val="Heading1"/></w:lvl><w:lvl w:ilvl="1"><w:pStyle w:val="Lijst"/></w:lvl>' +
      "</w:abstractNum></w:numbering>";
    const uit = ontkoppelStijlen(xml, new Set(["Heading1"]));
    expect(uit).not.toContain("Heading1");
    expect(uit).toContain('<w:pStyle w:val="Lijst"/>');
  });

  it("meldt een document zonder kopstijlen", () => {
    const pakket = new Pakket(BRON);
    pakket.schrijf("word/styles.xml", '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>');
    expect(() => nummerKoppen(pakket.inpakken(), true)).toThrow();
  });

  it("de engine opent het resultaat en nummert de bestaande koppen", async () => {
    const sessie = await createYrsSession();
    try {
      sessie.openDocx(nummerKoppen(metKoppen(BRON), true), true);
      const alineas = sessie.paragraphs("body").slice(0, 3);
      expect(alineas.map((a) => a.properties.pStyle)).toEqual(["Heading1", "Heading2", "Heading1"]);
      const numId = (alineas[0].properties.numPr as { numId: number }).numId;
      expect(alineas.map((a) => a.properties.numPr)).toEqual([{ numId, ilvl: 0 }, { numId, ilvl: 1 }, { numId, ilvl: 0 }]);
      expect(alineas.map((a) => a.properties.listMarker)).toEqual(["%1", "%1.%2", "%1"]);
    } finally {
      sessie.destroy();
    }
  });
});

it("behoudt gelokaliseerde kopnummering na een echte tekstbewerking, opslag en heropening", async () => {
  const bron = new Pakket(metKoppen(BRON));
  bron.schrijf("word/styles.xml", bron.lees("word/styles.xml").replace(/w:val="heading (\d)"/gi, 'w:val="Kop $1"'));
  expect(bron.lees("word/styles.xml")).toContain('w:val="Kop 1"');
  const sessie = await createYrsSession();
  const terug = await createYrsSession();
  try {
    sessie.openDocx(nummerKoppen(bron.inpakken(), true), true);
    const kop = sessie.paragraphs("body")[1];
    sessie.insertText({ story: "body", paraId: kop.paraId, offset: kop.text.length }, " gewijzigd");
    terug.openDocx((await saveYrsDocx(sessie)).bytes, true);
    const alineas = terug.paragraphs("body").slice(0, 3);
    expect(alineas[1].text).toBe("Twee gewijzigd");
    expect(alineas.map(a => a.properties.listMarker)).toEqual(["%1", "%1.%2", "%1"]);
    expect(alineas.map(a => a.properties.pStyle)).toEqual(["Heading1", "Heading2", "Heading1"]);
  } finally {
    terug.destroy();
    sessie.destroy();
  }
});

it("herkent gelokaliseerde kopnamen en kiest de ingebouwde stijl vóór een afgeleide stijl", () => {
  const xml = '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:style w:type="paragraph" w:styleId="Titel"><w:name w:val="Titel"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="Kop 1"/></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Sectie"><w:name w:val="Afdeling"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr></w:style></w:styles>';
  expect([...kopStijlen(xml)]).toEqual([[0, "Heading1"], [1, "Sectie"]]);
});
