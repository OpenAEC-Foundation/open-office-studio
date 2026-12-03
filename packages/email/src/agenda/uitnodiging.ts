/**
 * Uitnodigingen per e-mail (#104): antwoorden op een ontvangen uitnodiging en
 * een afzegging voor de deelnemers. De agenda-inhoud gaat als bijlage mee, op
 * dezelfde manier als de uitnodiging zelf.
 */
import { leesEigenschappen } from "./eigenschappen";
import { schrijfIcs, type SchrijfOpties } from "./ics";
import { leesTijd, voorkomens, type Afspraak, type Deelname, type Voorkomen } from "./model";

export interface Agendabijlage {
  bestandsnaam: string;
  inhoudstype: string;
  bytes: Uint8Array;
}

function bijlage(naam: string, methode: "REPLY" | "CANCEL", ics: string): Agendabijlage {
  return { bestandsnaam: naam, inhoudstype: `text/calendar; method=${methode}; charset=utf-8`, bytes: new TextEncoder().encode(ics) };
}

/** Het adres waaronder de ontvanger is uitgenodigd: het eerste eigen adres op de deelnemerslijst, anders het eerste eigen adres. */
export function eigenDeelnemer(afspraak: Afspraak, eigen: string[]): string | undefined {
  const klein = eigen.map((e) => e.toLowerCase());
  return afspraak.deelnemers?.find((d) => klein.includes(d.toLowerCase())) ?? eigen[0];
}

/** Staat een van de eigen adressen op de deelnemerslijst? Zo niet, dan is de uitnodiging doorgestuurd of alleen ter informatie. */
export function opDeelnemerslijst(afspraak: Afspraak, eigen: string[]): boolean {
  const klein = eigen.map((e) => e.toLowerCase());
  return !!afspraak.deelnemers?.some((d) => klein.includes(d.toLowerCase()));
}

/**
 * Met hoeveel eigen afspraken de uitnodiging botst (0 = vrij). Niet mee tellen:
 * taken, afspraken die de tijd vrij laten, de uitnodiging zelf als ze al in de
 * agenda staat, en hele dagen tegenover een uitnodiging met een tijd. Van een
 * reeks telt alleen de eerste keer van de uitnodiging.
 */
export function conflicten(uitnodiging: Afspraak, eigen: Afspraak[]): number {
  const begin = leesTijd(uitnodiging.begin);
  const eind = leesTijd(uitnodiging.eind);
  if (Number.isNaN(begin.getTime())) return 0;
  const uid = uitnodiging.id.split("#")[0];
  const mee = eigen.filter((a) => !a.taak && a.id.split("#")[0] !== uid && (uitnodiging.heleDag || !a.heleDag) && !leesEigenschappen(a).vrij);
  return new Set(voorkomens(mee, begin, eind > begin ? eind : new Date(begin.getTime() + 60_000)).map((v) => v.afspraak.id)).size;
}

/** Zijn tijd of plaats veranderd? Dan kunnen de deelnemers een bijgewerkte uitnodiging krijgen. */
export function tijdOfPlaatsGewijzigd(oud: Afspraak, nieuw: Afspraak): boolean {
  return oud.begin !== nieuw.begin || oud.eind !== nieuw.eind || oud.heleDag !== nieuw.heleDag || (oud.locatie ?? "") !== (nieuw.locatie ?? "");
}

/** Een afspraak als één keer, voor functies die een keer uit het raster verwachten. */
export function alsKeer(afspraak: Afspraak): Voorkomen {
  return { afspraak, begin: leesTijd(afspraak.begin), eind: leesTijd(afspraak.eind), sleutel: afspraak.begin };
}

/** Is de gebruiker de organisator? Een afspraak zonder organisator is van de gebruiker zelf. */
export function isOrganisator(afspraak: Afspraak, eigen: string | undefined): boolean {
  return !afspraak.organisator || (!!eigen && afspraak.organisator.toLowerCase() === eigen.toLowerCase());
}

/** De afspraak met het eigen antwoord erop, voor in de agenda. */
export function metAntwoord(afspraak: Afspraak, adres: string, status: Deelname): Afspraak {
  return { ...afspraak, deelnemerstatus: { ...afspraak.deelnemerstatus, [adres.toLowerCase()]: status } };
}

/** Antwoord aan de organisator (METHOD:REPLY) met alleen de eigen deelname. */
export function antwoordBijlage(afspraak: Afspraak, adres: string, status: Deelname, opties: SchrijfOpties = {}): Agendabijlage {
  const eigen: Afspraak = { ...afspraak, deelnemers: [adres], deelnemerstatus: { [adres.toLowerCase()]: status } };
  return bijlage("antwoord.ics", "REPLY", schrijfIcs([eigen], { ...opties, methode: "REPLY" }));
}

/** Afzegging voor de deelnemers (METHOD:CANCEL). */
export function afzegBijlage(afspraak: Afspraak, organisator: string | undefined, opties: SchrijfOpties = {}): Agendabijlage {
  const a: Afspraak = { ...afspraak, organisator: afspraak.organisator ?? organisator };
  return bijlage("afzegging.ics", "CANCEL", schrijfIcs([a], { ...opties, methode: "CANCEL" }));
}
