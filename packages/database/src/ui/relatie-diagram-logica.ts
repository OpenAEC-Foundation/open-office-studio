/** Relatiediagram: plaatsing van de tabelblokken, lijneinden en kardinaliteit. Zonder React. */
import type { RelatieSchema, TabelSchema } from "../werkkopie/contract.ts";

export const BLOK_BREEDTE = 190;
export const KOP_HOOGTE = 28;
export const RIJ_HOOGTE = 20;
/** Ruimte tussen de blokken in het beginraster. */
export const TUSSENRUIMTE = 70;
/** Lengte van het rechte stukje waarmee een lijn het blok verlaat. */
export const UITLOOP = 18;

export interface Punt {
  x: number;
  y: number;
}
export type Posities = Record<string, Punt>;
export type Kant = "1" | "∞";

export const blokHoogte = (tabel: TabelSchema) => KOP_HOOGTE + Math.max(1, tabel.velden.length) * RIJ_HOOGTE + 6;

/**
 * Plaatst de tabellen in een raster van ongeveer vierkante vorm. Een bewaarde
 * positie blijft staan; alleen tabellen zonder positie krijgen hun rastervak.
 */
export function rasterPlaatsing(tabellen: TabelSchema[], bewaard: Posities = {}): Posities {
  const kolommen = Math.max(1, Math.ceil(Math.sqrt(tabellen.length)));
  const uit: Posities = {};
  let y = 0;
  for (let start = 0; start < tabellen.length; start += kolommen) {
    const rij = tabellen.slice(start, start + kolommen);
    rij.forEach((tabel, kolom) => {
      uit[tabel.naam] = bewaard[tabel.naam] ?? { x: kolom * (BLOK_BREEDTE + TUSSENRUIMTE), y };
    });
    y += Math.max(...rij.map(blokHoogte)) + TUSSENRUIMTE;
  }
  return uit;
}

/** Eén waarde per rij aan deze kant: het veld is de enige primaire sleutel of heeft een unieke index. */
function isUniek(tabel: TabelSchema | undefined, velden: string[]): boolean {
  if (!tabel || !velden.length) return false;
  const primair = tabel.velden.filter((v) => v.primair).map((v) => v.naam);
  if (primair.length === velden.length && primair.every((naam) => velden.includes(naam))) return true;
  return velden.length === 1 && tabel.velden.find((v) => v.naam === velden[0])?.index?.uniek === true;
}

/** Tekens aan de lijneinden: `van` bij de verwijzende tabel, `naar` bij de verwezen tabel. */
export function kardinaliteit(relatie: RelatieSchema, tabellen: TabelSchema[]): { van: Kant; naar: Kant } {
  const tabel = (naam: string) => tabellen.find((t) => t.naam === naam);
  return {
    van: isUniek(tabel(relatie.tabel), relatie.velden) ? "1" : "∞",
    // Met afgedwongen integriteit is het verwezen veld per definitie uniek.
    naar: relatie.integriteit || isUniek(tabel(relatie.naarTabel), relatie.naarVelden) ? "1" : "∞",
  };
}

/** Hoogte van het midden van een veldrij binnen het blok; een onbekend veld wijst naar de kop. */
function veldY(tabel: TabelSchema, veld: string | undefined): number {
  const i = tabel.velden.findIndex((v) => v.naam === veld);
  return i < 0 ? KOP_HOOGTE / 2 : KOP_HOOGTE + i * RIJ_HOOGTE + RIJ_HOOGTE / 2;
}

export interface Lijn {
  /** Eindpunt op de rand van het verwijzende blok en het punt na de uitloop. */
  van: Punt;
  vanUit: Punt;
  /** Eindpunt op de rand van het verwezen blok en het punt na de uitloop. */
  naar: Punt;
  naarUit: Punt;
}

/**
 * Lijn tussen de eerste velden van een relatie. De lijn verlaat elk blok aan de
 * zijde die naar het andere blok wijst; bij overlappende blokken (en bij een
 * relatie binnen één tabel) beide aan de rechterzijde.
 */
export function lijnEinden(relatie: RelatieSchema, tabellen: TabelSchema[], posities: Posities): Lijn | null {
  const vanTabel = tabellen.find((t) => t.naam === relatie.tabel);
  const naarTabel = tabellen.find((t) => t.naam === relatie.naarTabel);
  const a = posities[relatie.tabel];
  const b = posities[relatie.naarTabel];
  if (!vanTabel || !naarTabel || !a || !b) return null;
  // +1 = rechterzijde, -1 = linkerzijde.
  let vanZijde = 1;
  let naarZijde = 1;
  if (a.x + BLOK_BREEDTE <= b.x) naarZijde = -1;
  else if (b.x + BLOK_BREEDTE <= a.x) vanZijde = -1;
  const rand = (p: Punt, zijde: number, y: number): [Punt, Punt] => {
    const x = zijde > 0 ? p.x + BLOK_BREEDTE : p.x;
    return [
      { x, y },
      { x: x + zijde * UITLOOP, y },
    ];
  };
  const [van, vanUit] = rand(a, vanZijde, a.y + veldY(vanTabel, relatie.velden[0]));
  const [naar, naarUit] = rand(b, naarZijde, b.y + veldY(naarTabel, relatie.naarVelden[0]));
  return { van, vanUit, naar, naarUit };
}

/** Omvattend vlak van alle blokken, met marge; voor de export en voor "passend". */
export function omvang(tabellen: TabelSchema[], posities: Posities, marge = 30) {
  const blokken = tabellen.filter((t) => posities[t.naam]);
  if (!blokken.length) return { x: 0, y: 0, breedte: 2 * marge, hoogte: 2 * marge };
  const x0 = Math.min(...blokken.map((t) => posities[t.naam].x));
  const y0 = Math.min(...blokken.map((t) => posities[t.naam].y));
  const x1 = Math.max(...blokken.map((t) => posities[t.naam].x + BLOK_BREEDTE));
  const y1 = Math.max(...blokken.map((t) => posities[t.naam].y + blokHoogte(t)));
  return { x: x0 - marge, y: y0 - marge, breedte: x1 - x0 + 2 * marge, hoogte: y1 - y0 + 2 * marge };
}

/** Leest bewaarde posities; alles wat geen eindig puntenpaar is valt weg. */
export function leesPosities(tekst: string | null | undefined): Posities {
  const uit: Posities = {};
  try {
    const ruw: unknown = JSON.parse(tekst ?? "");
    if (!ruw || typeof ruw !== "object") return uit;
    for (const [naam, p] of Object.entries(ruw as Record<string, Partial<Punt> | null>)) {
      if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) uit[naam] = { x: p.x as number, y: p.y as number };
    }
  } catch {
    // Geen of beschadigde opslag: beginnen met het raster.
  }
  return uit;
}

/** Opslagsleutel per database: de inhoudssom van het origineel, anders de bestandsnaam. */
export const positieSleutel = (bron: { naam: string; sha256: string }) => `openaec-database-relatiediagram:${bron.sha256 || bron.naam}`;
