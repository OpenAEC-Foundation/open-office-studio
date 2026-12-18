import { describe, expect, it } from "vitest";
import { csvNaarTabel, kiesScheiding, leidSoortAf, ontleedCsv, veldnamen, vrijeTabelnaam } from "./csv-import";

describe("CSV inlezen als tabel", () => {
  it("herkent het scheidingsteken buiten aanhalingstekens", () => {
    expect(kiesScheiding("a;b;c\n1,5;2;3")).toBe(";");
    expect(kiesScheiding("a,b,c\n1,2,3")).toBe(",");
    expect(kiesScheiding("a\tb\tc")).toBe("\t");
    expect(kiesScheiding('"a;b;c;d",e,f')).toBe(",");
    expect(kiesScheiding("enkel")).toBe(";");
  });

  it("ontleedt aangehaalde velden, regeleinden en lege regels", () => {
    expect(ontleedCsv('﻿Naam;Opmerking\r\n"Jansen; ""Zn""";"regel 1\nregel 2"\r\n\r\nPiet;\n')).toEqual([
      ["Naam", "Opmerking"],
      ['Jansen; "Zn"', "regel 1\nregel 2"],
      ["Piet", ""],
    ]);
    expect(ontleedCsv('a,b\n"",x', ",")).toEqual([
      ["a", "b"],
      ["", "x"],
    ]);
    expect(ontleedCsv("")).toEqual([]);
  });

  it("leidt eenvoudige veldsoorten af", () => {
    expect(leidSoortAf(["1", "-20", "", "300"])).toBe("geheel");
    expect(leidSoortAf(["1,5", "2", "1.234,56"])).toBe("getal");
    expect(leidSoortAf(["26-10-2026", "2026-11-01", "1/2/2025 14:30"])).toBe("datum");
    expect(leidSoortAf(["0123", "4567"])).toBe("tekst");
    expect(leidSoortAf(["1", "twee"])).toBe("tekst");
    expect(leidSoortAf(["", " "])).toBe("tekst");
    expect(leidSoortAf(["x".repeat(300)])).toBe("memo");
  });

  it("bewaart hele codes boven 15 cijfers als tekst zonder gewone getallen te veranderen", () => {
    expect(leidSoortAf(["999999999999999", "-999999999999999", "0"])).toBe("geheel");
    expect(leidSoortAf(["1234567890123456", "42"])).toBe("tekst");
    expect(leidSoortAf(["+1234567890123456"])).toBe("tekst");
    expect(leidSoortAf(["-1234567890123456"])).toBe("tekst");
    expect(leidSoortAf(["1,5", "9007199254740993"])).toBe("tekst");
    expect(leidSoortAf(["1,5", "999999999999999"])).toBe("getal");
    expect(leidSoortAf(["9".repeat(256)])).toBe("memo");
    expect(csvNaarTabel('Code;Aantal\n"1234567890123456";1\n42;2')?.rijen).toEqual([
      ["1234567890123456", 1],
      ["42", 2],
    ]);
  });

  it("maakt veldnamen uniek en vult lege koppen", () => {
    expect(veldnamen(["Naam", "naam", "", "Naam"], (n) => `Veld${n}`)).toEqual(["Naam", "naam_2", "Veld3", "Naam_3"]);
  });

  it("zet een bestand om naar velden en getypeerde rijen", () => {
    const t = csvNaarTabel("Artikel;Aantal;Prijs;Datum;Code\nBout M8;100;0,25;26-10-2026;007\nMoer;;1.250,00;;12\nRing;5");
    expect(t?.velden).toEqual([
      { naam: "Artikel", soort: "tekst", lengte: 255 },
      { naam: "Aantal", soort: "geheel" },
      { naam: "Prijs", soort: "getal" },
      { naam: "Datum", soort: "datum" },
      { naam: "Code", soort: "tekst", lengte: 255 },
    ]);
    expect(t?.rijen).toEqual([
      ["Bout M8", 100, 0.25, "2026-10-26", "007"],
      ["Moer", null, 1250, null, "12"],
      ["Ring", 5, null, null, null],
    ]);
  });

  it("geeft alleen velden bij enkel een kopregel en null zonder inhoud", () => {
    expect(csvNaarTabel("a,b")).toEqual({
      velden: [
        { naam: "a", soort: "tekst", lengte: 255 },
        { naam: "b", soort: "tekst", lengte: 255 },
      ],
      rijen: [],
    });
    expect(csvNaarTabel("\n\n")).toBeNull();
  });

  it("kiest een vrije tabelnaam uit de bestandsnaam", () => {
    expect(vrijeTabelnaam("klanten.csv", [])).toBe("klanten");
    expect(vrijeTabelnaam("Klanten.csv", ["klanten", "Klanten 2"])).toBe("Klanten 3");
    expect(vrijeTabelnaam(".csv", [])).toBe("Import");
  });
});
