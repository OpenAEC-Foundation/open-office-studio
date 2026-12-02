import { afterEach, describe, expect, it } from "vitest";
import { normaliseerInstellingen, standaardInstellingen, toonVoorbeeld } from "../instellingen";
import { cmNaarLengte, cmNaarTwips, leesLengte, lengteEenheid, lengteNaarCm, lengteStap, lengteTekst, rond, twipsNaarCm } from "./eenheden";

describe("maateenheid", () => {
  afterEach(() => toonVoorbeeld(null));

  it("staat standaard op cm en weigert een onbekende eenheid", () => {
    expect(standaardInstellingen.eenheid).toBe("cm");
    expect(normaliseerInstellingen({ eenheid: "inch" }).eenheid).toBe("inch");
    expect(normaliseerInstellingen({ eenheid: "el" }).eenheid).toBe("cm");
  });

  it("volgt de instelling", () => {
    expect(lengteEenheid()).toBe("cm");
    toonVoorbeeld({ ...standaardInstellingen, eenheid: "mm" });
    expect(lengteEenheid()).toBe("mm");
    expect(cmNaarLengte(1.25)).toBe(12.5);
    expect(leesLengte("20")).toBe(2);
  });

  it("rekent centimeters om naar de gekozen eenheid en terug", () => {
    expect(cmNaarLengte(2.54, "inch")).toBe(1);
    expect(cmNaarLengte(1.27, "mm")).toBe(12.7);
    expect(cmNaarLengte(2.54, "pt")).toBe(72);
    expect(lengteNaarCm(0.5, "inch")).toBe(1.27);
    expect(lengteNaarCm(12, "pt")).toBe(0.4233);
    expect(lengteStap(0.25, "mm")).toBe(2.5);
    expect(lengteStap(0.25, "inch")).toBe(0.1);
    expect(lengteStap(0.25, "pt")).toBe(5);
    expect(lengteTekst(1.27, "inch")).toMatch(/^0[.,]5 inch$/);
  });

  it("laat het document ongemoeid: een getypte waarde komt via twips gelijk terug", () => {
    for (const [eenheid, waarde] of [["pt", 12], ["pt", 57], ["inch", 0.25], ["inch", 1.13], ["mm", 6.3]] as const) {
      const twips = cmNaarTwips(lengteNaarCm(waarde, eenheid));
      // De vensters lezen twips terug als op 0,01 cm afgeronde centimeters.
      expect(cmNaarLengte(rond(twipsNaarCm(twips)), eenheid)).toBe(waarde);
    }
    expect(cmNaarTwips(lengteNaarCm(12, "pt"))).toBe(240);
    expect(cmNaarTwips(lengteNaarCm(1, "inch"))).toBe(1440);
  });

  it("leest een getypte eenheid boven de gekozen eenheid", () => {
    expect(leesLengte("1,5", "cm")).toBe(1.5);
    expect(leesLengte("15", "mm")).toBe(1.5);
    expect(leesLengte("2 cm", "mm")).toBe(2);
    expect(leesLengte("0.5 inch", "cm")).toBe(1.27);
    expect(leesLengte('1"', "cm")).toBe(2.54);
    expect(leesLengte("72 pt", "cm")).toBe(2.54);
    expect(leesLengte("abc", "cm")).toBeNull();
  });
});
