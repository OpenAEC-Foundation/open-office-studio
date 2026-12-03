/**
 * Agenda: afspraken, herhalingen en datumrekenwerk.
 *
 * Tijden staan als lokale wandklok-tekst ("2026-12-03T10:00"); een afspraak
 * voor de hele dag als datum ("2026-12-03"). Het einde is exclusief: een
 * afspraak van één hele dag op 3 december eindigt op "2026-12-04".
 */

export type Frequentie = "dag" | "week" | "maand" | "jaar";

/**
 * Delen van een regel uit een bestand die de agenda uitrekent, maar die het
 * afspraakvenster niet kan instellen (#98).
 */
export interface Regeldelen {
  /** BYMONTH: alleen in deze maanden (1 = januari). */
  maanden?: number[];
  /** BYMONTHDAY: dagen van de maand; negatief telt vanaf het einde (-1 = laatste dag). */
  maanddagen?: number[];
  /** BYDAY zonder rangnummer bij een maand- of jaarregel: al deze weekdagen, 0 = zondag. */
  weekdagen?: number[];
  /** BYSETPOS: welke van de dagen binnen de maand of het jaar; negatief telt vanaf het einde. */
  positie?: number[];
  /** BYYEARDAY: dagen van het jaar; negatief telt vanaf het einde. */
  jaardagen?: number[];
}

export interface Herhaling {
  freq: Frequentie;
  /** Elke n dagen, weken, maanden of jaren (minimaal 1). */
  interval: number;
  /** Aantal keren in totaal (inclusief de eerste). */
  aantal?: number;
  /** Laatste dag waarop de reeks nog voorkomt ("2027-03-31"). */
  tot?: string;
  /** Bij een wekelijkse reeks: weekdagen, 0 = zondag … 6 = zaterdag. */
  dagen?: number[];
  /** Bij een maandelijkse reeks (of een jaarlijkse met `delen.maanden`): de n-de weekdag (nde -1 = laatste), zoals "tweede dinsdag". */
  ndeWeekdag?: { nde: number; dag: number };
  /**
   * Een RRULE uit een bestand die het afspraakvenster niet kan instellen. Zonder
   * `delen` kan de agenda haar ook niet uitrekenen: ze gaat dan ongewijzigd terug
   * bij het schrijven en de weergave toont alleen de eerste keer.
   */
  bronregel?: string;
  /** De delen van `bronregel` die de agenda wel uitrekent (#98). */
  delen?: Regeldelen;
  /** Onbekende delen van de regel (zoals WKST of X-…), ongewijzigd terug te schrijven. */
  rest?: string[];
}

/** Antwoord van een deelnemer op een uitnodiging (PARTSTAT). */
export type Deelname = "ACCEPTED" | "TENTATIVE" | "DECLINED";

export interface Afspraak {
  /** UID; blijft gelijk bij een herhaalde import van dezelfde uitnodiging. */
  id: string;
  titel: string;
  locatie?: string;
  notitie?: string;
  heleDag: boolean;
  begin: string;
  eind: string;
  herhaling?: Herhaling;
  /** Begintijden (zelfde vorm als `begin`) van overgeslagen keren. */
  uitzonderingen?: string[];
  organisator?: string;
  deelnemers?: string[];
  /** Antwoord per deelnemer (adres in kleine letters); zonder vermelding nog niet beantwoord. */
  deelnemerstatus?: Record<string, Deelname>;
  /** Laatste wijziging (ISO 8601, UTC). */
  gewijzigd: string;
  /** Tijdzone uit de bron (TZID), alleen ter informatie; tijden staan al in lokale tijd. */
  tijdzone?: string;
  /** Het VTIMEZONE-blok uit de bron bij deze afspraak; gaat ongewijzigd terug bij het schrijven. */
  zoneblok?: string[];
  /** Onbekende iCalendar-regels van de VEVENT, ongewijzigd terug te schrijven. */
  extra?: string[];
  /** De lokale agenda waarin de afspraak staat (#99); ontbreekt = de eerste. Gaat niet mee in een .ics-bestand. */
  kalender?: string;
  /** Uit een agenda op abonnement (#102): te bekijken, niet te wijzigen. Gaat niet mee in een .ics-bestand. */
  alleenLezen?: boolean;
  /** Uit een agenda op een server (#103): waar de afspraak daar staat en de versie (ETag) die hier bekend is. Gaat niet mee in een .ics-bestand. */
  bron?: { href: string; etag?: string };
  /** Een taak in plaats van een afspraak (#96, #97): `begin` is de einddatum en is leeg zonder datum. */
  taak?: boolean;
  /** Wanneer de taak is afgerond (ISO 8601, UTC); ontbreekt zolang ze open staat. */
  afgerond?: string;
}

export interface Voorkomen {
  afspraak: Afspraak;
  begin: Date;
  eind: Date;
  /** Begintijd van deze keer in de vorm van `afspraak.begin`. */
  sleutel: string;
}

const twee = (n: number) => String(n).padStart(2, "0");

/** "2026-12-03" of "2026-12-03T10:00" → lokale Date. */
export function leesTijd(tekst: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(tekst);
  if (!m) return new Date(NaN);
  return new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0);
}

export function datumTekst(d: Date): string {
  return `${d.getFullYear()}-${twee(d.getMonth() + 1)}-${twee(d.getDate())}`;
}

export function tijdTekst(d: Date): string {
  return `${datumTekst(d)}T${twee(d.getHours())}:${twee(d.getMinutes())}`;
}

export function begintijdTekst(d: Date, heleDag: boolean) {
  return heleDag ? datumTekst(d) : tijdTekst(d);
}

export function beginVanDag(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * Splitst een reeks bij een keer: de oude reeks stopt de dag ervoor. Geeft null
 * als de keer de eerste van de reeks is; dan gaat het om de hele reeks.
 */
export function kapReeksAf(reeks: Afspraak, keerBegin: Date): Afspraak | null {
  if (!reeks.herhaling || beginVanDag(keerBegin).getTime() <= beginVanDag(leesTijd(reeks.begin)).getTime()) return null;
  const { aantal: _aantal, ...regel } = reeks.herhaling;
  return { ...reeks, herhaling: { ...regel, tot: datumTekst(plusDagen(keerBegin, -1)) } };
}

export function plusDagen(d: Date, n: number) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());
}

/** Een hele dag die op het tijdraster valt: één uur vanaf de valtijd, binnen dezelfde dag. */
export function uurOpRaster(tijd: Date): { begin: Date; eind: Date } {
  const laatste = new Date(tijd.getFullYear(), tijd.getMonth(), tijd.getDate(), 23);
  const begin = tijd > laatste ? laatste : tijd;
  return { begin, eind: new Date(begin.getTime() + 3_600_000) };
}

/** Een afspraak met tijd die op de baan voor hele dagen valt: alleen die dag. */
export function heleDagOp(dag: Date): { begin: Date; eind: Date } {
  const begin = beginVanDag(dag);
  return { begin, eind: plusDagen(begin, 1) };
}

/** Maanden erbij; valt de dag weg (31 februari), dan `null`. */
function plusMaanden(d: Date, n: number): Date | null {
  const uit = new Date(d.getFullYear(), d.getMonth() + n, d.getDate(), d.getHours(), d.getMinutes());
  return uit.getDate() === d.getDate() ? uit : null;
}

/** De n-de weekdag (nde -1 = laatste) in de maand `maanden` na die van `basis`, op dezelfde tijd. */
function ndeWeekdag(basis: Date, maanden: number, { nde, dag }: { nde: number; dag: number }): Date | null {
  const j = basis.getFullYear();
  const m = basis.getMonth() + maanden;
  let d: number;
  if (nde > 0) {
    const eerste = new Date(j, m, 1).getDay();
    d = 1 + ((dag - eerste + 7) % 7) + (nde - 1) * 7;
  } else {
    const laatsteDag = new Date(j, m + 1, 0);
    d = laatsteDag.getDate() - ((laatsteDag.getDay() - dag + 7) % 7) + (nde + 1) * 7;
  }
  const uit = new Date(j, m, d, basis.getHours(), basis.getMinutes());
  return uit.getMonth() === new Date(j, m, 1).getMonth() && d >= 1 ? uit : null;
}

/** De dagen van één maand die bij de regel passen; zonder dagdeel de dag van de eerste keer. */
function dagenVanMaand(jaar: number, maand: number, h: Herhaling, eerste: Date): Date[] {
  const d = h.delen ?? {};
  const lengte = new Date(jaar, maand + 1, 0).getDate();
  let dagen = Array.from({ length: lengte }, (_, i) => i + 1);
  const beperkt = d.maanddagen || d.weekdagen || h.ndeWeekdag;
  if (d.maanddagen) {
    const lijst = d.maanddagen.map((n) => (n > 0 ? n : lengte + 1 + n));
    dagen = dagen.filter((x) => lijst.includes(x));
  }
  if (d.weekdagen) dagen = dagen.filter((x) => d.weekdagen!.includes(new Date(jaar, maand, x).getDay()));
  if (h.ndeWeekdag) {
    const nde = ndeWeekdag(new Date(jaar, maand, 1), 0, h.ndeWeekdag)?.getDate();
    dagen = dagen.filter((x) => x === nde);
  }
  if (!beperkt) dagen = dagen.filter((x) => x === eerste.getDate());
  return dagen.map((x) => new Date(jaar, maand, x));
}

/** De dagen van één maand (maandregel) of één jaar (jaarregel) die bij de regeldelen passen, oplopend. */
function dagenVanPeriode(h: Herhaling, eerste: Date, jaar: number, maand: number): Date[] {
  const d = h.delen ?? {};
  const inMaand = (dag: Date) => !d.maanden || d.maanden.includes(dag.getMonth() + 1);
  let dagen: Date[];
  if (h.freq === "maand") dagen = dagenVanMaand(jaar, maand, h, eerste).filter(inMaand);
  else if (d.jaardagen) {
    const lengte = Math.round((new Date(jaar + 1, 0, 1).getTime() - new Date(jaar, 0, 1).getTime()) / 86_400_000);
    dagen = d.jaardagen.map((n) => new Date(jaar, 0, n > 0 ? n : lengte + 1 + n)).filter((dag) => dag.getFullYear() === jaar && inMaand(dag));
  } else {
    // Zonder BYMONTH: met een dagdeel alle maanden, anders de maand van de eerste keer.
    const maanden = d.maanden ?? (d.maanddagen || d.weekdagen ? Array.from({ length: 12 }, (_, i) => i + 1) : [eerste.getMonth() + 1]);
    dagen = maanden.flatMap((m) => dagenVanMaand(jaar, m - 1, h, eerste));
  }
  dagen = [...new Map(dagen.map((dag) => [dag.getTime(), dag])).values()].sort((a, b) => a.getTime() - b.getTime());
  if (d.positie) {
    const gekozen = d.positie.map((p) => dagen[p > 0 ? p - 1 : dagen.length + p]).filter((dag): dag is Date => !!dag);
    dagen = [...new Set(gekozen)].sort((a, b) => a.getTime() - b.getTime());
  }
  return dagen;
}

export function zelfdeDag(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** Maandag als eerste dag van de week (ISO 8601). */
export function beginVanWeek(d: Date) {
  const dag = (d.getDay() + 6) % 7;
  return beginVanDag(plusDagen(d, -dag));
}

export function nieuwId() {
  const willekeurig =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${willekeurig}@openaec-office`;
}

/** Duur in milliseconden; minimaal een kwartier zodat een afspraak zichtbaar blijft. */
function duur(afspraak: Afspraak) {
  // Een taak met een tijd is een moment: ze blijft op de dag van haar einddatum.
  if (afspraak.taak && !afspraak.heleDag) return 60_000;
  const ms = leesTijd(afspraak.eind).getTime() - leesTijd(afspraak.begin).getTime();
  if (Number.isFinite(ms) && ms > 0) return ms;
  return afspraak.heleDag ? 86_400_000 : 900_000;
}

/** Eind met dezelfde wandklok-duur, ook over een zomertijdwissel heen. */
function eindBij(begin: Date, afspraak: Afspraak) {
  if (afspraak.heleDag) {
    const dagen = Math.max(1, Math.round(duur(afspraak) / 86_400_000));
    return plusDagen(begin, dagen);
  }
  return new Date(begin.getTime() + duur(afspraak));
}

const MAX_KEREN = 5000;

/** Alle keren van een afspraak die (deels) binnen [van, tot) vallen. */
export function kerenVan(afspraak: Afspraak, van: Date, tot: Date): Voorkomen[] {
  const eerste = leesTijd(afspraak.begin);
  if (Number.isNaN(eerste.getTime())) return [];
  const overgeslagen = new Set(afspraak.uitzonderingen ?? []);
  const uit: Voorkomen[] = [];
  const voegToe = (begin: Date) => {
    const sleutel = begintijdTekst(begin, afspraak.heleDag);
    if (overgeslagen.has(sleutel)) return;
    const eind = eindBij(begin, afspraak);
    if (eind > van && begin < tot) uit.push({ afspraak, begin, eind, sleutel });
  };
  const h = afspraak.herhaling;
  if (!h || (h.bronregel && !h.delen)) {
    voegToe(eerste);
    return uit;
  }
  const interval = Math.max(1, Math.floor(h.interval || 1));
  const grens = h.tot ? plusDagen(leesTijd(h.tot), 1) : null;
  const stop = grens && grens < tot ? grens : tot;
  let geteld = 0;
  const klaar = () => (h.aantal !== undefined && geteld >= h.aantal) || geteld >= MAX_KEREN;
  const maanden = h.delen?.maanden;
  const kandidaat = (begin: Date) => {
    if (begin < eerste || (maanden && !maanden.includes(begin.getMonth() + 1))) return true;
    if (grens && begin >= grens) return false;
    geteld++;
    voegToe(begin);
    return true;
  };

  if (h.freq === "week") {
    const dagen = [...new Set(h.dagen?.length ? h.dagen : [eerste.getDay()])].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    const week = beginVanWeek(eerste);
    for (let w = 0; !klaar(); w += interval) {
      const weekBegin = plusDagen(week, w * 7);
      if (weekBegin >= stop) break;
      for (const dag of dagen) {
        if (klaar()) break;
        const d = plusDagen(weekBegin, (dag + 6) % 7);
        const begin = new Date(d.getFullYear(), d.getMonth(), d.getDate(), eerste.getHours(), eerste.getMinutes());
        if (begin >= stop) break;
        if (!kandidaat(begin)) break;
      }
    }
    return uit;
  }

  if (h.delen && (h.freq === "maand" || h.freq === "jaar")) {
    // Per maand of per jaar alle dagen die bij de regel passen (#98).
    for (let i = 0; !klaar(); i++) {
      const periode = h.freq === "maand" ? new Date(eerste.getFullYear(), eerste.getMonth() + i * interval, 1) : new Date(eerste.getFullYear() + i * interval, 0, 1);
      if (periode >= stop) break;
      for (const dag of dagenVanPeriode(h, eerste, periode.getFullYear(), periode.getMonth())) {
        if (klaar()) break;
        const begin = new Date(dag.getFullYear(), dag.getMonth(), dag.getDate(), eerste.getHours(), eerste.getMinutes());
        if (begin >= stop || !kandidaat(begin)) return uit;
      }
    }
    return uit;
  }

  for (let i = 0; !klaar(); i++) {
    let begin: Date | null;
    if (h.freq === "dag") begin = plusDagen(eerste, i * interval);
    else if (h.freq === "maand" && h.ndeWeekdag) begin = ndeWeekdag(eerste, i * interval, h.ndeWeekdag);
    else begin = plusMaanden(eerste, i * interval * (h.freq === "jaar" ? 12 : 1));
    if (begin === null) {
      // 31e van een kortere maand of 29 februari: deze keer bestaat niet.
      if (i > MAX_KEREN) break;
      continue;
    }
    if (begin >= stop) break;
    if (!kandidaat(begin)) break;
  }
  return uit;
}

/** Alle keren van alle afspraken in [van, tot), op begintijd gesorteerd (hele dagen eerst). */
export function voorkomens(afspraken: Afspraak[], van: Date, tot: Date): Voorkomen[] {
  return afspraken
    .flatMap((a) => kerenVan(a, van, tot))
    .sort((a, b) => Number(b.afspraak.heleDag) - Number(a.afspraak.heleDag) || a.begin.getTime() - b.begin.getTime() || a.eind.getTime() - b.eind.getTime());
}

export interface Plaatsing {
  voorkomen: Voorkomen;
  /** Kolom binnen een groep overlappende afspraken en het aantal kolommen. */
  kolom: number;
  kolommen: number;
}

/** Zet overlappende afspraken van één dag naast elkaar. */
export function plaatsNaastElkaar(keren: Voorkomen[]): Plaatsing[] {
  const gesorteerd = [...keren].sort((a, b) => a.begin.getTime() - b.begin.getTime() || b.eind.getTime() - a.eind.getTime());
  const uit: Plaatsing[] = [];
  let groep: Plaatsing[] = [];
  let groepEind = 0;
  const sluitGroep = () => {
    const kolommen = Math.max(1, ...groep.map((p) => p.kolom + 1));
    for (const p of groep) p.kolommen = kolommen;
    uit.push(...groep);
    groep = [];
  };
  for (const v of gesorteerd) {
    if (groep.length && v.begin.getTime() >= groepEind) sluitGroep();
    const bezet = new Set(groep.filter((p) => p.voorkomen.eind > v.begin).map((p) => p.kolom));
    let kolom = 0;
    while (bezet.has(kolom)) kolom++;
    groep.push({ voorkomen: v, kolom, kolommen: 1 });
    groepEind = Math.max(groepEind, v.eind.getTime());
  }
  if (groep.length) sluitGroep();
  return uit;
}

/** ISO-weeknummer (week met de eerste donderdag van het jaar is week 1). */
export function isoWeek(d: Date) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dag = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - dag + 3);
  const eersteDonderdag = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((t.getTime() - eersteDonderdag.getTime()) / 86_400_000 - 3 + ((eersteDonderdag.getUTCDay() + 6) % 7)) / 7);
}

/** De open taken op einddatum; taken zonder datum komen achteraan. */
export function openTaken(afspraken: Afspraak[]): Afspraak[] {
  return afspraken
    .filter((a) => a.taak && !a.afgerond)
    .sort((a, b) => Number(!a.begin) - Number(!b.begin) || (a.begin < b.begin ? -1 : a.begin > b.begin ? 1 : 0));
}

/** Vinkt een taak af of zet haar weer open. */
export function zetAfgerond(taak: Afspraak, klaar: boolean, nu = new Date()): Afspraak {
  const { afgerond: _afgerond, ...rest } = taak;
  return { ...rest, ...(klaar ? { afgerond: nu.toISOString() } : {}), gewijzigd: nu.toISOString() };
}

/** Zet de velden van het taakvenster op een taak: zonder datum geen einddatum, zonder tijd de hele dag. */
export function taakMet(taak: Afspraak, velden: { titel: string; datum: string; tijd: string; notitie: string; klaar: boolean }, nu = new Date()): Afspraak {
  const { notitie: _notitie, afgerond, ...rest } = taak;
  const heleDag = !velden.datum || !velden.tijd;
  const begin = !velden.datum ? "" : heleDag ? velden.datum : `${velden.datum}T${velden.tijd.slice(0, 5)}`;
  return {
    ...rest,
    taak: true,
    titel: velden.titel.trim(),
    heleDag,
    begin,
    eind: velden.datum && heleDag ? datumTekst(plusDagen(leesTijd(velden.datum), 1)) : begin,
    ...(velden.notitie.trim() ? { notitie: velden.notitie.trim() } : {}),
    ...(velden.klaar ? { afgerond: afgerond ?? nu.toISOString() } : {}),
  };
}

/** De eerste regels van een tekst voor de snelle kaart (#97); lege regels tellen niet mee. */
export function eersteRegels(tekst: string, aantal = 4): string {
  const regels = tekst.split(/\r?\n/).map((r) => r.trim()).filter(Boolean);
  return regels.slice(0, aantal).join("\n") + (regels.length > aantal ? " …" : "");
}

/**
 * Plek van de snelle kaart naast de aanwijzer: rechtsonder, en naar de andere
 * kant als ze daar niet past. De aanwijzer blijft vrij, zodat een dubbelklik
 * de afspraak nog raakt.
 */
export function kaartPlek(x: number, y: number, breedte: number, hoogte: number, venster: { breedte: number; hoogte: number }, afstand = 12) {
  const langs = (p: number, maat: number, ruimte: number) => {
    const na = p + afstand;
    const plek = na + maat <= ruimte - 8 ? na : p - afstand - maat;
    return Math.max(8, Math.min(plek, ruimte - maat - 8));
  };
  return { links: langs(x, breedte, venster.breedte), boven: langs(y, hoogte, venster.hoogte) };
}
