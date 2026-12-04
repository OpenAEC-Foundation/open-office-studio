/**
 * Rekenwerk voor het zijpaneel en de bestandsacties van de agenda: de soorten
 * agenda's met hun kopjes (#99), zoeken (#99), kiezen wat er geëxporteerd wordt
 * (#100), een reeks vanaf één keer verslepen (#96), privé als bezet voor
 * anderen (#97) en afzeggingen voor één keer of één deelnemer (#104).
 */
import { leesEigenschappen, zonderPriveDetails } from "./eigenschappen";
import { begintijdTekst, kapReeksAf, leesTijd, nieuwId, plusDagen, voorkomens, type Afspraak, type Herhaling, type Voorkomen } from "./model";
import { kalenderVan, type Kalender } from "./opslag";

export type Kalendersoort = "lokaal" | "abonnement" | "server";

/** Een agenda met een adres is een abonnement, een met een verzameling staat op een server. */
export function kalendersoort(k: Kalender & { adres?: string }): Kalendersoort {
  return k.adres ? "abonnement" : k.caldav ? "server" : "lokaal";
}

/** Toont of verbergt alle agenda's van één soort; de andere blijven zoals ze zijn. */
export function metZichtbaarheid<T extends Kalender & { adres?: string }>(kalenders: T[], soort: Kalendersoort, zichtbaar: boolean): T[] {
  return kalenders.map((k) => (kalendersoort(k) === soort && !k.verborgen !== zichtbaar ? { ...k, verborgen: zichtbaar ? undefined : true } : k));
}

/** De afspraken waarin alle woorden van de zoektekst voorkomen: in titel, locatie of beschrijving. */
export function zoekAfspraken(afspraken: Afspraak[], zoek: string): Afspraak[] {
  const woorden = zoek.toLowerCase().split(/\s+/).filter(Boolean);
  if (!woorden.length) return afspraken;
  return afspraken.filter((a) => {
    const tekst = `${a.titel}\n${a.locatie ?? ""}\n${a.notitie ?? ""}`.toLowerCase();
    return woorden.every((w) => tekst.includes(w));
  });
}

/**
 * Per gevonden afspraak één keer om naartoe te springen: de eerstvolgende vanaf
 * `rond`, anders de laatste ervoor. Komende keren staan bovenaan, daarna de
 * voorbije, de recentste eerst.
 */
export function zoekresultaten(gevonden: Afspraak[], rond: Date, max = 30): Voorkomen[] {
  const komend: Voorkomen[] = [];
  const voorbij: Voorkomen[] = [];
  for (const a of gevonden) {
    const straks = voorkomens([a], rond, plusDagen(rond, 731)).sort((x, y) => x.begin.getTime() - y.begin.getTime())[0];
    if (straks) {
      komend.push(straks);
      continue;
    }
    const eerder = voorkomens([a], plusDagen(rond, -731), rond).sort((x, y) => y.begin.getTime() - x.begin.getTime())[0];
    if (eerder) voorbij.push(eerder);
  }
  komend.sort((x, y) => x.begin.getTime() - y.begin.getTime());
  voorbij.sort((x, y) => y.begin.getTime() - x.begin.getTime());
  return [...komend, ...voorbij].slice(0, max);
}

export type Exportkeuze = { soort: "alles" } | { soort: "kalender"; id: string } | { soort: "afspraak"; id: string };

/** Wat er in het bestand komt: alles, één agenda, of één afspraak met de keren die eruit zijn losgemaakt. */
export function exportLijst(afspraken: Afspraak[], kalenders: Kalender[], keuze: Exportkeuze): Afspraak[] {
  if (keuze.soort === "kalender") return afspraken.filter((a) => kalenderVan(a, kalenders).id === keuze.id);
  if (keuze.soort === "afspraak") {
    const uid = keuze.id.split("#")[0];
    return afspraken.filter((a) => a.id.split("#")[0] === uid);
  }
  return afspraken;
}

/** De regel voor het vervolg van een reeks dat `dagen` weekdagen opschuift en al `geweest` keren achter zich heeft. */
function vervolgregel(regel: Herhaling, geweest: number, begin: Date, dagen: number): Herhaling {
  const uit: Herhaling = { ...regel };
  if (uit.aantal !== undefined) uit.aantal = Math.max(1, uit.aantal - geweest);
  if (dagen && uit.dagen) uit.dagen = [...new Set(uit.dagen.map((d) => (d + dagen + 7) % 7))].sort((a, b) => a - b);
  if (dagen && uit.ndeWeekdag) uit.ndeWeekdag = { nde: uit.ndeWeekdag.nde < 0 ? -1 : Math.ceil(begin.getDate() / 7), dag: begin.getDay() };
  return uit;
}

/**
 * Deze en volgende keren verslepen (#96): de reeks stopt de dag vóór deze keer en
 * er begint een nieuwe reeks op de nieuwe tijd. Null als dit de eerste keer van de
 * reeks is: dan valt er niets af te kappen en verschuift de hele reeks.
 */
export function verplaatsVanaf(
  lijst: Afspraak[],
  v: Voorkomen,
  tijden: Pick<Afspraak, "heleDag" | "begin" | "eind" | "gewijzigd">,
  id: string = nieuwId(),
): { lijst: Afspraak[]; nieuw: Afspraak } | null {
  const oud = kapReeksAf(v.afspraak, v.begin);
  if (!oud || !v.afspraak.herhaling) return null;
  // Uitzonderingen tellen mee in het aantal keren van een reeks.
  const geweest = voorkomens([{ ...v.afspraak, uitzonderingen: undefined }], leesTijd(v.afspraak.begin), v.begin).filter((k) => k.begin < v.begin).length;
  const begin = leesTijd(tijden.begin);
  const nieuw: Afspraak = {
    ...v.afspraak,
    ...tijden,
    id,
    herhaling: vervolgregel(v.afspraak.herhaling, geweest, begin, begin.getDay() - v.begin.getDay()),
    // Uitzonderingen horen bij de oude tijden.
    uitzonderingen: undefined,
  };
  return { lijst: [...lijst.map((a) => (a.id === v.afspraak.id ? { ...oud, gewijzigd: tijden.gewijzigd } : a)), nieuw], nieuw };
}

/**
 * Een privé-afspraak zoals anderen haar krijgen (#97): alleen dat de tijd bezet
 * is, met `bezet` als titel en zonder locatie en omschrijving. Een afspraak die
 * niet privé is, komt ongewijzigd terug.
 */
export function alsBezet(afspraak: Afspraak, bezet: string): Afspraak {
  if (!leesEigenschappen(afspraak).prive) return afspraak;
  return { ...zonderPriveDetails(afspraak), titel: bezet };
}

/**
 * Een privé-afspraak van iemand anders (uit een gedeelde agenda of abonnement)
 * toont alleen dat de tijd bezet is (#103): geen titel, plaats, omschrijving,
 * organisator of deelnemers. Eigen afspraken blijven zoals ze zijn.
 */
export function bezetVanAnderen(afspraak: Afspraak, bezet: string): Afspraak {
  if (!afspraak.alleenLezen || !leesEigenschappen(afspraak).prive) return afspraak;
  const { organisator: _o, deelnemers: _d, deelnemerstatus: _s, ...rest } = alsBezet(afspraak, bezet);
  return rest;
}

/** Eén keer uit een reeks als losse afspraak met RECURRENCE-ID, voor een afzegging van alleen die keer (#104). */
export function losseKeer(v: Voorkomen): Afspraak {
  const uid = v.afspraak.id.split("#")[0];
  return { ...v.afspraak, id: `${uid}#${v.sleutel}`, begin: v.sleutel, eind: begintijdTekst(v.eind, v.afspraak.heleDag), herhaling: undefined, uitzonderingen: undefined };
}

/** De deelnemers die er bij een wijziging af zijn gehaald (hoofdletters tellen niet). */
export function weggehaaldeDeelnemers(oud: Afspraak, nieuw: Afspraak): string[] {
  const blijft = new Set((nieuw.deelnemers ?? []).map((d) => d.toLowerCase()));
  return (oud.deelnemers ?? []).filter((d) => !blijft.has(d.toLowerCase()));
}
