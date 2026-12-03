import { describe, expect, it, vi } from "vitest";
import {
  SPLITS_MIN,
  begrensHoogte,
  bereikRechthoek,
  celOpPunt,
  splitsStand,
  meetRuimte,
  eersteGrootte,
  vergeetSplitsing,
  sporen,
  volgSplitsing,
  zetSplitsing,
} from "./splitsing";

// Rijen 0 (vastgezet) en 10–12, kolommen 2–4; rij 11 is verborgen.
const raster = {
  startRow: 10,
  startCol: 2,
  rowIndices: [0, 10, 11, 12],
  rowOffsets: [0, 20, 40, 40, 70],
  colOffsets: [0, 64, 164, 228],
};

describe("gesplitste weergave", () => {
  it("onthoudt de stand per document en meldt wijzigingen", () => {
    const gemeld = vi.fn();
    const stop = volgSplitsing(gemeld);
    expect(splitsStand("a.xlsx").aan).toBe(false);
    zetSplitsing("a.xlsx", { aan: true });
    zetSplitsing("a.xlsx", { hoogte: 300 });
    expect(splitsStand("a.xlsx")).toEqual({ aan: true, richting: "onder", hoogte: 300, breedte: 320 });
    expect(splitsStand("b.xlsx").aan).toBe(false);
    expect(gemeld).toHaveBeenCalledTimes(2);
    stop();
    zetSplitsing("a.xlsx", { aan: false });
    expect(gemeld).toHaveBeenCalledTimes(2);
    // Dezelfde stand geeft hetzelfde object: de weergave tekent dan niet opnieuw.
    expect(splitsStand("a.xlsx")).toBe(splitsStand("a.xlsx"));
  });

  it("ruimt bij sluiten alleen de stand en meting van het betreffende tabblad op", () => {
    for (const id of ["tab1", "tab2"]) {
      zetSplitsing(id, { aan: true, hoogte: 200 });
      meetRuimte(id, 700);
    }
    vergeetSplitsing("tab1");
    expect(eersteGrootte("tab1")).toBeNull();
    expect(eersteGrootte("tab2")).toBe(500);
    zetSplitsing("tab1", { aan: true, hoogte: 300 });
    expect(eersteGrootte("tab1")).toBe(300);
  });

  it("laat beide vensters een minimale hoogte houden", () => {
    expect(begrensHoogte(10, 600)).toBe(SPLITS_MIN);
    expect(begrensHoogte(250.4, 600)).toBe(250);
    expect(begrensHoogte(590, 600)).toBe(600 - SPLITS_MIN);
    expect(begrensHoogte(300, 100)).toBe(SPLITS_MIN);
  });

  it("leest de getekende sporen met hun bladnummer", () => {
    expect(sporen(raster.colOffsets, raster.startCol)).toEqual([
      { positie: 0, grootte: 64, nummer: 2 },
      { positie: 64, grootte: 100, nummer: 3 },
      { positie: 164, grootte: 64, nummer: 4 },
    ]);
    expect(sporen(raster.rowOffsets, raster.startRow, raster.rowIndices).map((s) => s.nummer)).toEqual([0, 10, 11, 12]);
  });

  it("vindt de cel onder een punt en slaat verborgen rijen over", () => {
    expect(celOpPunt(raster, 5, 5)).toEqual({ row: 0, col: 2 });
    expect(celOpPunt(raster, 64, 20)).toEqual({ row: 10, col: 3 });
    expect(celOpPunt(raster, 200, 45)).toEqual({ row: 12, col: 4 });
    expect(celOpPunt(raster, 228, 10)).toBeNull();
    expect(celOpPunt(raster, 10, 70)).toBeNull();
    expect(celOpPunt(undefined, 1, 1)).toBeNull();
  });

  it("geeft het zichtbare deel van een bereik", () => {
    expect(bereikRechthoek(raster, { top: 10, bottom: 12, left: 3, right: 9 })).toEqual({ x: 64, y: 20, w: 164, h: 50 });
    expect(bereikRechthoek(raster, { top: 0, bottom: 0, left: 2, right: 2 })).toEqual({ x: 0, y: 0, w: 64, h: 20 });
    expect(bereikRechthoek(raster, { top: 3, bottom: 5, left: 2, right: 2 })).toBeNull();
    expect(bereikRechthoek(raster, { top: 10, bottom: 10, left: 7, right: 8 })).toBeNull();
  });
});
