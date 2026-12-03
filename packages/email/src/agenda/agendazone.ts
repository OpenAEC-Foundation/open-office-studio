/**
 * Weergave en invoer in de agendazone (#101).
 *
 * Afspraken staan als wandklok van dit systeem (zie model.ts). Wijkt de
 * ingestelde agendazone daarvan af, dan tonen het raster en het afspraakvenster
 * de tijden in de agendazone, en gaat wat daar wordt ingevoerd of versleept
 * terug naar de wandklok van het systeem. Een hele dag blijft een datum en
 * verschuift niet.
 *
 * Een "weergavetijd" is een Date waarvan de lokale velden (getHours enz.) de
 * wandklok in de agendazone geven; zo blijven alle rasterberekeningen gelijk.
 */
import { begintijdTekst, leesTijd, plusDagen, voorkomens, type Afspraak, type Voorkomen } from "./model";

const opmakers = new Map<string, Intl.DateTimeFormat | null>();
function opmaker(zone: string) {
  if (!opmakers.has(zone)) {
    try {
      opmakers.set(
        zone,
        new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      );
    } catch {
      opmakers.set(zone, null);
    }
  }
  return opmakers.get(zone)!;
}

/** De wandklok in `zone` op tijdstip `ms`, als UTC-milliseconden gelezen. */
function wandklokMs(ms: number, f: Intl.DateTimeFormat) {
  const d = Object.fromEntries(f.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  return Date.UTC(+d.year, +d.month - 1, +d.day, +d.hour % 24, +d.minute, +d.second);
}

/** De zone van dit systeem volgens Intl. */
export function procesZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

/** Of de weergave moet omrekenen: alleen bij een geldige zone die van die van het systeem afwijkt. */
export function rekentOm(zone: string | null | undefined): zone is string {
  return !!zone && zone !== procesZone() && !!opmaker(zone);
}

/** Tijdstip → weergavetijd met de wandklok van `zone`. */
export function naarWeergave(d: Date, zone: string | null | undefined): Date {
  if (!rekentOm(zone) || Number.isNaN(d.getTime())) return d;
  const w = new Date(wandklokMs(d.getTime(), opmaker(zone)!));
  return new Date(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate(), w.getUTCHours(), w.getUTCMinutes(), w.getUTCSeconds(), d.getMilliseconds());
}

/** Weergavetijd (wandklok in `zone`) → het werkelijke tijdstip. */
export function uitWeergave(d: Date, zone: string | null | undefined): Date {
  if (!rekentOm(zone) || Number.isNaN(d.getTime())) return d;
  const f = opmaker(zone)!;
  const doel = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds());
  // De verschuiving hangt van het tijdstip zelf af (zomertijd): bijstellen tot ze klopt.
  let ms = doel;
  for (let i = 0; i < 3; i++) {
    const volgende = doel - (wandklokMs(ms, f) - ms);
    if (volgende === ms) break;
    ms = volgende;
  }
  // Het dubbele uur bij het einde van de zomertijd: de eerste van de twee, zoals gebruikelijk.
  if (wandklokMs(ms - 3_600_000, f) === doel) ms -= 3_600_000;
  return new Date(ms + d.getMilliseconds());
}

/** Een begin- of eindtekst van een afspraak in de vorm voor de weergave. */
export function tekstNaarWeergave(tekst: string, heleDag: boolean, zone: string | null | undefined): string {
  if (heleDag || !tekst || !rekentOm(zone)) return tekst;
  const d = leesTijd(tekst);
  return Number.isNaN(d.getTime()) ? tekst : begintijdTekst(naarWeergave(d, zone), false);
}

/** Een ingevoerde begin- of eindtekst terug naar de wandklok van het systeem. */
export function tekstUitWeergave(tekst: string, heleDag: boolean, zone: string | null | undefined): string {
  if (heleDag || !tekst || !rekentOm(zone)) return tekst;
  const d = leesTijd(tekst);
  return Number.isNaN(d.getTime()) ? tekst : begintijdTekst(uitWeergave(d, zone), false);
}

/** De afspraak zoals het afspraakvenster haar toont. */
export function afspraakNaarWeergave(a: Afspraak, zone: string | null | undefined): Afspraak {
  if (a.heleDag || !rekentOm(zone)) return a;
  return { ...a, begin: tekstNaarWeergave(a.begin, false, zone), eind: tekstNaarWeergave(a.eind, false, zone) };
}

/** De afspraak uit het afspraakvenster terug in de wandklok van het systeem. */
export function afspraakUitWeergave(a: Afspraak, zone: string | null | undefined): Afspraak {
  if (a.heleDag || !rekentOm(zone)) return a;
  return { ...a, begin: tekstUitWeergave(a.begin, false, zone), eind: tekstUitWeergave(a.eind, false, zone) };
}

const oorsprong = new WeakMap<Voorkomen, Voorkomen>();

/** Een keer met begin en eind als weergavetijd; de sleutel blijft die van de opslag. */
export function keerNaarWeergave(v: Voorkomen, zone: string | null | undefined): Voorkomen {
  if (v.afspraak.heleDag || !rekentOm(zone) || oorsprong.has(v)) return v;
  const w: Voorkomen = { ...v, begin: naarWeergave(v.begin, zone), eind: naarWeergave(v.eind, zone) };
  oorsprong.set(w, v);
  return w;
}

/** De keer zoals die in de opslag staat, ook als `v` een weergave ervan is. */
export function origineleKeer(v: Voorkomen): Voorkomen {
  return oorsprong.get(v) ?? v;
}

/** Een tijd uit het raster terug naar het werkelijke tijdstip; een hele dag blijft staan. */
export function rastertijdUit(d: Date, heleDag: boolean, zone: string | null | undefined): Date {
  return heleDag ? d : uitWeergave(d, zone);
}

/**
 * De keren tussen `van` en `tot` (weergavetijden) zoals het raster ze toont.
 * Zonder omrekening precies `voorkomens`.
 */
export function kerenInWeergave(afspraken: Afspraak[], van: Date, tot: Date, zone: string | null | undefined): Voorkomen[] {
  if (!rekentOm(zone)) return voorkomens(afspraken, van, tot);
  // Ruim zoeken: zones liggen tot ruim een dag uit elkaar.
  return voorkomens(afspraken, plusDagen(van, -2), plusDagen(tot, 2))
    .map((v) => keerNaarWeergave(v, zone))
    .filter((v) => (v.eind > van && v.begin < tot) || (v.begin >= van && v.begin < tot));
}
