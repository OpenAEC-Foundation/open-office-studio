import { describe, expect, it } from "vitest";
import { normaliseerInstellingen, pasToe } from "../instellingen";
import { alsMapSjablonen, mapSjablonen, sjabloonBestandsnaam } from "./mappen";

describe("sjabloonmappen (#27)", () => {
  it("toont alleen sjabloonbestanden, op naam gesorteerd", () => {
    const lijst = alsMapSjablonen("organisatie", [
      { naam: "Offerte 10.dotx", grootte: 2000, gewijzigd: 3 },
      { naam: "Offerte 2.DOTX", grootte: 2000, gewijzigd: 2 },
      { naam: "begroting.ots", grootte: 900, gewijzigd: 1 },
      { naam: "Huisstijl.v2.potx", grootte: 5000, gewijzigd: 4 },
      { naam: "notitie.docx", grootte: 100, gewijzigd: 5 },
      { naam: "leeg.xltx", grootte: 0, gewijzigd: 6 },
      { naam: "te-groot.xltx", grootte: 60 * 1024 * 1024, gewijzigd: 7 },
      { naam: ".dotx", grootte: 10, gewijzigd: 8 },
      { naam: "zonder-extensie", grootte: 10, gewijzigd: 9 },
    ]);
    expect(lijst.map((s) => [s.naam, s.soort, s.ext])).toEqual([
      ["begroting", "xlsx", "ots"],
      ["Huisstijl.v2", "pptx", "potx"],
      ["Offerte 2", "docx", "dotx"],
      ["Offerte 10", "docx", "dotx"],
    ]);
    expect(lijst[2]).toEqual({
      bron: "organisatie", bestand: "Offerte 2.DOTX", naam: "Offerte 2", ext: "dotx", soort: "docx", datum: 2,
    });
  });

  it("maakt een veilige bestandsnaam voor de eigen map", () => {
    expect(sjabloonBestandsnaam("Brief", "docx")).toBe("Brief.dotx");
    expect(sjabloonBestandsnaam("  Offerte: klant/2026?  ", "xlsx")).toBe("Offerte klant 2026.xltx");
    expect(sjabloonBestandsnaam("..\\..\\weg.", "pptx")).toBe("weg.potx");
    expect(sjabloonBestandsnaam("~$slot", "docx")).toBe("$slot.dotx");
    expect(sjabloonBestandsnaam("???", "docx")).toBe("sjabloon.dotx");
    expect(sjabloonBestandsnaam("a".repeat(300), "docx")).toHaveLength(125);
  });

  it("buiten de desktopapp zijn er geen mapsjablonen", async () => {
    expect(await mapSjablonen("eigen")).toEqual([]);
  });

  it("bewaart beide mappen in de instellingen, zonder witruimte eromheen", () => {
    expect(normaliseerInstellingen({}).sjablonen).toEqual({ eigenMap: "", organisatieMap: "" });
    const gekozen = pasToe(normaliseerInstellingen({}), { sjablonen: { eigenMap: "  C:\\Werk\\Sjablonen " } });
    expect(gekozen.sjablonen).toEqual({ eigenMap: "C:\\Werk\\Sjablonen", organisatieMap: "" });
    expect(pasToe(gekozen, { sjablonen: { organisatieMap: "\\\\server\\sjablonen" } }).sjablonen).toEqual({
      eigenMap: "C:\\Werk\\Sjablonen",
      organisatieMap: "\\\\server\\sjablonen",
    });
    expect(normaliseerInstellingen({ sjablonen: { eigenMap: 12, organisatieMap: null } }).sjablonen)
      .toEqual({ eigenMap: "", organisatieMap: "" });
    expect(normaliseerInstellingen({ sjablonen: "map" }).sjablonen).toEqual({ eigenMap: "", organisatieMap: "" });
  });
});
