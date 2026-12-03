/**
 * Gesplitste weergave (#60): een tweede venster op hetzelfde blad, onder het
 * raster. Hier staan de stand per document en de rekenregels; het venster zelf
 * staat in SplitsVenster.tsx.
 */
import type { CellRange, GridMeta } from "@betteroffice/xlsx";

export interface SplitsStand {
  aan: boolean;
  /** Hoogte van het onderste venster in schermpixels, met greep en kolomkoppen. */
  hoogte: number;
}

export const SPLITS_MIN = 90;
const UIT: SplitsStand = { aan: false, hoogte: 240 };

// Onthouden per document zolang de app open is; niets hiervan gaat het bestand in.
const standen = new Map<string, SplitsStand>();
const luisteraars = new Set<() => void>();

export function splitsStand(sleutel: string): SplitsStand {
  return standen.get(sleutel) ?? UIT;
}

export function zetSplitsing(sleutel: string, deel: Partial<SplitsStand>) {
  standen.set(sleutel, { ...splitsStand(sleutel), ...deel });
  luisteraars.forEach((l) => l());
}

export function volgSplitsing(luisteraar: () => void): () => void {
  luisteraars.add(luisteraar);
  return () => {
    luisteraars.delete(luisteraar);
  };
}

/** Beide vensters houden minstens SPLITS_MIN over; `ruimte` is de hoogte van de twee samen. */
export function begrensHoogte(hoogte: number, ruimte: number): number {
  const hoogste = Math.max(SPLITS_MIN, ruimte - SPLITS_MIN);
  return Math.round(Math.min(Math.max(hoogte, SPLITS_MIN), hoogste));
}

export interface Spoor {
  positie: number;
  grootte: number;
  nummer: number;
}

/** De getekende rijen of kolommen: plek in het venster en nummer op het blad. */
export function sporen(offsets: number[], start: number, indices?: number[]): Spoor[] {
  return offsets.slice(0, -1).map((positie, i) => ({
    positie,
    grootte: offsets[i + 1] - positie,
    nummer: indices?.[i] ?? start + i,
  }));
}

/** De cel onder een punt van het venster (ongezoomde pixels), of null buiten het raster. */
export function celOpPunt(
  raster: GridMeta | undefined,
  x: number,
  y: number,
): { row: number; col: number } | null {
  if (!raster) return null;
  const raak = (lijst: Spoor[], p: number) =>
    lijst.find((s) => s.grootte > 0 && p >= s.positie && p < s.positie + s.grootte);
  const kolom = raak(sporen(raster.colOffsets, raster.startCol, raster.colIndices), x);
  const rij = raak(sporen(raster.rowOffsets, raster.startRow, raster.rowIndices), y);
  return kolom && rij ? { row: rij.nummer, col: kolom.nummer } : null;
}

/** Het zichtbare deel van een bereik in het venster, of null als er niets van te zien is. */
export function bereikRechthoek(
  raster: GridMeta | undefined,
  bereik: CellRange,
): { x: number; y: number; w: number; h: number } | null {
  if (!raster) return null;
  const strook = (lijst: Spoor[], van: number, tot: number) => {
    const binnen = lijst.filter((s) => s.nummer >= van && s.nummer <= tot);
    if (!binnen.length) return null;
    const begin = Math.min(...binnen.map((s) => s.positie));
    const eind = Math.max(...binnen.map((s) => s.positie + s.grootte));
    return { begin, lengte: eind - begin };
  };
  const k = strook(sporen(raster.colOffsets, raster.startCol, raster.colIndices), bereik.left, bereik.right);
  const r = strook(sporen(raster.rowOffsets, raster.startRow, raster.rowIndices), bereik.top, bereik.bottom);
  return k && r ? { x: k.begin, y: r.begin, w: k.lengte, h: r.lengte } : null;
}
