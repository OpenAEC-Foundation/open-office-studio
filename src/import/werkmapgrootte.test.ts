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
