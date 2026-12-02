/**
 * Uitnodigingen per e-mail (#104): antwoorden op een ontvangen uitnodiging en
 * een afzegging voor de deelnemers. De agenda-inhoud gaat als bijlage mee, op
 * dezelfde manier als de uitnodiging zelf.
 */
import { schrijfIcs, type SchrijfOpties } from "./ics";
import type { Afspraak, Deelname } from "./model";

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
