/**
 * Ongedaan maken en opnieuw uitvoeren voor het gegevensraster van één tabel.
 * Zuivere logica: de stapel, het omgekeerde van elke bewerking en het
 * uitvoeren via dezelfde aanroepen als het raster zelf (wijzig, voegToe,
 * verwijder). Geen React, geen werkkopie.
 */
import type { Waarde } from "../werkkopie/contract.ts";

export type Waarden = Record<string, Waarde>;

/** Eén uitgevoerde bewerking op een rij, met wat nodig is om haar om te keren. */
export type Actie =
  | { soort: "wijzig"; rowid: number; voor: Waarden; na: Waarden }
  | { soort: "voegToe"; rowid: number; waarden: Waarden }
  | { soort: "verwijder"; rowid: number; waarden: Waarden };

/** Wat de gebruiker als één bewerking ziet (één cel, één rij of één keer plakken). */
export type Stap = Actie[];

export interface Stapel {
  /** Uitgevoerde stappen, de laatste achteraan. */
  ongedaan: Stap[];
  /** Ongedaan gemaakte stappen, de eerstvolgende achteraan. */
  opnieuw: Stap[];
}

export type Richting = "ongedaan" | "opnieuw";

export const LEGE_STAPEL: Stapel = { ongedaan: [], opnieuw: [] };
/** Meer stappen worden niet onthouden; de oudste vervalt. */
export const MAX_STAPPEN = 100;

/** Legt een zojuist uitgevoerde stap vast; wat opnieuw kon, vervalt. */
export function legVast(stapel: Stapel, stap: Stap, max = MAX_STAPPEN): Stapel {
  if (!stap.length) return stapel;
  return { ongedaan: [...stapel.ongedaan, stap].slice(-max), opnieuw: [] };
}

export function omgekeerde(actie: Actie): Actie {
  switch (actie.soort) {
    case "wijzig":
      return { soort: "wijzig", rowid: actie.rowid, voor: actie.na, na: actie.voor };
    case "voegToe":
      return { soort: "verwijder", rowid: actie.rowid, waarden: actie.waarden };
    case "verwijder":
      return { soort: "voegToe", rowid: actie.rowid, waarden: actie.waarden };
  }
}

/** Het omgekeerde van een stap: elke bewerking omgekeerd, in omgekeerde volgorde. */
export function omgekeerdeStap(stap: Stap): Stap {
  return stap.map(omgekeerde).reverse();
}

/** De stap die nu uitgevoerd moet worden om ongedaan te maken of opnieuw te doen; null als er niets is. */
export function volgende(stapel: Stapel, richting: Richting): Stap | null {
  const stap = stapel[richting].at(-1);
  if (!stap) return null;
  return richting === "ongedaan" ? omgekeerdeStap(stap) : stap;
}

function hernummer(stap: Stap, nummers: ReadonlyMap<number, number>): Stap {
  return nummers.size ? stap.map((a) => ({ ...a, rowid: nummers.get(a.rowid) ?? a.rowid })) : stap;
}

/**
 * Na het uitvoeren van `volgende`: de stap verhuist naar de andere kant.
 * Een teruggezette rij kan een andere rowid hebben gekregen (`nummers`: oud
 * → nieuw); de stap zelf en de stappen die er nog onder liggen verwijzen
 * daarna naar de nieuwe rowid.
 */
export function rondAf(stapel: Stapel, richting: Richting, nummers: ReadonlyMap<number, number> = new Map()): Stapel {
  const andere: Richting = richting === "ongedaan" ? "opnieuw" : "ongedaan";
  const stap = stapel[richting].at(-1);
  if (!stap) return stapel;
  const rest = stapel[richting].slice(0, -1).map((s) => hernummer(s, nummers));
  return { ...stapel, [richting]: rest, [andere]: [...stapel[andere], hernummer(stap, nummers)] };
}

/** Na een mislukte poging: de bovenste stap vervalt, zodat de rest bereikbaar blijft. */
export function laatVallen(stapel: Stapel, richting: Richting): Stapel {
  return { ...stapel, [richting]: stapel[richting].slice(0, -1) };
}

/** De aanroepen van de werkkopie voor één tabel. */
export interface Doel {
  wijzig(rowid: number, waarden: Waarden): Promise<void>;
  /** Geeft de rowid van de nieuwe rij. */
  voegToe(waarden: Waarden): Promise<number>;
  verwijder(rowid: number): Promise<void>;
}

/**
 * Voert een stap uit. Geeft terug welke rijen een andere rowid kregen
 * (oud → nieuw), voor `rondAf`.
 */
export async function voerUit(stap: Stap, doel: Doel): Promise<Map<number, number>> {
  const nummers = new Map<number, number>();
  for (const actie of stap) {
    const rowid = nummers.get(actie.rowid) ?? actie.rowid;
    if (actie.soort === "wijzig") await doel.wijzig(rowid, actie.na);
    else if (actie.soort === "verwijder") await doel.verwijder(rowid);
    else {
      const nieuw = await doel.voegToe(actie.waarden);
      if (nieuw !== actie.rowid) nummers.set(actie.rowid, nieuw);
    }
  }
  return nummers;
}

/** Verandert zodra het ontwerp van de tabel verandert; de stapel is dan niet meer geldig. */
export function ontwerpSleutel(schema: { naam: string; velden: { naam: string; soort: string }[] }): string {
  return JSON.stringify([schema.naam, schema.velden.map((v) => [v.naam, v.soort])]);
}
