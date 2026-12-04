import { describe, expect, it } from "vitest";
import { abstractNumXml, leesNummering, sjabloon, standaardMaten } from "./nummering";
import { planLijst } from "./plan";

describe("eigen opsommingsteken en inspringing per niveau (#46)", () => {
  it("maakt een opsomming van één eigen teken", () => {
    const s = sjabloon("teken:→")!;
    expect(s.soort).toBe("opsomming");
    expect(s.niveaus[0]).toEqual({ numFmt: "bullet", lvlText: "→", font: "Arial" });
    expect(s.niveaus[1].lvlText).toBe("○");
    expect(sjabloon("teken:😀")?.niveaus[0].lvlText).toBe("😀");
    expect(sjabloon("teken:ab")).toBeUndefined();
    expect(sjabloon("teken: ")).toBeUndefined();
    expect(sjabloon("teken:")).toBeUndefined();
    expect(abstractNumXml(sjabloon("teken:&")!, 0)).toContain('<w:lvlText w:val="&amp;"/>');
  });

  it("schrijft de inspringing per niveau, standaard 720 twips", () => {
    const s = sjabloon("num:1.")!;
    const links = (xml: string) => [...xml.matchAll(/w:left="(\d+)"/g)].map((m) => Number(m[1]));
    expect(links(abstractNumXml(s, 0)).slice(0, 3)).toEqual([720, 1440, 2160]);
    expect(links(abstractNumXml({ ...s, inspringing: 567 }, 0)).slice(0, 3)).toEqual([567, 1134, 1701]);
  });

  it("vult de tabel met de waarden van nu: tekst op de inspringing, nummer 360 twips ervoor", () => {
    const maten = standaardMaten();
    expect(maten).toHaveLength(9);
    expect(maten.slice(0, 2)).toEqual([
      { tekst: 720, nummer: 360 },
      { tekst: 1440, nummer: 1080 },
    ]);
    expect(standaardMaten(567)[2]).toEqual({ tekst: 1701, nummer: 1341 });
  });

  it("schrijft per niveau een eigen tekst- en nummerpositie in w:ind en w:tabs", () => {
    const s = sjabloon("niv:1.1.1.")!;
    const maten = standaardMaten();
    maten[0] = { tekst: 567, nummer: 0 };
    maten[1] = { tekst: 1134, nummer: 284 };
    // Een nummer rechts van de tekst kan niet: dan staan ze op dezelfde plek.
    maten[2] = { tekst: 1000, nummer: 1500 };
    const niveaus = abstractNumXml({ ...s, maten }, 0).split("<w:lvl ").slice(1);
    const pPr = (i: number) => /<w:pPr>.*<\/w:pPr>/.exec(niveaus[i])![0];
    expect(pPr(0)).toBe('<w:pPr><w:tabs><w:tab w:val="num" w:pos="567"/></w:tabs><w:ind w:left="567" w:hanging="567"/></w:pPr>');
    expect(pPr(1)).toBe('<w:pPr><w:tabs><w:tab w:val="num" w:pos="1134"/></w:tabs><w:ind w:left="1134" w:hanging="850"/></w:pPr>');
    expect(pPr(2)).toBe('<w:pPr><w:tabs><w:tab w:val="num" w:pos="1000"/></w:tabs><w:ind w:left="1000" w:hanging="0"/></w:pPr>');
    expect(pPr(8)).toBe('<w:pPr><w:tabs><w:tab w:val="num" w:pos="6480"/></w:tabs><w:ind w:left="6480" w:hanging="360"/></w:pPr>');
    // Zonder eigen maten blijft de definitie zoals ze was.
    expect(abstractNumXml(s, 0)).not.toContain("<w:tabs>");
    expect(abstractNumXml(s, 0)).toContain('<w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr>');
  });

  it("geeft de maten per niveau door in het plan", () => {
    const alle = [{ paraId: "a", properties: {} }];
    const maten = standaardMaten(567);
    const plan = planLijst(alle, 0, 0, { sjabloon: "num:1.", maten }, leesNummering(null));
    expect(plan.pakket).toMatchObject({ soort: "sjabloon", sjabloon: { id: "num:1.", maten } });
    expect(planLijst(alle, 0, 0, { sjabloon: "num:1." }, leesNummering(null)).pakket).not.toHaveProperty("sjabloon.maten");
  });

  it("geeft teken en inspringing door in het plan", () => {
    const alle = [{ paraId: "a", properties: {} }];
    const plan = planLijst(alle, 0, 0, { sjabloon: "teken:→", inspringing: 567 }, leesNummering(null));
    expect(plan.pakket).toMatchObject({ soort: "sjabloon", sjabloon: { id: "teken:→", inspringing: 567 } });
    expect(planLijst(alle, 0, 0, { sjabloon: "teken:•" }, leesNummering(null)).pakket).not.toHaveProperty("sjabloon.inspringing");
  });
});
