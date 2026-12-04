/**
 * Themakleuren die via de lintopdrachten als vaste kleur in een dia landen
 * (#78). De engine neemt daar alleen een hexwaarde aan; daarom onthouden we
 * welke waarde als welke themakleur is gekozen en zetten we die bij een
 * themawissel om naar de nieuwe waarde van dezelfde themakleur.
 */
import { attrTekst, leesXml, vervang, zoekAlle } from "../grafieken/xml";
import { KLEUREN } from "./ontwerp";

export type ThemaKleurNaam = (typeof KLEUREN)[number];
export interface Themakeuze {
  naam: ThemaKleurNaam;
  /** `#rrggbb` in kleine letters. */
  kleur: string;
}

const MAX = 60;
const keuzes = new WeakMap<object, Themakeuze[]>();
const geldig = (k: Themakeuze) =>
  (KLEUREN as readonly string[]).includes(k.naam) &&
  /^#[0-9a-f]{6}$/i.test(k.kleur);

/** Voeg keuzes samen: geen dubbele, de nieuwste achteraan, hooguit {@link MAX}. */
export function voegKeuzesSamen(
  oud: readonly Themakeuze[],
  nieuw: readonly Themakeuze[],
) {
  const lijst: Themakeuze[] = [];
  for (const k of [...oud, ...nieuw]) {
    if (!geldig(k)) continue;
    const kleur = k.kleur.toLowerCase(),
      i = lijst.findIndex((l) => l.naam === k.naam && l.kleur === kleur);
    if (i >= 0) lijst.splice(i, 1);
    lijst.push({ naam: k.naam, kleur });
  }
  return lijst.slice(-MAX);
}

/** Onthoud dat in het document van `sleutel` `kleur` als themakleur `naam` is gekozen. */
export function onthoudThemakeuze(sleutel: object, keuze: Themakeuze) {
  keuzes.set(sleutel, voegKeuzesSamen(keuzes.get(sleutel) ?? [], [keuze]));
}
export const themakeuzes = (sleutel: object): Themakeuze[] =>
  keuzes.get(sleutel) ?? [];
export function zetThemakeuzes(sleutel: object, lijst: readonly Themakeuze[]) {
  keuzes.set(sleutel, voegKeuzesSamen([], lijst));
}

/**
 * Zet in `xml` elke vaste kleur die als themakleur gekozen was om naar de
 * waarde van die themakleur in `kleuren` (volgorde van {@link KLEUREN}).
 * Kleurbewerkingen binnen het element (zoals helderheid) blijven staan.
 */
export function zetThemakeuzesOm(
  xml: string,
  lijst: readonly Themakeuze[],
  kleuren: readonly string[],
) {
  if (!lijst.length) return xml;
  const naar = new Map<string, string>();
  for (const k of lijst) {
    const nieuw = kleuren[KLEUREN.indexOf(k.naam)];
    const oud = k.kleur.slice(1).toUpperCase();
    if (nieuw && /^#[0-9a-f]{6}$/i.test(nieuw) && !naar.has(oud))
      naar.set(oud, nieuw.slice(1).toUpperCase());
  }
  const wijzigingen = zoekAlle(leesXml(xml), "srgbClr").flatMap((e) => {
    const waarde = naar.get((e.attrs.val ?? "").toUpperCase());
    return waarde && waarde !== e.attrs.val
      ? [
          {
            start: e.start,
            eind: e.inhoudStart,
            tekst: `<${e.naam}${attrTekst({ ...e.attrs, val: waarde })}${e.leeg ? "/>" : ">"}`,
          },
        ]
      : [];
  });
  return wijzigingen.length ? vervang(xml, wijzigingen) : xml;
}

/** De keuzes na een themawissel: de oude blijven gelden voor dia's buiten de selectie. */
export function keuzesNaThema(
  lijst: readonly Themakeuze[],
  kleuren: readonly string[],
) {
  return voegKeuzesSamen(
    lijst,
    lijst.flatMap((k) => {
      const kleur = kleuren[KLEUREN.indexOf(k.naam)];
      return kleur ? [{ naam: k.naam, kleur: kleur.toLowerCase() }] : [];
    }),
  );
}
