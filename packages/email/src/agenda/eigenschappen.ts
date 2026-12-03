/**
 * Privé, beschikbaarheid, herinnering en kleur van een afspraak. Deze staan als
 * gewone iCalendar-regels (CLASS, TRANSP, VALARM, COLOR) in `Afspraak.extra`, zodat
 * ze zonder omweg mee gaan bij importeren, exporteren en uitnodigen.
 */
import type { Afspraak } from "./model";

export interface Eigenschappen {
  /** Alleen voor de eigenaar zichtbaar (CLASS:PRIVATE). */
  prive: boolean;
  /** Blokkeert de tijd niet (TRANSP:TRANSPARENT). */
  vrij: boolean;
  /** Minuten vóór het begin; null = geen herinnering. */
  herinnering: number | null;
  /** Afwezig (#97): bezet én niet bereikbaar (TRANSP:OPAQUE met X-OPENAEC-AFWEZIG:TRUE). */
  afwezig?: boolean;
  /** Nog niet zeker (STATUS:TENTATIVE). */
  voorlopig?: boolean;
  /** Kleur als CSS-kleurnaam (COLOR, RFC 7986); ontbreekt zonder eigen kleur. */
  kleur?: string;
}

/** De kleuren waaruit het afspraakvenster laat kiezen: sleutel van de naam en CSS-kleurnaam. */
export const KLEUREN = [
  ["red", "crimson"],
  ["orange", "darkorange"],
  ["yellow", "gold"],
  ["green", "seagreen"],
  ["teal", "teal"],
  ["blue", "royalblue"],
  ["purple", "darkorchid"],
  ["gray", "slategray"],
] as const;

/** Eigen regel voor "afwezig"; wie die niet kent, leest alleen TRANSP en ziet de tijd als bezet. */
const AFWEZIG = "X-OPENAEC-AFWEZIG";

const naam = (regel: string) => regel.split(/[:;]/, 1)[0].trim().toUpperCase();
const waarde = (regel: string) => regel.slice(regel.indexOf(":") + 1).trim().toUpperCase();

/** "-PT15M", "-P1D", "PT0S" → minuten vóór het begin; null bij een tijdstip of een trigger na het begin. */
export function triggerMinuten(trigger: string): number | null {
  const m = /^([+-]?)P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(trigger.trim().toUpperCase());
  if (!m) return null;
  const minuten = (+(m[2] ?? 0) * 7 + +(m[3] ?? 0)) * 1440 + +(m[4] ?? 0) * 60 + +(m[5] ?? 0);
  if (m[1] !== "-" && minuten > 0) return null;
  return minuten;
}

export function triggerTekst(minuten: number): string {
  if (minuten <= 0) return "PT0S";
  if (minuten % 1440 === 0) return `-P${minuten / 1440}D`;
  if (minuten % 60 === 0) return `-PT${minuten / 60}H`;
  return `-PT${minuten}M`;
}

/** De regels van `extra` in stukken: losse regels en hele blokken (BEGIN…END). */
function blokken(extra: readonly string[]): string[][] {
  const uit: string[][] = [];
  let open: string[] | null = null;
  let diepte = 0;
  for (const regel of extra) {
    const n = naam(regel);
    if (n === "BEGIN") {
      if (!open) open = [];
      diepte++;
    }
    if (open) open.push(regel);
    else uit.push([regel]);
    if (n === "END" && open && --diepte === 0) {
      uit.push(open);
      open = null;
    }
  }
  if (open) uit.push(open);
  return uit;
}

const isAlarm = (blok: string[]) => naam(blok[0]) === "BEGIN" && waarde(blok[0]) === "VALARM";

/** Minuten van een alarm met een trigger ten opzichte van het begin; anders null. */
function alarmMinuten(blok: string[]): number | null {
  const trigger = blok.find((r) => naam(r) === "TRIGGER");
  if (!trigger || /RELATED=END/i.test(trigger) || /VALUE=DATE-TIME/i.test(trigger)) return null;
  return triggerMinuten(trigger.slice(trigger.indexOf(":") + 1));
}

export function leesEigenschappen(afspraak: Pick<Afspraak, "extra">): Eigenschappen {
  const delen = blokken(afspraak.extra ?? []);
  const los = delen.filter((b) => b.length === 1).map((b) => b[0]);
  const klasse = los.find((r) => naam(r) === "CLASS");
  const transp = los.find((r) => naam(r) === "TRANSP");
  const status = los.find((r) => naam(r) === "STATUS");
  const afwezig = los.find((r) => naam(r) === AFWEZIG);
  const vrij = !!transp && waarde(transp) === "TRANSPARENT";
  const kleur = los.find((r) => naam(r) === "COLOR");
  const kleurnaam = kleur ? waarde(kleur).toLowerCase() : "";
  const alarmen = delen.filter(isAlarm).map(alarmMinuten).filter((m): m is number => m !== null);
  return {
    prive: !!klasse && waarde(klasse) !== "PUBLIC",
    vrij,
    herinnering: alarmen.length ? Math.min(...alarmen) : null,
    // Afwezig is een vorm van bezet: een afspraak die vrij laat, is het niet.
    ...(afwezig && waarde(afwezig) === "TRUE" && !vrij ? { afwezig: true } : {}),
    ...(status && waarde(status) === "TENTATIVE" ? { voorlopig: true } : {}),
    // Alleen een kleurnaam; iets anders komt niet in een stijlregel terecht.
    ...(/^[a-z]+$/.test(kleurnaam) ? { kleur: kleurnaam } : {}),
  };
}

/** De losse regels die van een privé-afspraak nog mee naar buiten gaan; geen omschrijving, link of bijlage. */
const NAAR_BUITEN = new Set(["CLASS", "TRANSP", "STATUS", "SEQUENCE", "COLOR"]);

/**
 * Een privé-afspraak zoals ze naar buiten gaat (#97): alleen titel en tijd, zonder
 * locatie, notitie en de regels en blokken die daarover iets kunnen zeggen. Een
 * afspraak die niet privé is, komt ongewijzigd terug.
 */
export function zonderPriveDetails(afspraak: Afspraak): Afspraak {
  if (!leesEigenschappen(afspraak).prive) return afspraak;
  const { locatie: _locatie, notitie: _notitie, extra, ...rest } = afspraak;
  const over = blokken(extra ?? [])
    .filter((b) => b.length === 1 && NAAR_BUITEN.has(naam(b[0])))
    .map((b) => b[0]);
  return { ...rest, ...(over.length ? { extra: over } : {}) };
}

/**
 * Geeft `extra` terug met de gekozen eigenschappen. Alarmen die de agenda niet
 * zelf kan instellen (op een vast tijdstip of ten opzichte van het einde)
 * blijven ongemoeid, net als alle andere regels.
 */
export function zetEigenschappen(extra: readonly string[] | undefined, e: Eigenschappen): string[] | undefined {
  const uit: string[] = [];
  for (const blok of blokken(extra ?? [])) {
    if (blok.length === 1 && ["CLASS", "TRANSP", "COLOR", AFWEZIG].includes(naam(blok[0]))) continue;
    // Alleen "voorlopig" is hier in te stellen; een andere status (zoals geannuleerd) blijft staan.
    if (blok.length === 1 && naam(blok[0]) === "STATUS" && (e.voorlopig || waarde(blok[0]) === "TENTATIVE")) continue;
    if (isAlarm(blok) && alarmMinuten(blok) !== null) continue;
    uit.push(...blok);
  }
  if (e.prive) uit.push("CLASS:PRIVATE");
  if (e.vrij) uit.push("TRANSP:TRANSPARENT");
  else if (e.afwezig) uit.push("TRANSP:OPAQUE", `${AFWEZIG}:TRUE`);
  if (e.voorlopig) uit.push("STATUS:TENTATIVE");
  if (e.kleur) uit.push(`COLOR:${e.kleur}`);
  if (e.herinnering !== null)
    uit.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Reminder", `TRIGGER:${triggerTekst(e.herinnering)}`, "END:VALARM");
  return uit.length ? uit : undefined;
}
