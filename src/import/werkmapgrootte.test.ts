import { describe, expect, it, vi } from "vitest";
import { strToU8, zipSync } from "fflate";
import {
  BYTES_PER_CEL,
  VRAAG_BESTAND,
  VRAAG_BLADEN,
  WEIGER_BESTAND,
  WEIGER_BLADEN,
  beoordeelWerkmap,
  schatCellen,
  werkbladBytes,
} from "./werkmapgrootte";
import { bereidOpenen } from "./openen";
import i18next, { huidigeTaal, zetTaal } from "../i18n/config";
import { INTERFACETALEN } from "../i18n/talen";
import { formatGetal } from "../i18n/opmaak";
import { controleerPakket } from "../pakketcontrole";

describe("limiet per uitgepakt XLSX-onderdeel (#74)", () => {
  const grens = 64 * 1024 * 1024;
  const algemeen = "Dit pakket is te groot om veilig te openen: maximaal 256 MB uitgepakt, 64 MB per onderdeel en 10.000 onderdelen.";
  // Net als in pakketcontrole.test.ts alleen de aangegeven grootte in de
  // ZIP-inhoudsopgave aanpassen. Geen tientallen MiB testdata reserveren.
  function pakket(pad: string, grootte: number) {
    const bytes = zipSync({
      "xl/workbook.xml": strToU8("<workbook/>"),
      [pad]: strToU8("<worksheet/>"),
    }, { level: 0 });
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const eerste = view.getUint32(bytes.length - 6, true);
    const tweede = eerste + 46 + view.getUint16(eerste + 28, true);
    expect(view.getUint32(tweede, true)).toBe(0x02014b50);
    view.setUint32(tweede + 24, grootte, true);
    return bytes;
  }
  const hulp = {
    converteer: async () => { throw new Error("Onverwachte conversie"); },
    vraagGroot: async () => { throw new Error("Onverwachte bevestiging"); },
  };
  const open = (bytes: Uint8Array) => bereidOpenen("Privé.xlsx", bytes, hulp);
  const blad = "xl/worksheets/sheet17.xml";

  it("laat een binair onderdeel op de grens toe en weigert één byte meer", async () => {
    const pad = "xl/media/Privé.png";
    await expect(open(pakket(pad, grens - 1))).resolves.toMatchObject({ soort: "xlsx" });
    await expect(open(pakket(pad, grens))).resolves.toMatchObject({ soort: "xlsx" });
    const fout = await open(pakket(pad, grens + 1)).catch(e => e);
    expect(fout).toBeInstanceOf(Error);
    expect(fout.message).toContain(formatGetal(grens + 1));
    expect(fout.message).toContain("64 MiB");
    expect(fout.message).not.toContain("Privé");
  });

  it.each(INTERFACETALEN)("meldt het veilige bladonderdeel en de opgegeven grootte bij taalkeuze %s", async taal => {
    const vorige = huidigeTaal();
    try {
      await zetTaal(taal);
      const bytes = pakket(blad, 85826012);
      const fout = await open(bytes).catch(e => e);
      expect(fout).toBeInstanceOf(Error);
      expect(fout.message).toContain("sheet17.xml");
      expect(fout.message).toContain(formatGetal(85826012));
      expect(fout.message).toContain("64 MiB");
      expect(fout.message).not.toMatch(/Privé|\{\{|\}\}/);
      // De huidige bundel laadt de Lao-vertalingen nog niet. Controleer in dat
      // geval de bestaande Engelse terugval, met de gekozen getalnotatie.
      const bundel = taal === "lo" && !i18next.hasResourceBundle("lo", "import") ? "en" : taal;
      const tekst = i18next.getResource(bundel, "import", "largeWorkbook.sheetPartTooLarge");
      expect(fout.message).toBe(tekst.replace("{{part}}", "sheet17.xml")
        .replace("{{size}}", formatGetal(85826012)).replace("{{limit}}", "64"));
      expect(i18next.getResource(bundel, "import", "largeWorkbook.partTooLarge")).toBeTruthy();
    } finally {
      await zetTaal(vorige);
    }
  });

  it("toont geen vrije pakketnamen of gebruikersgegevens", async () => {
    const vorige = huidigeTaal();
    try {
      await zetTaal("nl");
      const bytes = pakket("xl/worksheets/sheet17.xml-Privé.xml", grens + 1);
      const fout = await open(bytes).catch(e => e);
      expect(fout.message).toContain("onderdeel 2");
      expect(fout.message).toContain("kopie");
      expect(fout.message).not.toMatch(/Privé|sheet17|xl\//);
    } finally {
      await zetTaal(vorige);
    }
  });

  it("behoudt de algemene melding bij andere formaten of te groot totaal", async () => {
    const bytes = pakket(blad, grens + 1);
    expect(() => controleerPakket(bytes, "xlsx")).toThrow(algemeen);
    for (const ext of ["pptx", "docx"])
      await expect(bereidOpenen("Test." + ext, bytes, hulp)).rejects.toThrow(algemeen);
    await expect(open(pakket("xl/media/image1.png", 256 * 1024 * 1024))).rejects.toThrow(algemeen);
    await expect(open(pakket("../Privé", grens + 1))).rejects.toThrow("ongeldig onderdeelpad");
  });
});

describe("grootte van een werkmap vóór het openen (#74)", () => {
  it("opent gewoon tot en met de ondergrenzen", () => {
    expect(beoordeelWerkmap(1000, 5000).besluit).toBe("open");
    expect(beoordeelWerkmap(VRAAG_BESTAND, VRAAG_BLADEN)).toMatchObject({
      besluit: "open",
      reden: null,
    });
  });
  it("vraagt boven een ondergrens en noemt welke maat het was", () => {
    expect(beoordeelWerkmap(VRAAG_BESTAND + 1, 0)).toEqual({
      besluit: "vraag",
      reden: "bestand",
      cellen: 0,
    });
    expect(beoordeelWerkmap(1000, VRAAG_BLADEN + 1)).toMatchObject({
      besluit: "vraag",
      reden: "bladen",
    });
    expect(beoordeelWerkmap(WEIGER_BESTAND, WEIGER_BLADEN).besluit).toBe(
      "vraag",
    );
  });
  it("weigert boven een bovengrens, ook als de andere maat klein is", () => {
    expect(beoordeelWerkmap(WEIGER_BESTAND + 1, 0)).toMatchObject({
      besluit: "weiger",
      reden: "bestand",
    });
    expect(beoordeelWerkmap(1000, WEIGER_BLADEN + 1)).toMatchObject({
      besluit: "weiger",
      reden: "bladen",
    });
  });
  it("schat het aantal cellen afgerond", () => {
    expect(schatCellen(0)).toBe(0);
    expect(schatCellen(BYTES_PER_CEL * 12_345)).toBe(12_000);
    expect(schatCellen(BYTES_PER_CEL * 5_049_999)).toBe(5_000_000);
  });
  it("telt alleen werkbladonderdelen uit de inhoudsopgave van het pakket", () => {
    const pakket = zipSync({
      "xl/workbook.xml": strToU8("<workbook/>"),
      "xl/worksheets/sheet1.xml": strToU8("a".repeat(1000)),
      "xl/worksheets/sheet2.xml": strToU8("b".repeat(234)),
      "xl/worksheets/_rels/sheet1.xml.rels": strToU8("c".repeat(50)),
    });
    expect(werkbladBytes(pakket)).toBe(1234);
    expect(werkbladBytes(strToU8("a;b\n1;2"))).toBe(0);
  });
});

describe("openroute bij een grote werkmap (#74)", () => {
  const converteer = vi.fn(async () => new Uint8Array());
  /** CSV met alleen de opgegeven lengte: de inhoud doet er hier niet toe. */
  const csv = (bytes: number) => new Uint8Array(bytes).fill(0x61);

  it("vraagt eerst en opent niet na Annuleren", async () => {
    const vraagGroot = vi.fn(async () => false);
    const vraagCsv = vi.fn(async () => null);
    expect(
      await bereidOpenen("Groot.csv", csv(VRAAG_BESTAND + 1), {
        converteer,
        vraagGroot,
        vraagCsv,
      }),
    ).toBeNull();
    expect(vraagGroot).toHaveBeenCalledWith("Groot.csv", 50, 0);
    expect(vraagCsv).not.toHaveBeenCalled();
  });
  it("gaat verder na Toch openen", async () => {
    const vraagCsv = vi.fn(async () => null);
    await bereidOpenen("Groot.csv", csv(VRAAG_BESTAND + 1), {
      converteer,
      vraagGroot: async () => true,
      vraagCsv,
    });
    expect(vraagCsv).toHaveBeenCalled();
  });
  it("vraagt niets bij een gewone werkmap of een ander soort document", async () => {
    const vraagGroot = vi.fn(async () => false);
    const vraagCsv = vi.fn(async () => null);
    await bereidOpenen("Klein.csv", csv(10), { converteer, vraagGroot, vraagCsv });
    expect(vraagCsv).toHaveBeenCalled();
    expect(vraagGroot).not.toHaveBeenCalled();
  });
});
