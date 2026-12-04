import { verwijzingenIn } from "../lint/rekenblad-functies";
import {
  adres,
  kolomLetters,
  kolomNummer,
  MAX_KOLOMMEN,
  MAX_RIJEN,
  type Cel,
} from "../lint/rekenblad-logica";

/** De invoegplek blijft tijdens slepen gelijk aan die vóór de eerste klik. */
export function verwijzingsplek(tekst: string, begin: number, eind = begin) {
  if (!tekst.startsWith("=") || begin < 1 || eind < begin || eind > tekst.length) return null;
  let citaat: '"' | "'" | null = null;
  for (let i = 0; i < begin; i++) {
    const teken = tekst[i];
    if (citaat) {
      if (teken === citaat) {
        if (tekst[i + 1] === citaat) i++;
        else citaat = null;
      }
    } else if (teken === '"' || teken === "'") citaat = teken;
  }
  if (citaat) return null;
  if (begin === eind) {
    const bestaand = verwijzingenIn(tekst).find((r) => r.begin <= begin && begin <= r.eind);
    if (bestaand) return { begin: bestaand.begin, eind: bestaand.eind };
  }
  return { begin, eind };
}

export function plaatsFormuleBereik(tekst: string, plek: { begin: number; eind: number }, anker: Cel, focus: Cel) {
  const eerste = adres({ row: Math.min(anker.row, focus.row), col: Math.min(anker.col, focus.col) });
  const laatste = adres({ row: Math.max(anker.row, focus.row), col: Math.max(anker.col, focus.col) });
  const verwijzing = eerste === laatste ? eerste : `${eerste}:${laatste}`;
  return {
    tekst: tekst.slice(0, plek.begin) + verwijzing + tekst.slice(plek.eind),
    cursor: plek.begin + verwijzing.length,
  };
}

/**
 * Een verschuiving van cellen binnen één blad (#60): invoegen schuift vanaf
 * `start` `aantal` plaatsen van de oorsprong af, verwijderen haalt
 * `start`..`start + aantal - 1` weg en trekt de rest terug. Alleen de rijen
 * (bij kolommen) of kolommen (bij rijen) binnen `band` schuiven.
 */
export interface CelSchuif {
  blad: string;
  kolommen: boolean;
  band: { van: number; tot: number };
  start: number;
  aantal: number;
  invoegen: boolean;
}

const LOSSE_VERWIJZING =
  /^((?:'(?:[^']|'')+'|[\p{L}_][\p{L}\p{M}\p{N}_.]*)!)?(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})(?::(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7}))?$/u;

/** Nieuwe grenzen van een bereik langs de schuifas, of `null` als het verdwijnt. */
function schuifAs(lo: number, hi: number, s: CelSchuif): [number, number] | null {
  const max = s.kolommen ? MAX_KOLOMMEN : MAX_RIJEN;
  if (s.invoegen) {
    const na = (p: number) => (p >= s.start ? p + s.aantal : p);
    const [a, b] = [na(lo), na(hi)];
    return b >= max ? null : [a, b];
  }
  const eind = s.start + s.aantal - 1;
  const weg = (p: number) => p >= s.start && p <= eind;
  if (weg(lo) && weg(hi)) return null;
  const a = lo < s.start ? lo : weg(lo) ? s.start : lo - s.aantal;
  const b = hi < s.start ? hi : weg(hi) ? s.start - 1 : hi - s.aantal;
  return a > b ? null : [a, b];
}

/**
 * Past de verwijzingen in een formule aan na cellen invoegen of verwijderen
 * met schuiven. Een verwijzing schuift mee als ze helemaal binnen de band
 * ligt; een verwijzing die helemaal in verwijderde cellen lag, wordt #REF!.
 * `eigenBlad` is het blad van de cel waarin de formule staat.
 */
export function schuifVerwijzingen(formule: string, eigenBlad: string, s: CelSchuif): string {
  if (!formule.startsWith("=")) return formule;
  const doelBlad = s.blad.toLowerCase();
  let uit = "";
  let vanaf = 0;
  for (const v of verwijzingenIn(formule)) {
    if ((v.blad ?? eigenBlad).toLowerCase() !== doelBlad) continue;
    const m = LOSSE_VERWIJZING.exec(v.tekst);
    if (!m) continue;
    const c1 = kolomNummer(m[3]);
    const r1 = Number(m[5]) - 1;
    const c2 = m[7] ? kolomNummer(m[7]) : c1;
    const r2 = m[9] ? Number(m[9]) - 1 : r1;
    const [dwarsLo, dwarsHi] = s.kolommen
      ? [Math.min(r1, r2), Math.max(r1, r2)]
      : [Math.min(c1, c2), Math.max(c1, c2)];
    if (dwarsLo < s.band.van || dwarsHi > s.band.tot) continue;
    const [p1, p2] = s.kolommen ? [c1, c2] : [r1, r2];
    const nieuw = schuifAs(Math.min(p1, p2), Math.max(p1, p2), s);
    let tekst: string;
    if (!nieuw) tekst = "#REF!";
    else {
      const [q1, q2] = p1 <= p2 ? nieuw : [nieuw[1], nieuw[0]];
      if (q1 === p1 && q2 === p2) continue;
      const [n1, n2] = s.kolommen ? [[q1, r1], [q2, r2]] : [[c1, q1], [c2, q2]];
      const punt = ([c, r]: number[], ka: string, ra: string) => `${ka}${kolomLetters(c)}${ra}${r + 1}`;
      tekst = (m[1] ?? "") + punt(n1, m[2], m[4]) + (m[7] ? ":" + punt(n2, m[6], m[8]) : "");
    }
    uit += formule.slice(vanaf, v.begin) + tekst;
    vanaf = v.eind;
  }
  return vanaf ? uit + formule.slice(vanaf) : formule;
}

/**
 * De opmaak van het schuivende blok na de verschuiving (#60). `opmaak` is per
 * rij de huidige opmaak van een veld langs de schuifas: bij invoegen het
 * doelblok (bron plus `aantal` erachter), bij verwijderen de bron plus
 * `aantal` cellen erachter die inschuiven. Bij invoegen houden de ingevoegde
 * cellen de opmaak die er al stond en schuift de rest mee. Het resultaat is
 * `aantal` korter dan het veld bij verwijderen en even lang bij invoegen.
 */
export function schuifOpmaak<T>(opmaak: T[][], kolommen: boolean, aantal: number, invoegen: boolean): T[][] {
  const lijn = <U>(l: U[]) =>
    invoegen ? [...l.slice(0, aantal), ...l.slice(0, Math.max(0, l.length - aantal))] : l.slice(aantal);
  return kolommen ? opmaak.map(lijn) : lijn(opmaak);
}
