import { formatter, tijdstipVoorWandklok, verschuiving } from "./zoneklok";
/**
 * iCalendar (RFC 5545): .ics lezen en schrijven.
 *
 * Lezen zet elke VEVENT om naar een Afspraak in lokale tijd. Tijden met een
 * TZID worden omgerekend (IANA-namen en de gangbare Windows-namen); UTC-tijden
 * ook. Onbekende eigenschappen en blokken binnen de VEVENT (zoals VALARM)
 * blijven als ruwe regels bewaard en gaan bij het schrijven ongewijzigd mee.
 * Een VTODO wordt een taak (#96, #97): DUE is de einddatum, STATUS en
 * COMPLETED zeggen of ze is afgerond.
 *
 * Wat terug moet naar de bron blijft bewaard: STATUS (voorlopig, bevestigd),
 * SEQUENCE, de parameters van ORGANIZER en ATTENDEE, regels op agendaniveau
 * en onbekende onderdelen zoals VJOURNAL (#97, #100, #104).
 */
import { zonderPriveDetails } from "./eigenschappen";
import { beginVanDag, begintijdTekst, datumTekst, leesTijd, nieuwId, plusDagen, tijdTekst, type Afspraak, type Deelname, type Frequentie, type Herhaling, type Regeldelen } from "./model";

/** Antwoord van een deelnemer op een uitnodiging (METHOD:REPLY). */
export interface IcsAntwoord {
  uid: string;
  adres: string;
  status: Deelname;
  versie?: number;
}

export interface IcsUitkomst {
  afspraken: Afspraak[];
  /** UID's die de afzender heeft afgezegd (METHOD:CANCEL of STATUS:CANCELLED). */
  afgezegd: string[];
  afzegversies?: Map<string, number>;
  /** Antwoorden van deelnemers; een antwoord is zelf geen afspraak. */
  antwoorden: IcsAntwoord[];
  methode?: string;
  /** Overgeslagen VEVENT's zonder bruikbare begintijd. */
  overgeslagen: number;
  /** Regels op agendaniveau (X-WR-CALNAME, X-WR-TIMEZONE …); staan ook bij elke afspraak (#100). */
  kalenderregels?: string[];
  /** Onderdelen die de agenda niet kent (VJOURNAL, VFREEBUSY …), elk als ruwe regels; terug te geven via `SchrijfOpties.componenten` (#100). */
  componenten?: string[][];
}

interface Regel {
  naam: string;
  params: Record<string, string>;
  waarde: string;
  ruw: string;
  /** De parameters zoals ze in de bron staan ("CN=\"Jan, de Vries\""), met aanhalingstekens. */
  paramruw: string[];
}

/** Windows-tijdzonenamen (Outlook, Exchange) naar IANA. */
const WINDOWS: Record<string, string> = {
  "W. Europe Standard Time": "Europe/Amsterdam",
  "Romance Standard Time": "Europe/Paris",
  "Central Europe Standard Time": "Europe/Budapest",
  "Central European Standard Time": "Europe/Warsaw",
  "GMT Standard Time": "Europe/London",
  "Greenwich Standard Time": "Atlantic/Reykjavik",
  "E. Europe Standard Time": "Europe/Chisinau",
  "FLE Standard Time": "Europe/Helsinki",
  "GTB Standard Time": "Europe/Bucharest",
  "Russian Standard Time": "Europe/Moscow",
  "Turkey Standard Time": "Europe/Istanbul",
  "Eastern Standard Time": "America/New_York",
  "Central Standard Time": "America/Chicago",
  "Mountain Standard Time": "America/Denver",
  "Pacific Standard Time": "America/Los_Angeles",
  "India Standard Time": "Asia/Kolkata",
  "China Standard Time": "Asia/Shanghai",
  "Tokyo Standard Time": "Asia/Tokyo",
  "AUS Eastern Standard Time": "Australia/Sydney",
  "Canberra, Melbourne, Sydney": "Australia/Sydney",
  "Kuala Lumpur, Singapore": "Asia/Singapore",
  "UTC": "UTC",
  "Coordinated Universal Time": "UTC",
};

const DAGCODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const FREQ: Record<string, Frequentie> = { MINUTELY: "minuut", HOURLY: "uur", DAILY: "dag", WEEKLY: "week", MONTHLY: "maand", YEARLY: "jaar" };
const FREQ_TERUG: Record<Frequentie, string> = { minuut: "MINUTELY", uur: "HOURLY", dag: "DAILY", week: "WEEKLY", maand: "MONTHLY", jaar: "YEARLY" };

// ---------------------------------------------------------------- tijdzones

export function ianaZone(tzid: string | undefined): string | null {
  if (!tzid) return null;
  let schoon = tzid.replace(/^"|"$/g, "").trim();
  // Mozilla-stijl: "/mozilla.org/20050126_1/Europe/Amsterdam".
  if (schoon.startsWith("/")) {
    const delen = schoon.slice(1).split("/");
    // Zoek de volledige IANA-naam, ook bij zones met een subregio.
    for (let i = Math.max(0, delen.length - 3); i < delen.length - 1; i++) {
      const zone = delen.slice(i).join("/");
      if (formatter(zone)) return zone;
    }
    schoon = delen.length === 1 ? delen[0] : schoon;
  }
  const kandidaat = WINDOWS[schoon] ?? schoon;
  return formatter(kandidaat) ? kandidaat : null;
}

/** Wandklok in een tijdzone naar een absoluut tijdstip; onbekende zone = lokale tijd. */
function uitZone(j: number, m: number, d: number, u: number, mi: number, s: number, zone: string | null): Date {
  const f = zone ? formatter(zone) : null;
  if (!f) return new Date(j, m - 1, d, u, mi, s);
  return new Date(tijdstipVoorWandklok(Date.UTC(j, m - 1, d, u, mi, s), f));
}

// ---------------------------------------------------------------- lezen

function ontvouw(tekst: string) {
  return tekst.replace(/^\uFEFF/, "").replace(/\r?\n[ \t]/g, "").split(/\r?\n/).filter((r) => r.length);
}

function leesRegel(ruw: string): Regel | null {
  let inAanhaling = false;
  let dubbelepunt = -1;
  for (let i = 0; i < ruw.length; i++) {
    const c = ruw[i];
    if (c === '"') inAanhaling = !inAanhaling;
    else if (c === ":" && !inAanhaling) {
      dubbelepunt = i;
      break;
    }
  }
  if (dubbelepunt < 0) return null;
  const kop = ruw.slice(0, dubbelepunt);
  const waarde = ruw.slice(dubbelepunt + 1);
  const delen = kop.match(/(?:[^;"]|"[^"]*")+/g) ?? [kop];
  const params: Record<string, string> = {};
  for (const p of delen.slice(1)) {
    const is = p.indexOf("=");
    if (is > 0) params[p.slice(0, is).toUpperCase()] = p.slice(is + 1).replace(/^"|"$/g, "");
  }
  return { naam: delen[0].toUpperCase(), params, waarde, ruw, paramruw: delen.slice(1) };
}

function ontsnap(tekst: string) {
  return tekst.replace(/\\([\\;,nN])/g, (_, c: string) => (c === "n" || c === "N" ? "\n" : c));
}

interface Tijdstip {
  datum: Date;
  heleDag: boolean;
}

function leesIcsTijd(waarde: string, params: Record<string, string>): Tijdstip | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(waarde.trim());
  if (!m) return null;
  const [j, mo, d] = [+m[1], +m[2], +m[3]];
  if (!m[4] || params.VALUE === "DATE") return { datum: new Date(j, mo - 1, d), heleDag: true };
  const [u, mi, s] = [+m[4], +m[5], m[6] ? +m[6] : 0];
  if (m[7]) return { datum: new Date(Date.UTC(j, mo - 1, d, u, mi, s)), heleDag: false };
  return { datum: uitZone(j, mo, d, u, mi, s, ianaZone(params.TZID)), heleDag: false };
}

function leesDuur(waarde: string): number | null {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(waarde.trim());
  if (!m) return null;
  const ms = ((+(m[2] ?? 0) * 7 + +(m[3] ?? 0)) * 86_400 + +(m[4] ?? 0) * 3600 + +(m[5] ?? 0) * 60 + +(m[6] ?? 0)) * 1000;
  return m[1] === "-" ? -ms : ms;
}

/** RRULE-delen die de agenda niet zelf kan uitrekenen: de regel toont dan alleen de eerste keer. */
const ONBEKENDE_REGELDELEN = new Set(["BYSECOND"]);
/** RRULE-delen die de agenda leest; al het andere (WKST, X-…) gaat ongewijzigd terug. */
const BEGREPEN_REGELDELEN = new Set(["FREQ", "INTERVAL", "COUNT", "UNTIL", "BYDAY", "BYMONTH", "BYMONTHDAY", "BYSETPOS", "BYYEARDAY", "BYWEEKNO", "BYHOUR", "BYMINUTE"]);

/** "0,12,23" → oplopende getallen van 0 tot en met max; null als de lijst niet klopt. */
function klokgetallen(tekst: string, max: number): number[] | null {
  const lijst = tekst.split(",").map((x) => x.trim());
  if (!lijst.every((x) => /^\d+$/.test(x))) return null;
  const uit = [...new Set(lijst.map((x) => parseInt(x, 10)))].sort((a, b) => a - b);
  return uit.every((n) => n <= max) ? uit : null;
}

/** "1,15,-1" → getallen binnen ±max (nooit 0); null als de lijst niet klopt. */
function getallen(tekst: string, max: number, negatief = true): number[] | null {
  const lijst = tekst.split(",").map((x) => x.trim());
  if (!lijst.every((x) => /^[+-]?\d+$/.test(x))) return null;
  const uit = lijst.map((x) => parseInt(x, 10));
  return uit.every((n) => n !== 0 && Math.abs(n) <= max && (negatief || n > 0)) ? uit : null;
}

function leesHerhaling(waarde: string, begin: Tijdstip): Herhaling | null {
  const paren = waarde
    .split(";")
    .filter(Boolean)
    .map((p) => {
      const [k, v = ""] = p.split("=");
      return [k.toUpperCase(), v, p] as const;
    });
  const delen: Record<string, string> = Object.fromEntries(paren.map(([k, v]) => [k, v]));
  const freq = FREQ[delen.FREQ?.toUpperCase()];
  if (!freq) return null;
  const h: Herhaling = { freq, interval: Math.max(1, parseInt(delen.INTERVAL || "1", 10) || 1) };
  if (delen.COUNT) h.aantal = Math.max(1, parseInt(delen.COUNT, 10) || 1);
  if (delen.UNTIL) {
    const tot = leesIcsTijd(delen.UNTIL, {});
    if (tot) h.tot = datumTekst(tot.datum);
  }
  const rest = paren.filter(([k]) => !BEGREPEN_REGELDELEN.has(k) && !ONBEKENDE_REGELDELEN.has(k)).map(([, , p]) => p);
  if (rest.length) h.rest = rest;
  const periodiek = freq === "maand" || freq === "jaar";
  const perKlok = freq === "uur" || freq === "minuut";
  const extra: Regeldelen = {};
  let onbekend = paren.some(([k]) => ONBEKENDE_REGELDELEN.has(k));
  if (delen.BYDAY) {
    const ruw = delen.BYDAY.split(",").map((x: string) => x.trim());
    const items = ruw.map((x) => /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/i.exec(x)).filter(Boolean) as RegExpExecArray[];
    const metNde = items.filter((x) => x[1]);
    const zonder = items.filter((x) => !x[1]);
    const dagen = items.map((x) => DAGCODES.indexOf(x[2].toUpperCase()));
    const dag = (x: RegExpExecArray) => DAGCODES.indexOf(x[2].toUpperCase());
    const ndeGeldig = metNde.every((x) => {
      const n = parseInt(x[1], 10);
      return n !== 0 && Math.abs(n) <= (freq === "jaar" && !delen.BYMONTH ? 53 : 5);
    });
    if (items.length !== ruw.length || !ndeGeldig) {
      onbekend = true;
    } else if (freq === "maand" && metNde.length === 1 && items.length === 1) {
      h.ndeWeekdag = { nde: parseInt(metNde[0][1], 10), dag: dagen[0] };
    } else if (freq === "jaar" && delen.BYMONTH && !delen.BYWEEKNO && metNde.length === 1 && items.length === 1) {
      h.ndeWeekdag = { nde: parseInt(metNde[0][1], 10), dag: dagen[0] };
    } else if (freq === "week" || (freq === "dag" && !metNde.length)) {
      if (metNde.length) onbekend = true;
      h.dagen = dagen;
      if (freq === "dag") h.freq = "week";
    } else if (periodiek && !(metNde.length && delen.BYWEEKNO)) {
      // Meerdere rangnummers (1MO,3MO) en gewone weekdagen samen (#98).
      if (zonder.length) extra.weekdagen = zonder.map(dag);
      if (metNde.length) extra.ndeDagen = metNde.map((x) => ({ nde: parseInt(x[1], 10), dag: dag(x) }));
    } else if (perKlok && !metNde.length) {
      extra.weekdagen = dagen;
    } else {
      onbekend = true;
    }
  }
  // BYWEEKNO (alleen bij een jaarregel), BYHOUR en BYMINUTE (niet bij hele dagen).
  if (delen.BYWEEKNO !== undefined) {
    const weken = getallen(delen.BYWEEKNO, 53);
    if (weken && freq === "jaar") extra.weken = weken;
    else onbekend = true;
  }
  for (const [naam, sleutel, max] of [["BYHOUR", "uren", 23], ["BYMINUTE", "minuten", 59]] as const) {
    if (delen[naam] === undefined) continue;
    const waarden = klokgetallen(delen[naam], max);
    if (waarden && !begin.heleDag && !delen.BYSETPOS) extra[sleutel] = waarden;
    else onbekend = true;
  }
  // Delen die de agenda uitrekent maar die het venster niet kan instellen (#98).
  const lijst = (naam: string, sleutel: "maanden" | "maanddagen" | "positie" | "jaardagen", max: number, mag: boolean, negatief = true) => {
    if (delen[naam] === undefined) return;
    const waarden = getallen(delen[naam], max, negatief);
    if (waarden && mag) extra[sleutel] = waarden;
    else onbekend = true;
  };
  lijst("BYMONTH", "maanden", 12, true, false);
  lijst("BYMONTHDAY", "maanddagen", 31, periodiek || perKlok);
  lijst("BYSETPOS", "positie", 366, periodiek);
  lijst("BYYEARDAY", "jaardagen", 366, freq === "jaar" && !extra.maanddagen && !extra.weekdagen && !extra.ndeDagen && !extra.weken && !h.ndeWeekdag);
  // Wat de eerste keer al zegt, hoeft niet apart: "elke maand op de 3e" met BYMONTHDAY=3.
  const dagdeel = extra.weekdagen || h.ndeWeekdag || extra.ndeDagen || extra.weken || extra.positie || extra.jaardagen;
  if (!dagdeel && extra.maanddagen?.length === 1 && extra.maanddagen[0] === begin.datum.getDate() && (freq === "maand" || extra.maanden)) delete extra.maanddagen;
  if (!dagdeel && !extra.maanddagen && freq === "jaar" && extra.maanden?.length === 1 && extra.maanden[0] === begin.datum.getMonth() + 1) delete extra.maanden;
  if (perKlok && begin.heleDag) onbekend = true;
  if (onbekend) {
    // Bewaren en ongewijzigd terugschrijven; de weergave toont dan alleen de eerste keer.
    h.bronregel = waarde;
  } else if (Object.keys(extra).length || perKlok) {
    // Een reeks per uur of minuut kan het afspraakvenster niet instellen; ze telt dus altijd als regel uit het bestand.
    h.delen = extra;
    h.bronregel = waarde;
  }
  return h;
}

/** Leest een .ics-bestand. Gooit nooit; onbruikbare onderdelen tellen als overgeslagen. */
export function leesIcs(tekst: string): IcsUitkomst {
  const regels = ontvouw(tekst);
  const uit: IcsUitkomst = { afspraken: [], afgezegd: [], antwoorden: [], overgeslagen: 0 };
  const uitzonderingen = new Map<string, string[]>();
  // VTIMEZONE-blokken per TZID en welke afspraak welke TZID gebruikt.
  const zoneblokken = new Map<string, string[]>();
  const zoneVan = new Map<Afspraak, string>();
  let zoneblok: string[] | null = null;
  let blok: string[] | null = null;
  // Een onbekend onderdeel (VJOURNAL, VFREEBUSY …) met zijn diepte; gaat ongewijzigd terug (#100).
  let vreemd: { regels: string[]; diepte: number } | null = null;
  const kalenderregels: string[] = [];
  const componenten: string[][] = [];
  // Afgezegde losse keren (STATUS:CANCELLED met RECURRENCE-ID) van een reeks (#98).
  const afgezegdeKeren = new Set<Afspraak>();
  const gebeurtenissen: { soort: string; regels: string[] }[] = [];
  let soort = "";
  let diepte = 0;
  for (const ruw of regels) {
    const r = leesRegel(ruw);
    if (!r) continue;
    if (zoneblok) {
      zoneblok.push(ruw);
      if (r.naam === "TZID") zoneblokken.set(r.waarde.trim().replace(/\\,/g, ","), zoneblok);
      if (r.naam === "END" && r.waarde.toUpperCase() === "VTIMEZONE") zoneblok = null;
      continue;
    }
    if (vreemd) {
      vreemd.regels.push(ruw);
      if (r.naam === "BEGIN") vreemd.diepte++;
      if (r.naam === "END" && --vreemd.diepte === 0) {
        componenten.push(vreemd.regels);
        vreemd = null;
      }
      continue;
    }
    if (!blok) {
      const onderdeel = r.waarde.trim().toUpperCase();
      if (r.naam === "METHOD") uit.methode = onderdeel;
      else if (r.naam === "BEGIN" && onderdeel === "VTIMEZONE") zoneblok = [ruw];
      else if (r.naam === "BEGIN" && ["VEVENT", "VTODO"].includes(onderdeel)) {
        blok = [];
        soort = onderdeel;
        diepte = 0;
      } else if (r.naam === "BEGIN" && onderdeel !== "VCALENDAR") vreemd = { regels: [ruw], diepte: 1 };
      else if (!["BEGIN", "END", "VERSION", "PRODID", "CALSCALE"].includes(r.naam)) kalenderregels.push(ruw);
      continue;
    }
    if (r.naam === "BEGIN") diepte++;
    if (r.naam === "END" && r.waarde.toUpperCase() === soort && diepte === 0) {
      gebeurtenissen.push({ soort, regels: blok });
      blok = null;
      continue;
    }
    if (r.naam === "END") diepte = Math.max(0, diepte - 1);
    blok.push(ruw);
  }
  // METHOD mag achter VEVENT staan. Verwerk componenten pas zodra de kalendervelden bekend zijn.
  for (const { soort, regels } of gebeurtenissen) {
    const a: ReturnType<typeof leesVevent> = soort === "VTODO" ? { afspraak: leesVtodo(regels) } : leesVevent(regels, uit);
    if (a) {
      if (a.vervangt) {
        const lijst = uitzonderingen.get(a.afspraak.id) ?? [];
        lijst.push(a.vervangt);
        uitzonderingen.set(a.afspraak.id, lijst);
        a.afspraak.id = `${a.afspraak.id}#${a.vervangt}`;
        if (a.afgezegd) afgezegdeKeren.add(a.afspraak);
      }
      if (a.tzid) zoneVan.set(a.afspraak, a.tzid);
      uit.afspraken.push(a.afspraak);
    }
  }
  if (kalenderregels.length) {
    uit.kalenderregels = kalenderregels;
    for (const a of uit.afspraken) a.kalenderregels = kalenderregels;
  }
  if (componenten.length) uit.componenten = componenten;
  // Een gewijzigde keer (RECURRENCE-ID) vervangt die keer in de reeks.
  const reeksen = new Set<string>();
  for (const a of uit.afspraken) {
    const extra = uitzonderingen.get(a.id);
    if (extra && a.herhaling) {
      a.uitzonderingen = [...new Set([...(a.uitzonderingen ?? []), ...extra])];
      reeksen.add(a.id);
    }
  }
  // Een afgezegde keer is geen afspraak: de reeks slaat haar over (#98). Zonder reeks in
  // het bestand gaat ze als afgezegd terug, zodat een eerder gewijzigde keer verdwijnt.
  if (uit.methode !== "CANCEL" && afgezegdeKeren.size) {
    for (const a of afgezegdeKeren) if (!reeksen.has(a.id.split("#")[0])) uit.afgezegd.push(a.id);
    uit.afspraken = uit.afspraken.filter((a) => !afgezegdeKeren.has(a));
  }
  for (const [a, tzid] of zoneVan) {
    const z = zoneblokken.get(tzid);
    // Een blok dat de agenda zelf zo zou afleiden (eigen export) hoeft niet bewaard.
    const iana = ianaZone(tzid);
    if (z && !(iana === tzid && vtimezone(iana, leesTijd(a.begin).getFullYear()).join("\n") === z.join("\n"))) a.zoneblok = z;
  }
  if (uit.methode === "REPLY") {
    for (const a of uit.afspraken)
      for (const [adres, status] of Object.entries(a.deelnemerstatus ?? {})) uit.antwoorden.push({ uid: a.id.split("#")[0], adres, status });
    uit.afspraken = [];
  }
  if (uit.methode === "CANCEL") {
    uit.afgezegd.push(...uit.afspraken.map((a) => a.id));
    uit.afspraken = [];
  }
  return uit;
}

const BEKEND = new Set(["UID", "SUMMARY", "LOCATION", "DESCRIPTION", "DTSTART", "DTEND", "DURATION", "RRULE", "EXDATE", "ORGANIZER", "ATTENDEE", "DTSTAMP", "LAST-MODIFIED", "RECURRENCE-ID", "RDATE", "SEQUENCE"]);
// STATUS staat er bewust niet bij: voorlopig of bevestigd blijft als regel in `extra` bewaard (#97).

function adres(waarde: string) {
  return waarde.replace(/^mailto:/i, "").trim();
}

const DEELNAMES = new Set(["ACCEPTED", "TENTATIVE", "DECLINED"]);

const BEKEND_TAAK = new Set(["UID", "SUMMARY", "DESCRIPTION", "DUE", "STATUS", "COMPLETED", "PERCENT-COMPLETE", "DTSTAMP", "LAST-MODIFIED"]);

/** Een VTODO als taak; zonder DUE heeft ze geen einddatum. */
function leesVtodo(blok: string[]): Afspraak {
  const velden = new Map<string, Regel>();
  const extra: string[] = [];
  let diepte = 0;
  for (const ruw of blok) {
    const r = leesRegel(ruw);
    if (!r) continue;
    if (r.naam === "BEGIN") diepte++;
    if (diepte > 0 || !BEKEND_TAAK.has(r.naam)) extra.push(ruw);
    else if (!velden.has(r.naam)) velden.set(r.naam, r);
    if (r.naam === "END") diepte = Math.max(0, diepte - 1);
  }
  const tijd = (naam: string) => {
    const r = velden.get(naam);
    return r ? leesIcsTijd(r.waarde, r.params) : null;
  };
  const due = tijd("DUE");
  const heleDag = due?.heleDag ?? true;
  const taak: Afspraak = {
    id: velden.get("UID")?.waarde.trim() || nieuwId(),
    titel: ontsnap(velden.get("SUMMARY")?.waarde ?? "").trim(),
    heleDag,
    begin: due ? begintijdTekst(due.datum, heleDag) : "",
    eind: due ? begintijdTekst(heleDag ? plusDagen(due.datum, 1) : due.datum, heleDag) : "",
    gewijzigd: new Date().toISOString(),
    taak: true,
  };
  const notitie = velden.get("DESCRIPTION")?.waarde;
  if (notitie) taak.notitie = ontsnap(notitie).trim();
  const g = tijd("LAST-MODIFIED") ?? tijd("DTSTAMP");
  if (g && !g.heleDag) taak.gewijzigd = g.datum.toISOString();
  const status = velden.get("STATUS")?.waarde.trim().toUpperCase();
  const klaar = tijd("COMPLETED");
  // STATUS beslist; zonder STATUS telt een COMPLETED-tijd als afgerond.
  if (status ? status === "COMPLETED" : klaar) taak.afgerond = klaar && !klaar.heleDag ? klaar.datum.toISOString() : taak.gewijzigd;
  if (extra.length) taak.extra = extra;
  return taak;
}

function leesVevent(blok: string[], uit: IcsUitkomst): { afspraak: Afspraak; vervangt?: string; tzid?: string; afgezegd?: boolean } | null {
  const velden = new Map<string, Regel[]>();
  const extra: string[] = [];
  let diepte = 0;
  let afgezegd = false;
  for (const ruw of blok) {
    const r = leesRegel(ruw);
    if (!r) continue;
    if (r.naam === "BEGIN") diepte++;
    if (diepte === 0 && r.naam === "STATUS" && r.waarde.trim().toUpperCase() === "CANCELLED") afgezegd = true;
    if (diepte > 0 || !BEKEND.has(r.naam)) extra.push(ruw);
    else velden.set(r.naam, [...(velden.get(r.naam) ?? []), r]);
    if (r.naam === "END") diepte = Math.max(0, diepte - 1);
  }
  const een = (naam: string) => velden.get(naam)?.[0];
  // iTIP-antwoorden en afzeggingen mogen zonder DTSTART aankomen (RFC 5546 §3.2).
  // UID en eventueel RECURRENCE-ID identificeren de afspraak zonder een tijd te verzinnen.
  if (uit.methode === "REPLY" || uit.methode === "CANCEL") {
    const uid = een("UID")?.waarde.trim();
    const rid = een("RECURRENCE-ID");
    const keer = rid && leesIcsTijd(rid.waarde, rid.params);
    const nummer = een("SEQUENCE")?.waarde.trim();
    const versie = nummer === undefined ? 0 : Number(nummer);
    if (!uid || (rid && !keer) || (nummer !== undefined && !/^\d+$/.test(nummer)) || !Number.isSafeInteger(versie)) {
      uit.overgeslagen++;
      return null;
    }
    const id = keer ? uid + "#" + begintijdTekst(keer.datum, keer.heleDag) : uid;
    if (uit.methode === "CANCEL") {
      uit.afgezegd.push(id);
      (uit.afzegversies ??= new Map()).set(id, Math.max(uit.afzegversies?.get(id) ?? 0, versie));
    } else {
      for (const r of velden.get("ATTENDEE") ?? []) {
        const deelnemer = adres(r.waarde).toLowerCase();
        const status = r.params.PARTSTAT?.toUpperCase();
        if (deelnemer && status && DEELNAMES.has(status)) {
          uit.antwoorden.push({ uid: id, adres: deelnemer, status: status as Deelname, ...(versie ? { versie } : {}) });
        }
      }
    }
    return null;
  }
  const start = een("DTSTART");
  const begin = start ? leesIcsTijd(start.waarde, start.params) : null;
  if (!begin) {
    uit.overgeslagen++;
    return null;
  }
  const id = een("UID")?.waarde.trim() || nieuwId();
  if (afgezegd && !een("RECURRENCE-ID")) {
    uit.afgezegd.push(id);
    return null;
  }
  let eind: Date;
  const dtend = een("DTEND");
  const eindTijd = dtend ? leesIcsTijd(dtend.waarde, dtend.params) : null;
  const duur = een("DURATION") ? leesDuur(een("DURATION")!.waarde) : null;
  if (eindTijd) eind = eindTijd.datum;
  else if (duur !== null) eind = begin.heleDag ? plusDagen(begin.datum, Math.max(1, Math.round(duur / 86_400_000))) : new Date(begin.datum.getTime() + duur);
  else eind = begin.heleDag ? plusDagen(begin.datum, 1) : begin.datum;
  if (eind < begin.datum) eind = begin.datum;

  const afspraak: Afspraak = {
    id,
    titel: ontsnap(een("SUMMARY")?.waarde ?? "").trim(),
    heleDag: begin.heleDag,
    begin: begintijdTekst(begin.datum, begin.heleDag),
    eind: begin.heleDag ? datumTekst(beginVanDag(eind)) : tijdTekst(eind),
    gewijzigd: new Date().toISOString(),
  };
  const locatie = een("LOCATION")?.waarde;
  if (locatie) afspraak.locatie = ontsnap(locatie).trim();
  const notitie = een("DESCRIPTION")?.waarde;
  if (notitie) afspraak.notitie = ontsnap(notitie).trim();
  const zone = start?.params.TZID;
  if (zone) afspraak.tijdzone = ianaZone(zone) ?? zone;
  const org = een("ORGANIZER");
  if (org) afspraak.organisator = adres(org.waarde);
  if (org?.paramruw.length) afspraak.organisatorparams = org.paramruw.join(";");
  const deelnemers = (velden.get("ATTENDEE") ?? []).map((r) => adres(r.waarde)).filter(Boolean);
  if (deelnemers.length) afspraak.deelnemers = deelnemers;
  const status: Record<string, Deelname> = {};
  const params: Record<string, string> = {};
  for (const r of velden.get("ATTENDEE") ?? []) {
    const a = adres(r.waarde).toLowerCase();
    if (!a) continue;
    const p = r.params.PARTSTAT?.toUpperCase();
    if (p && DEELNAMES.has(p)) status[a] = p as Deelname;
    // CN, ROLE, CUTYPE, RSVP … gaan terug; PARTSTAT volgt het antwoord (#100).
    const over = r.paramruw.filter((x) => x.split("=")[0].trim().toUpperCase() !== "PARTSTAT");
    if (over.length) params[a] = over.join(";");
  }
  if (Object.keys(status).length) afspraak.deelnemerstatus = status;
  if (Object.keys(params).length) afspraak.deelnemerparams = params;
  const volgnummer = een("SEQUENCE")?.waarde.trim();
  if (volgnummer && /^\d+$/.test(volgnummer)) afspraak.versie = parseInt(volgnummer, 10);
  const gewijzigd = een("LAST-MODIFIED") ?? een("DTSTAMP");
  const g = gewijzigd ? leesIcsTijd(gewijzigd.waarde, gewijzigd.params) : null;
  if (g && !g.heleDag) afspraak.gewijzigd = g.datum.toISOString();
  const rrule = een("RRULE");
  if (rrule) {
    const h = leesHerhaling(rrule.waarde, begin);
    if (h) afspraak.herhaling = h;
    else extra.push(rrule.ruw);
  }
  const ex = (velden.get("EXDATE") ?? []).flatMap((r) =>
    r.waarde.split(",").map((w) => leesIcsTijd(w, r.params)).filter((x): x is Tijdstip => !!x).map((x) => begintijdTekst(x.datum, begin.heleDag)),
  );
  if (ex.length) afspraak.uitzonderingen = ex;
  // RDATE: extra keren (#98). Een periode (VALUE=PERIOD) of onleesbare datum gaat ongewijzigd mee terug.
  const losseKeren: string[] = [];
  for (const r of velden.get("RDATE") ?? []) {
    const tijden = r.params.VALUE?.toUpperCase() === "PERIOD" ? [null] : r.waarde.split(",").map((w) => leesIcsTijd(w, r.params));
    if (tijden.every((x): x is Tijdstip => !!x)) losseKeren.push(...tijden.map((x) => begintijdTekst(x.datum, begin.heleDag)));
    else extra.push(r.ruw);
  }
  if (losseKeren.length) afspraak.losseKeren = [...new Set(losseKeren)];
  if (extra.length) afspraak.extra = extra;
  const rid = een("RECURRENCE-ID");
  const vervangt = rid ? leesIcsTijd(rid.waarde, rid.params) : null;
  return { afspraak, vervangt: vervangt ? begintijdTekst(vervangt.datum, vervangt.heleDag) : undefined, tzid: zone?.replace(/^"|"$/g, ""), afgezegd };
}

// ---------------------------------------------------------------- schrijven

function escape(tekst: string) {
  return tekst.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Vouwt een regel op 75 octets (UTF-8), zonder een teken te splitsen. */
export function vouw(regel: string) {
  const enc = new TextEncoder();
  if (enc.encode(regel).length <= 75) return regel;
  const delen: string[] = [];
  let huidig = "";
  let bytes = 0;
  for (const teken of regel) {
    const n = enc.encode(teken).length;
    const max = delen.length ? 74 : 75;
    if (bytes + n > max) {
      delen.push(huidig);
      huidig = "";
      bytes = 0;
    }
    huidig += teken;
    bytes += n;
  }
  delen.push(huidig);
  return delen.join("\r\n ");
}

const twee = (n: number) => String(n).padStart(2, "0");
const icsDatum = (d: Date) => `${d.getFullYear()}${twee(d.getMonth() + 1)}${twee(d.getDate())}`;
const icsLokaal = (d: Date) => `${icsDatum(d)}T${twee(d.getHours())}${twee(d.getMinutes())}${twee(d.getSeconds())}`;
const icsUtc = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
/** Het tijdstip als wandklok in `zone` (die kan van de systeemzone afwijken). */
function icsInZone(d: Date, zone: string) {
  const f = formatter(zone);
  if (!f) return icsLokaal(d);
  const delen = Object.fromEntries(f.formatToParts(d).map((p) => [p.type, p.value]));
  return `${delen.year}${delen.month}${delen.day}T${twee(+delen.hour % 24)}${delen.minute}${delen.second}`;
}

/** De tijdzone van dit systeem (IANA), of null als die onbekend is. */
export function lokaleZone(): string | null {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return zone && formatter(zone) ? zone : null;
  } catch {
    return null;
  }
}

/** De zone van de agenda (#101): de ingestelde zone als die geldig is, anders die van dit systeem. */
export function agendaZone(ingesteld: string | null | undefined): string | null {
  return ianaZone(ingesteld ?? undefined) ?? lokaleZone();
}

/** De tijdzones waaruit te kiezen valt; leeg als deze omgeving geen lijst geeft. */
export function tijdzones(): string[] {
  try {
    return (Intl as unknown as { supportedValuesOf?: (soort: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
  } catch {
    return [];
  }
}

/**
 * VTIMEZONE voor de lokale zone, afgeleid uit de zomertijdwissels van `jaar`
 * (zoals "laatste zondag van maart"). Zonder wissels alleen STANDARD.
 */
export function vtimezone(zone: string, jaar: number): string[] {
  const f = formatter(zone)!;
  const off = (ms: number) => Math.round(verschuiving(ms, f) / 60_000);
  const fmt = (min: number) => `${min < 0 ? "-" : "+"}${twee(Math.floor(Math.abs(min) / 60))}${twee(Math.abs(min) % 60)}`;
  const wissels: { ms: number; van: number; naar: number }[] = [];
  let vorige = off(Date.UTC(jaar, 0, 1));
  for (let dag = 1; dag <= 366; dag++) {
    const ms = Date.UTC(jaar, 0, 1) + dag * 86_400_000;
    const nu = off(ms);
    if (nu !== vorige) {
      let lo = ms - 86_400_000;
      let hi = ms;
      while (hi - lo > 60_000) {
        const mid = Math.floor((lo + hi) / 2 / 60_000) * 60_000;
        if (off(mid) === vorige) lo = mid;
        else hi = mid;
      }
      wissels.push({ ms: hi, van: vorige, naar: nu });
      vorige = nu;
    }
  }
  const uit = ["BEGIN:VTIMEZONE", `TZID:${zone}`];
  if (wissels.length !== 2) {
    const o = fmt(off(Date.UTC(jaar, 0, 1)));
    uit.push("BEGIN:STANDARD", "DTSTART:19700101T000000", `TZOFFSETFROM:${o}`, `TZOFFSETTO:${o}`, "END:STANDARD");
  } else {
    for (const w of wissels) {
      const lokaal = new Date(w.ms + w.van * 60_000);
      const d = lokaal.getUTCDate();
      const lengte = new Date(Date.UTC(jaar, lokaal.getUTCMonth() + 1, 0)).getUTCDate();
      const nde = d + 7 > lengte ? -1 : Math.ceil(d / 7);
      const soort = w.naar > w.van ? "DAYLIGHT" : "STANDARD";
      uit.push(
        `BEGIN:${soort}`,
        `DTSTART:1970${twee(lokaal.getUTCMonth() + 1)}${twee(d)}T${twee(lokaal.getUTCHours())}${twee(lokaal.getUTCMinutes())}00`,
        `RRULE:FREQ=YEARLY;BYMONTH=${lokaal.getUTCMonth() + 1};BYDAY=${nde}${DAGCODES[lokaal.getUTCDay()]}`,
        `TZOFFSETFROM:${fmt(w.van)}`,
        `TZOFFSETTO:${fmt(w.naar)}`,
        `END:${soort}`,
      );
    }
  }
  uit.push("END:VTIMEZONE");
  return uit;
}

/**
 * De RRULE-tekst. UNTIL volgt RFC 5545 (#100): een DATE bij hele dagen, een
 * UTC-tijd als het begin een TZID of UTC heeft, anders een zwevende tijd.
 */
function rrule(h: Herhaling, until: "datum" | "utc" | "zwevend") {
  if (h.bronregel && !h.delen) return h.bronregel;
  const d = h.delen ?? {};
  const delen = [`FREQ=${FREQ_TERUG[h.freq]}`];
  if (h.interval > 1) delen.push(`INTERVAL=${h.interval}`);
  if (d.maanden) delen.push(`BYMONTH=${d.maanden.join(",")}`);
  if (d.weken) delen.push(`BYWEEKNO=${d.weken.join(",")}`);
  if (d.jaardagen) delen.push(`BYYEARDAY=${d.jaardagen.join(",")}`);
  if (d.maanddagen) delen.push(`BYMONTHDAY=${d.maanddagen.join(",")}`);
  const byday = [
    ...(h.freq === "week" ? (h.dagen ?? []).map((x) => DAGCODES[x]) : []),
    ...(d.weekdagen ?? []).map((x) => DAGCODES[x]),
    ...[...(h.freq === "maand" || h.freq === "jaar" ? (h.ndeWeekdag ? [h.ndeWeekdag] : []) : []), ...(d.ndeDagen ?? [])].map((n) => `${n.nde}${DAGCODES[n.dag]}`),
  ];
  if (byday.length) delen.push(`BYDAY=${byday.join(",")}`);
  if (d.uren) delen.push(`BYHOUR=${d.uren.join(",")}`);
  if (d.minuten) delen.push(`BYMINUTE=${d.minuten.join(",")}`);
  if (d.positie) delen.push(`BYSETPOS=${d.positie.join(",")}`);
  if (h.aantal) delen.push(`COUNT=${h.aantal}`);
  else if (h.tot) {
    const dag = leesTijd(h.tot);
    // Tot en met de laatste dag: het einde van die dag in lokale tijd.
    const einde = new Date(dag.getFullYear(), dag.getMonth(), dag.getDate(), 23, 59, 59);
    delen.push(`UNTIL=${until === "datum" ? icsDatum(dag) : until === "utc" ? icsUtc(einde) : icsLokaal(einde)}`);
  }
  // Onbekende delen (WKST, X-…) gaan ongewijzigd terug.
  delen.push(...(h.rest ?? []));
  return delen.join(";");
}

export interface SchrijfOpties {
  /** Met PUBLISH (de export naar een bestand) gaan van een privé-afspraak alleen titel en tijd mee (#97). */
  methode?: "PUBLISH" | "REQUEST" | "REPLY" | "CANCEL";
  /** Tijdzone voor tijden; standaard die van dit systeem. */
  zone?: string | null;
  nu?: Date;
  /** Regels op agendaniveau; zonder deze optie die van de afspraken, als ze allemaal dezelfde hebben (#100). */
  kalenderregels?: string[];
  /** Onbekende onderdelen uit `IcsUitkomst.componenten`, ongewijzigd mee te schrijven (#100). */
  componenten?: string[][];
}

/** Schrijft afspraken als één VCALENDAR (CRLF, gevouwen regels). */
export function schrijfIcs(alle: Afspraak[], opties: SchrijfOpties = {}): string {
  const afspraken = opties.methode === "PUBLISH" ? alle.map(zonderPriveDetails) : alle;
  const zone = opties.zone === undefined ? lokaleZone() : opties.zone;
  const nu = opties.nu ?? new Date();
  const regels = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//OpenAEC Foundation//Open Office Studio//NL", "CALSCALE:GREGORIAN"];
  if (opties.methode) regels.push(`METHOD:${opties.methode}`);
  // Regels op agendaniveau (#100): opgegeven, of die alle afspraken gemeen hebben (zoals bij één bestand of serverbron).
  const eerste = afspraken[0]?.kalenderregels;
  const gedeeld = eerste?.length && afspraken.every((a) => (a.kalenderregels ?? []).join("\n") === eerste.join("\n")) ? eerste : [];
  regels.push(...(opties.kalenderregels ?? gedeeld).filter((r) => leesRegel(r)?.naam !== "METHOD"));
  // Een VTIMEZONE uit de bron gaat ongewijzigd terug (#100); de afspraak houdt dan haar eigen TZID.
  // Een reeks met een eigen zone gaat in die zone, zodat ze daar op dezelfde wandklok blijft herhalen (#101).
  const eigenTzid = (a: Afspraak) => {
    if (a.heleDag) return undefined;
    const bron = a.zoneblok?.map(leesRegel).find((r) => r?.naam === "TZID")?.waarde.trim();
    if (bron) return bron.replace(/\\,/g, ",");
    const iana = a.herhaling ? ianaZone(a.tijdzone) : null;
    return iana && iana !== zone ? iana : undefined;
  };
  const bewaard = new Map<string, string[]>();
  const reeksen = new Map<string, Afspraak>();
  for (const a of afspraken) {
    if (a.herhaling) reeksen.set(a.id, a);
    const tzid = eigenTzid(a);
    if (tzid && !bewaard.has(tzid)) bewaard.set(tzid, a.zoneblok ?? vtimezone(tzid, leesTijd(a.begin).getFullYear()));
  }
  // Een gewijzigde keer die zelf mee gaat, staat niet ook als EXDATE op de reeks (#98).
  const losGeschreven = new Set(afspraken.filter((a) => a.id.includes("#")).map((a) => a.id));
  for (const z of bewaard.values()) regels.push(...z);
  // Een losse hele dag kan nog naar een oorspronkelijk tijdslot verwijzen.
  const metTijd = afspraken.find((a) => {
    if (!a.heleDag) return !eigenTzid(a);
    const [uid, sleutel] = a.id.split("#");
    return sleutel?.includes("T") && !reeksen.has(uid);
  });
  if (zone && zone !== "UTC" && metTijd && !bewaard.has(zone)) regels.push(...vtimezone(zone, leesTijd(metTijd.begin).getFullYear()));
  const inZone = (naam: string, d: Date, heleDag: boolean) =>
    heleDag ? `${naam};VALUE=DATE:${icsDatum(d)}` : zone === "UTC" ? `${naam}:${icsUtc(d)}` : zone ? `${naam};TZID=${zone}:${icsInZone(d, zone)}` : `${naam}:${icsLokaal(d)}`;
  for (const a of afspraken) {
    const [uid, vervangt] = a.id.split("#");
    if (a.taak) {
      regels.push("BEGIN:VTODO", `UID:${uid}`, `DTSTAMP:${icsUtc(nu)}`);
      if (a.begin) regels.push(inZone("DUE", leesTijd(a.begin), a.heleDag));
      regels.push(`SUMMARY:${escape(a.titel)}`);
      if (a.notitie) regels.push(`DESCRIPTION:${escape(a.notitie)}`);
      regels.push(`STATUS:${a.afgerond ? "COMPLETED" : "NEEDS-ACTION"}`);
      for (const [naam, tekst] of [["COMPLETED", a.afgerond], ["LAST-MODIFIED", a.gewijzigd]] as const) {
        const d = new Date(tekst ?? NaN);
        if (!Number.isNaN(d.getTime())) regels.push(`${naam}:${icsUtc(d)}`);
      }
      regels.push(...(a.extra ?? []), "END:VTODO");
      continue;
    }
    const tzid = eigenTzid(a);
    const tijd = (naam: string, d: Date, heleDag: boolean, bron = a) => {
      const zoneId = bron === a ? tzid : eigenTzid(bron);
      if (!zoneId || heleDag) return inZone(naam, d, heleDag);
      // In een parameter horen komma’s binnen aanhalingstekens, ook bij oude Outlook-zones.
      const zoneParam = /[,:;]/.test(zoneId) ? `"${zoneId}"` : zoneId;
      return `${naam};TZID=${zoneParam}:${icsInZone(d, ianaZone(zoneId) ?? "")}`;
    };
    regels.push("BEGIN:VEVENT", `UID:${uid}`, `DTSTAMP:${icsUtc(nu)}`);
    if (vervangt) {
      // RECURRENCE-ID verwijst naar de oorspronkelijke begintijd, ook als de
      // losse keer tussen het tijdraster en de hele-dagstrook is verplaatst.
      const reeks = reeksen.get(uid);
      const heleDag = reeks?.heleDag ?? !vervangt.includes("T");
      regels.push(tijd("RECURRENCE-ID", leesTijd(vervangt), heleDag, reeks));
    }
    regels.push(tijd("DTSTART", leesTijd(a.begin), a.heleDag), tijd("DTEND", leesTijd(a.eind), a.heleDag));
    // Een afzegging heeft een hogere versie dan de laatste uitnodiging (#104).
    const versie = opties.methode === "CANCEL" ? (a.versie ?? 0) + 1 : a.versie;
    if (versie !== undefined) regels.push(`SEQUENCE:${versie}`);
    regels.push(`SUMMARY:${escape(a.titel)}`);
    if (a.locatie) regels.push(`LOCATION:${escape(a.locatie)}`);
    if (a.notitie) regels.push(`DESCRIPTION:${escape(a.notitie)}`);
    if (a.herhaling) regels.push(`RRULE:${rrule(a.herhaling, a.heleDag ? "datum" : tzid || zone ? "utc" : "zwevend")}`);
    const exdates = (a.uitzonderingen ?? []).filter((u) => !losGeschreven.has(`${uid}#${u}`));
    if (exdates.length) regels.push(...exdates.map((u) => tijd("EXDATE", leesTijd(u), a.heleDag)));
    if (a.losseKeren?.length) regels.push(...a.losseKeren.map((k) => tijd("RDATE", leesTijd(k), a.heleDag)));
    if (a.organisator) regels.push(`ORGANIZER${a.organisatorparams ? `;${a.organisatorparams}` : ""}:mailto:${a.organisator}`);
    for (const d of a.deelnemers ?? []) {
      const status = a.deelnemerstatus?.[d.toLowerCase()];
      const params = a.deelnemerparams?.[d.toLowerCase()];
      if (params) regels.push(`ATTENDEE;${params};PARTSTAT=${status ?? "NEEDS-ACTION"}:mailto:${d}`);
      else regels.push(status ? `ATTENDEE;PARTSTAT=${status}:mailto:${d}` : `ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${d}`);
    }
    const g = new Date(a.gewijzigd);
    if (!Number.isNaN(g.getTime())) regels.push(`LAST-MODIFIED:${icsUtc(g)}`);
    if (opties.methode === "CANCEL") {
      // Een afzegging heeft precies één status: de eigen (zoals voorlopig) vervalt.
      regels.push("STATUS:CANCELLED", ...(a.extra ?? []).filter((r) => leesRegel(r)?.naam !== "STATUS"));
    } else regels.push(...(a.extra ?? []));
    regels.push("END:VEVENT");
  }
  for (const c of opties.componenten ?? []) regels.push(...c);
  regels.push("END:VCALENDAR");
  return regels.map(vouw).join("\r\n") + "\r\n";
}

/** Agenda-uitnodiging of -bestand als e-mailbijlage. */
export function isAgendaBijlage(b: { bestandsnaam: string; inhoudstype: string }) {
  return /\.(ics|ical|ifb|vcs)$/i.test(b.bestandsnaam) || /^(text\/calendar|application\/ics)(\s*;|\s*$)/i.test(b.inhoudstype);
}
