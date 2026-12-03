import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  controleerModel,
  heeftTweedeAs,
  opTweedeAs,
  standaardModel,
  type GrafiekModel,
} from "./model.ts";
import { grafiekXml, leesGrafiekXml, werkGrafiekXmlBij } from "./chartxml.ts";
import { metAsInstelling, Voorvertoning } from "./ui/Voorvertoning";

function voorbeeld(soort: GrafiekModel["soort"], deel: Partial<GrafiekModel> = {}): GrafiekModel {
  return standaardModel({
    soort,
    asTitelY: "Ton",
    asTitelY2: "Euro",
    categorieen: ["2024", "2025", "2026"],
    reeksen: [
      { naam: "Beton", waarden: [12.5, 14, 15] },
      { naam: "Kosten", waarden: [8000, 9250, 11000], tweedeAs: true },
      { naam: "Staal", waarden: [8, 9, 11] },
    ],
    ...deel,
  });
}
const aantal = (xml: string, deel: string) => xml.split(deel).length - 1;

describe("reeksen op de tweede waardeas", () => {
  it.each([
    ["kolom", "barChart"],
    ["staaf", "barChart"],
    ["lijn", "lineChart"],
    ["lijnMarkering", "lineChart"],
    ["vlak", "areaChart"],
    ["spreiding", "scatterChart"],
  ] as const)("%s: schrijft een tweede groep met eigen assen en leest die terug", (soort, groep) => {
    const xml = grafiekXml(voorbeeld(soort));
    expect(aantal(xml, `<c:${groep}>`)).toBe(2);
    expect(aantal(xml, '<c:crosses val="max"/>')).toBe(1);
    const g = leesGrafiekXml(xml);
    expect(g.bewerkbaar).toBe(true);
    expect(g.model.soort).toBe(soort);
    expect(g.model.reeksen.map((r) => r.naam)).toEqual(["Beton", "Kosten", "Staal"]);
    expect(g.model.reeksen.map((r) => r.tweedeAs)).toEqual([undefined, true, undefined]);
    expect(g.model.asTitelY).toBe("Ton");
    expect(g.model.asTitelY2).toBe("Euro");
  });

  it("zet de tweede as van een staafgrafiek bovenaan", () => {
    expect(grafiekXml(voorbeeld("staaf"))).toContain('<c:axPos val="t"/>');
  });

  it("houdt één groep als de soort het niet kent of alle reeksen zijn aangevinkt", () => {
    const gestapeld = voorbeeld("kolomGestapeld");
    expect(heeftTweedeAs(gestapeld)).toBe(false);
    expect(aantal(grafiekXml(gestapeld), "<c:barChart>")).toBe(1);
    const alles = voorbeeld("lijn");
    alles.reeksen = alles.reeksen.map((r) => ({ ...r, tweedeAs: true }));
    expect(opTweedeAs(alles)).toEqual([false, false, false]);
    expect(aantal(grafiekXml(alles), "<c:lineChart>")).toBe(1);
  });

  it("laat de combinatie zoals die was: de laatste reeks op de tweede as", () => {
    expect(opTweedeAs(voorbeeld("combinatie"))).toEqual([false, false, true]);
    const g = leesGrafiekXml(grafiekXml(voorbeeld("combinatie")));
    expect(g.model.soort).toBe("combinatie");
    expect(g.model.reeksen.some((r) => r.tweedeAs)).toBe(false);
  });

  it("weigert nog steeds twee groepen van dezelfde soort op dezelfde assen", () => {
    const xml = grafiekXml(voorbeeld("kolom")).replace(/500100003|500100004/g, (id) => (id === "500100003" ? "500100001" : "500100002"));
    expect(leesGrafiekXml(xml).bewerkbaar).toBe(false);
  });

  it("zet bij het bijwerken van een bestaande grafiek een reeks op de tweede as", () => {
    const begin = voorbeeld("kolom");
    begin.reeksen = begin.reeksen.map((r) => ({ ...r, tweedeAs: undefined }));
    const bij = werkGrafiekXmlBij(grafiekXml(begin), voorbeeld("kolom"));
    expect(leesGrafiekXml(bij).model.reeksen.map((r) => !!r.tweedeAs)).toEqual([false, true, false]);
  });
});

describe("instellingen van de waardeassen", () => {
  const asY = { min: 0, max: 20, stap: 5, notatie: '0.0" t"' };
  const asY2 = { max: 12000 };

  it("schrijft grenzen, hoofdeenheid en notatie en leest ze terug", () => {
    const xml = grafiekXml(voorbeeld("kolom", { asY, asY2 }));
    // Volgorde binnen c:scaling: orientation, max, min.
    expect(xml).toContain('<c:scaling><c:orientation val="minMax"/><c:max val="20"/><c:min val="0"/></c:scaling>');
    expect(xml).toContain('<c:crossBetween val="between"/><c:majorUnit val="5"/></c:valAx>');
    expect(xml).toContain('formatCode="0.0&quot; t&quot;" sourceLinked="0"');
    const model = leesGrafiekXml(xml).model;
    expect(model.asY).toEqual(asY);
    expect(model.asY2).toEqual(asY2);
  });

  it("werkt ook bij een spreidingsgrafiek en een combinatie", () => {
    for (const soort of ["spreiding", "combinatie"] as const) {
      const model = leesGrafiekXml(grafiekXml(voorbeeld(soort, { asY, asY2 }))).model;
      expect(model.asY).toEqual(asY);
      expect(model.asY2).toEqual(asY2);
    }
  });

  it("laat een automatische as leeg, ook met decimalen of procenten", () => {
    for (const soort of ["kolom", "kolom100", "lijn"] as const) {
      const xml = grafiekXml(voorbeeld(soort, { decimalen: 2 }));
      expect(xml).not.toContain("<c:majorUnit");
      const model = leesGrafiekXml(xml).model;
      expect(model.asY).toBeUndefined();
      expect(model.asY2).toBeUndefined();
    }
  });

  it("schrijft de instellingen van de tweede as niet zonder tweede as", () => {
    const model = voorbeeld("kolom", { asY2: { max: 77 } });
    model.reeksen = model.reeksen.map((r) => ({ ...r, tweedeAs: undefined }));
    expect(grafiekXml(model)).not.toContain('<c:max val="77"/>');
  });

  it("wijst onmogelijke instellingen af", () => {
    const fout = (as: GrafiekModel["asY"]) => () => controleerModel(voorbeeld("kolom", { asY: as }));
    expect(fout({ min: 5, max: 5 })).toThrow();
    expect(fout({ min: 6, max: 5 })).toThrow();
    expect(fout({ stap: 0 })).toThrow();
    expect(fout({ max: Number.NaN })).toThrow();
    expect(fout({ min: -5, max: 5, stap: 2.5 })).not.toThrow();
    expect(() => controleerModel(voorbeeld("kolom", { asY2: { stap: -1 } }))).toThrow();
  });
});

describe("voorvertoning met asinstellingen", () => {
  const auto = { min: 0, max: 20, stap: 5 };

  it("legt grenzen en hoofdeenheid over de automatische indeling", () => {
    expect(metAsInstelling(auto)).toBe(auto);
    expect(metAsInstelling(auto, { stap: 10 })).toEqual({ min: 0, max: 20, stap: 10 });
    expect(metAsInstelling(auto, { min: 10 })).toEqual({ min: 10, max: 20, stap: 2 });
    expect(metAsInstelling(auto, { min: 10, max: 50, stap: 20 })).toEqual({ min: 10, max: 50, stap: 20 });
  });

  it("negeert een grens die niets overlaat en een eenheid die te veel streepjes geeft", () => {
    expect(metAsInstelling(auto, { min: 30 })).toBe(auto);
    expect(metAsInstelling(auto, { stap: 0.01 })).toEqual(auto);
  });

  it("tekent de labels van de tweede as", () => {
    const svg = renderToStaticMarkup(
      createElement(Voorvertoning, { model: voorbeeld("lijn", { asY2: { min: 0, max: 12000, stap: 6000 } }) }),
    );
    expect(svg).toContain("Euro");
    expect(svg).toMatch(/>6[.,\s  ]?000</);
  });
});
