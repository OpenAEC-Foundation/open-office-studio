/**
 * Gesplitste weergave (#60): een tweede venster op hetzelfde blad, onder of
 * rechts van het raster. Hier staan de stand per document en de rekenregels;
 * het venster zelf staat in SplitsVenster.tsx en het bewaren in het bestand
 * in splitsingBestand.ts.
 */
import type { CellRange, GridMeta } from "@betteroffice/xlsx";

/** Onder: het tweede venster onder het raster; rechts: ernaast. */
export type SplitsRichting = "onder" | "rechts";

export interface SplitsStand {
  aan: boolean;
  richting: SplitsRichting;
  /** Hoogte van het onderste venster in schermpixels, met greep en kolomkoppen. */
  hoogte: number;
  /** Breedte van het rechter venster in schermpixels, met greep en rijkoppen. */
  breedte: number;
  /**
   * Uit het bestand: de grootte van het eerste venster (boven of links) in
   * pixels. Het venster rekent dit bij de eerste meting om naar zijn eigen
   * grootte en wist het dan.
   */
  eersteUitBestand?: number;
}

export const SPLITS_MIN = 90;
const UIT: SplitsStand = { aan: false, richting: "onder", hoogte: 240, breedte: 320 };

// Onthouden per document zolang de app open is; bij opslaan gaat de stand als
// splitsing van het actieve blad het bestand in.
const standen = new Map<string, SplitsStand>();
const ruimtes = new Map<string, number>();
const luisteraars = new Set<() => void>();

export function vergeetSplitsing(sleutel: string) {
  standen.delete(sleutel);
  ruimtes.delete(sleutel);
}

export function splitsStand(sleutel: string): SplitsStand {
  return standen.get(sleutel) ?? UIT;
}

export function zetSplitsing(sleutel: string, deel: Partial<SplitsStand>) {
  standen.set(sleutel, { ...splitsStand(sleutel), ...deel });
  luisteraars.forEach((l) => l());
}

/** De grootte van het tweede venster langs de splitsas. */
export const tweedeGrootte = (s: SplitsStand) => (s.richting === "rechts" ? s.breedte : s.hoogte);

/** De gemeten ruimte van beide vensters samen langs de splitsas; het venster meldt die. */
export function meetRuimte(sleutel: string, ruimte: number) {
  ruimtes.set(sleutel, ruimte);
}

/**
 * De grootte van het eerste venster (boven of links) in pixels, om in het
 * bestand te bewaren; null als de splitsing uit staat.
 */
export function eersteGrootte(sleutel: string): number | null {
  const s = splitsStand(sleutel);
  if (!s.aan) return null;
  if (s.eersteUitBestand !== undefined) return s.eersteUitBestand;
  const ruimte = ruimtes.get(sleutel);
  return Math.max(SPLITS_MIN, Math.round(ruimte !== undefined ? ruimte - tweedeGrootte(s) : tweedeGrootte(s)));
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
