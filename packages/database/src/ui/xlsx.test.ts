import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { controleerPakket } from "../../../../src/pakketcontrole";
import { bladnaam, kolomLetters, xlsxUitWaarden } from "./xlsx";

describe("queryresultaat als rekenblad", () => {
  it("zet kolomindexen om naar letters", () => {
    expect([0, 25, 26, 27, 701, 702].map(kolomLetters)).toEqual(["A", "Z", "AA", "AB", "ZZ", "AAA"]);
  });

  it("maakt een geldige bladnaam", () => {
    expect(bladnaam("Omzet/kwartaal [2026]: totaal")).toBe("Omzet kwartaal  2026   totaal");
    expect(bladnaam("Een heel lange naam voor een query met resultaten")).toHaveLength(31);
    expect(bladnaam("")).toBe("Blad1");
  });

  it("schrijft een pakket dat de app zelf als rekenblad aanneemt", () => {
    const bytes = xlsxUitWaarden("Klanten", ["Naam", "Omzet", "Actief"], [["Jansen & Zn <bv>", 1250.5, true], [null, 0, false]]);
    expect(() => controleerPakket(bytes, "xlsx")).not.toThrow();
    const blad = strFromU8(unzipSync(bytes)["xl/worksheets/sheet1.xml"]);
    expect(blad).toContain('<c r="A1" s="1" t="inlineStr"><is><t xml:space="preserve">Naam</t></is></c>');
    expect(blad).toContain("Jansen &amp; Zn &lt;bv&gt;");
    expect(blad).toContain('<c r="B2"><v>1250.5</v></c>');
    expect(blad).toContain('<c r="C2" t="b"><v>1</v></c>');
    expect(blad).toContain('<row r="3"><c r="B3"><v>0</v></c><c r="C3" t="b"><v>0</v></c></row>');
  });

  it("slaat ongeldige XML-tekens over en geeft binaire inhoud alleen aan", () => {
    const blad = strFromU8(unzipSync(xlsxUitWaarden("x", ["a"], [["regel\u0001 een"], [new Uint8Array(3)]]))["xl/worksheets/sheet1.xml"]);
    expect(blad).toContain(">regel een<");
    expect(blad).toContain(">[3 bytes]<");
  });
});
