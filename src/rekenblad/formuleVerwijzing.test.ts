import { describe, expect, it } from "vitest";
import { plaatsFormuleBereik, schuifOpmaak, schuifVerwijzingen, verwijzingsplek, type CelSchuif } from "./formuleVerwijzing";

describe("muisverwijzingen in de uitgebreide formulebalk (#58)", () => {
  it("voegt een cel in zonder de conceptformule of de tekst erna te verliezen", () => {
    const tekst = "=SUM()+B3", plek = verwijzingsplek(tekst, 5)!;
    expect(plaatsFormuleBereik(tekst, plek, { row: 0, col: 0 }, { row: 0, col: 0 }))
      .toEqual({ tekst: "=SUM(A1)+B3", cursor: 7 });
  });
  it("berekent elke sleepstand vanaf dezelfde oorspronkelijke invoegplek", () => {
    const tekst = "=SUM(", plek = verwijzingsplek(tekst, 5)!;
    const anker = { row: 2, col: 2 };
    expect(plaatsFormuleBereik(tekst, plek, anker, { row: 1, col: 0 }).tekst).toBe("=SUM(A2:C3");
    expect(plaatsFormuleBereik(tekst, plek, anker, { row: 0, col: 1 }).tekst).toBe("=SUM(B1:C3");
  });
  it("vervangt de bestaande verwijzing onder de cursor als geheel", () => {
    const tekst = "=SUM($A$1:B2)+C3", plek = verwijzingsplek(tekst, 8)!;
    expect(plaatsFormuleBereik(tekst, plek, { row: 3, col: 3 }, { row: 4, col: 3 }).tekst)
      .toBe("=SUM(D4:D5)+C3");
  });
  it("vervangt alleen de geselecteerde formuletekst", () => {
    const tekst = "=SUM(A1,B2)", plek = verwijzingsplek(tekst, 8, 10)!;
    expect(plaatsFormuleBereik(tekst, plek, { row: 5, col: 2 }, { row: 5, col: 2 }).tekst)
      .toBe("=SUM(A1,C6)");
  });
  it.each([
    ["gewone tekst", 5], ['="een tekst"', 5], ['="een ""tekst"""', 10], ["='Blad een'!A1", 5], ["=A1", 0], ["=A1", 4],
  ])("neemt geen rasterverwijzing over in %s op positie %s", (tekst, cursor) => {
    expect(verwijzingsplek(tekst, cursor)).toBeNull();
  });
  it("herkent het einde van een volledig aangehaalde bladverwijzing", () => {
    expect(verwijzingsplek("='Blad een'!A1", 14)).toEqual({ begin: 1, eind: 14 });
  });
});

describe("verwijzingen na cellen invoegen of verwijderen met schuiven (#60)", () => {
  // Rij 1 tot en met 3 (index 0..2) schuift vanaf kolom B (index 1).
  const rechts: CelSchuif = { blad: "Blad1", kolommen: true, band: { van: 0, tot: 2 }, start: 1, aantal: 2, invoegen: true };
  const links: CelSchuif = { ...rechts, aantal: 1, invoegen: false };
  const omhoog: CelSchuif = { blad: "Blad1", kolommen: false, band: { van: 0, tot: 0 }, start: 1, aantal: 2, invoegen: false };

  it("schuift verwijzingen binnen de band mee en behoudt $-tekens", () => {
    expect(schuifVerwijzingen("=B1+$C$2*A3", "Blad1", rechts)).toBe("=D1+$E$2*A3");
    expect(schuifVerwijzingen("=SUM(A1:C3)", "Blad1", rechts)).toBe("=SUM(A1:E3)");
  });
  it("laat verwijzingen die de band verlaten of naar een ander blad wijzen staan", () => {
    expect(schuifVerwijzingen("=B4+SUM(B1:B4)", "Blad1", rechts)).toBe("=B4+SUM(B1:B4)");
    expect(schuifVerwijzingen("=Blad2!B1", "Blad1", rechts)).toBe("=Blad2!B1");
    expect(schuifVerwijzingen('="B1"&B1', "Blad1", rechts)).toBe('="B1"&D1');
  });
  it("past verwijzingen vanaf een ander blad aan", () => {
    expect(schuifVerwijzingen("=Blad1!B1+'Blad1'!C2", "Blad2", rechts)).toBe("=Blad1!D1+'Blad1'!E2");
    expect(schuifVerwijzingen("=B1", "Blad2", rechts)).toBe("=B1");
  });
  it("maakt verwijzingen naar verwijderde cellen #REF! en verkleint bereiken", () => {
    expect(schuifVerwijzingen("=B1*2", "Blad1", links)).toBe("=#REF!*2");
    expect(schuifVerwijzingen("=C1+SUM(A1:C2)+SUM(B1:D1)", "Blad1", links)).toBe("=B1+SUM(A1:B2)+SUM(B1:C1)");
    expect(schuifVerwijzingen("=A2+A4+A5", "Blad1", omhoog)).toBe("=#REF!+A2+A3");
    expect(schuifVerwijzingen("=SUM(A1:A3)", "Blad1", omhoog)).toBe("=SUM(A1:A1)");
  });
});

it("schuift uitsluitend lokale celverwijzingen en laat tabelkoppen en externe werkmappen staan", () => {
  const schuif = { blad: "Étage", kolommen: true, band: { van: 0, tot: 0 }, start: 0, aantal: 1, invoegen: true };
  expect(schuifVerwijzingen("=SUM(Tabel1[[#Data],[A1]])+[1]Étage!A1+Étage!A1+A1", "Étage", schuif))
    .toBe("=SUM(Tabel1[[#Data],[A1]])+[1]Étage!A1+Étage!B1+B1");
});

describe("opmaak na cellen invoegen of verwijderen met schuiven (#60)", () => {
  it("schuift opmaak mee en houdt de opmaak op de ingevoegde plek", () => {
    expect(schuifOpmaak([["a", "b", "c", "x"]], true, 1, true)).toEqual([["a", "a", "b", "c"]]);
    expect(schuifOpmaak([["a"], ["b"], ["c"]], false, 2, true)).toEqual([["a"], ["b"], ["a"]]);
  });
  it("trekt bij verwijderen de opmaak erachter in", () => {
    expect(schuifOpmaak([["a", "b", "c", "x"]], true, 1, false)).toEqual([["b", "c", "x"]]);
    expect(schuifOpmaak([["a"], ["b"], ["c"]], false, 2, false)).toEqual([["c"]]);
  });
});
