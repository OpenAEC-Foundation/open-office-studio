/**
 * Agenda's op abonnement (#102): een iCalendar-adres dat alleen gelezen wordt.
 * De afspraken staan in een eigen tussenopslag per abonnement, zodat ze zonder
 * verbinding te zien blijven en nooit in de lokale agenda terechtkomen. Een
 * besloten agenda kan in de desktopapp met een gebruikersnaam en wachtwoord; het
 * wachtwoord staat alleen in de sleutelhanger van het besturingssysteem.
 */
import { isDesktop, roep } from "./desktop";
import { leesIcs } from "./ics";
import type { Afspraak } from "./model";
import type { Kalender } from "./opslag";

const ABONNEMENTEN = "openaec-agenda-abonnementen";
const TUSSENOPSLAG = "openaec-agenda-abonnement:";

/** Om de hoeveel tijd een open agenda haar agenda's van een server opnieuw ophaalt. */
export const VERVERS_ELKE = 30 * 60_000;

/** De keuzes voor het verversen van een abonnement, in minuten. */
export const INTERVALLEN = [15, 30, 60, 360, 1440] as const;
const STANDAARD_INTERVAL = 30;

/** Aanmelding bij een besloten agenda: de sleutel van het wachtwoord in de sleutelhanger en de gebruikersnaam. */
export interface Aanmelding {
  account: string;
  gebruiker: string;
}

/** Waarom ophalen mislukte: geen verbinding of geweigerd, een HTTP-status, geen agenda, of opslag vol. */
export type AbonnementFout = "netwerk" | `status:${number}` | "inhoud" | "opslag";

export interface Abonnement extends Kalender {
  /** Altijd https, zonder inloggegevens. */
  adres: string;
  /** Laatste geslaagde keer ophalen (ISO 8601, UTC). */
  ververst?: string;
  /** De laatste fout; verdwijnt bij een geslaagde keer. */
  fout?: AbonnementFout;
  /** Om de hoeveel minuten verversen (een van INTERVALLEN); ontbreekt = elk half uur. */
  interval?: number;
  /** Gebruikersnaam van een besloten agenda (alleen in de desktopapp); het wachtwoord staat in de sleutelhanger. */
  gebruiker?: string;
}

/** De sleutel waaronder het wachtwoord van een abonnement in de sleutelhanger staat. */
export function kluisId(id: string): string {
  return id.split("@")[0].replace(/[^A-Za-z0-9_-]/g, "").slice(0, 80);
}

/** De aanmelding van een abonnement; ontbreekt bij een openbare agenda. */
export function aanmeldingVan(a: Pick<Abonnement, "id" | "gebruiker">): Aanmelding | undefined {
  return a.gebruiker ? { account: kluisId(a.id), gebruiker: a.gebruiker } : undefined;
}

/** Is het abonnement aan de beurt? `laatstePoging` is het tijdstip (ms) van de vorige keer ophalen in deze sessie. */
export function aanDeBeurt(a: Pick<Abonnement, "interval">, laatstePoging: number | undefined, nu: number): boolean {
  return laatstePoging === undefined || nu - laatstePoging >= (a.interval ?? STANDAARD_INTERVAL) * 60_000;
}

/**
 * Maakt van de invoer een adres om op te halen: webcal wordt https. Gewoon http,
 * een adres met inloggegevens en al het andere worden geweigerd (null).
 */
export function abonnementAdres(invoer: string): string | null {
  const tekst = invoer.trim().replace(/^webcals?:\/\//i, "https://");
  if (!/^https:\/\//i.test(tekst)) return null;
  try {
    const url = new URL(tekst);
    return url.protocol === "https:" && url.hostname && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

/** De naam als de gebruiker er geen geeft: de server van het adres. */
export function naamUitAdres(adres: string): string {
  try {
    return new URL(adres).hostname;
  } catch {
    return adres;
  }
}

export function leesAbonnementen(): Abonnement[] {
  try {
    const waarde = JSON.parse(localStorage.getItem(ABONNEMENTEN) ?? "[]");
    if (!Array.isArray(waarde)) return [];
    return waarde
      .filter((k) => !!k && typeof k.id === "string" && k.id && typeof k.adres === "string" && abonnementAdres(k.adres) === k.adres)
      .map((k) => ({
        id: k.id,
        naam: typeof k.naam === "string" ? k.naam : "",
        adres: k.adres,
        ...(typeof k.kleur === "string" && /^[a-z]+$/.test(k.kleur) ? { kleur: k.kleur } : {}),
        ...(k.verborgen === true ? { verborgen: true } : {}),
        ...(typeof k.ververst === "string" ? { ververst: k.ververst } : {}),
        ...(typeof k.fout === "string" && /^(netwerk|inhoud|opslag|status:\d+)$/.test(k.fout) ? { fout: k.fout as AbonnementFout } : {}),
        ...((INTERVALLEN as readonly number[]).includes(k.interval) ? { interval: k.interval } : {}),
        ...(typeof k.gebruiker === "string" && k.gebruiker ? { gebruiker: k.gebruiker } : {}),
      }));
  } catch {
    return [];
  }
}

export function bewaarAbonnementen(abonnementen: Abonnement[]): boolean {
  try {
    localStorage.setItem(ABONNEMENTEN, JSON.stringify(abonnementen));
    return true;
  } catch {
    return false;
  }
}

/** De laatst opgehaalde afspraken van een abonnement; leeg als er nog niets is. */
export function leesTussenopslag(id: string): Afspraak[] {
  try {
    const waarde = JSON.parse(localStorage.getItem(TUSSENOPSLAG + id) ?? "[]");
    return Array.isArray(waarde) ? waarde.filter((a): a is Afspraak => !!a && typeof a.id === "string" && typeof a.begin === "string").map((a) => ({ ...a, kalender: id, alleenLezen: true })) : [];
  } catch {
    return [];
  }
}

function bewaarTussenopslag(id: string, afspraken: Afspraak[]): boolean {
  try {
    localStorage.setItem(TUSSENOPSLAG + id, JSON.stringify(afspraken));
    return true;
  } catch {
    return false;
  }
}

/** Opzeggen: de tussenopslag van het abonnement gaat weg. */
export function wisTussenopslag(id: string) {
  try {
    localStorage.removeItem(TUSSENOPSLAG + id);
  } catch {
    // Niets te wissen.
  }
}

/**
 * Afspraken uit een abonnement: alleen-lezen, in de agenda van het abonnement en
 * met een eigen voorvoegsel, zodat een UID die ook lokaal bestaat niet botst.
 */
export function alsAbonnement(id: string, afspraken: Afspraak[]): Afspraak[] {
  return afspraken.map((a) => ({ ...a, id: `${id}:${a.id}`, kalender: id, alleenLezen: true }));
}

type Haal = (adres: string, opties: RequestInit) => Promise<Pick<Response, "ok" | "status" | "url" | "text">>;

/**
 * Ophalen in de desktopapp: de schil haalt het adres op (alleen https, zonder
 * inloggegevens in het adres, met een grens aan grootte en tijd), want het
 * inhoudsbeleid staat de webview geen verzoek naar een andere server toe. Met
 * een aanmelding haalt de schil het wachtwoord zelf uit de sleutelhanger.
 */
export async function haalViaSchil(adres: string, schil: typeof roep = roep, aanmelding?: Aanmelding): ReturnType<Haal> {
  const uit = await schil<{ status: number; tekst: string; url: string }>("agenda_haal_ics", { url: adres, ...aanmelding });
  return { ok: uit.status >= 200 && uit.status < 300, status: uit.status, url: uit.url, text: async () => uit.tekst };
}

/** Ophalen zoals het hier kan: in de desktopapp via de schil (met aanmelding als die er is), anders rechtstreeks en altijd zonder. */
const haalMet =
  (aanmelding?: Aanmelding): Haal =>
  (a, o) =>
    isDesktop() ? haalViaSchil(a, roep, aanmelding) : fetch(a, o);
const standaardHaal = haalMet();

/** Proef voor het abonneren (#102): haalt het adres één keer op en geeft het aantal afspraken en taken. Gooit een AbonnementFout. */
export async function testAbonnement(adres: string, aanmelding?: Aanmelding, haal: Haal = haalMet(aanmelding)): Promise<number> {
  return (await haalAbonnement(adres, haal)).length;
}

/**
 * Haalt het adres op, zonder cookies of andere inloggegevens, en leest de
 * afspraken. Gooit een AbonnementFout. Een server die verzoeken van een andere
 * herkomst weigert, is in de browser niet te onderscheiden van geen verbinding:
 * "netwerk". In de desktopapp haalt de schil het adres op.
 */
export async function haalAbonnement(adres: string, haal: Haal = standaardHaal): Promise<Afspraak[]> {
  let antwoord: Awaited<ReturnType<Haal>>;
  try {
    antwoord = await haal(adres, { credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", headers: { Accept: "text/calendar, text/plain;q=0.8" } });
  } catch {
    throw "netwerk" satisfies AbonnementFout;
  }
  // Een doorverwijzing naar gewoon http telt als geweigerd.
  if (antwoord.url && !/^https:\/\//i.test(antwoord.url)) throw "netwerk" satisfies AbonnementFout;
  if (!antwoord.ok) throw `status:${antwoord.status}` satisfies AbonnementFout;
  let tekst: string;
  try {
    tekst = await antwoord.text();
  } catch {
    throw "netwerk" satisfies AbonnementFout;
  }
  if (!/^BEGIN:VCALENDAR/im.test(tekst)) throw "inhoud" satisfies AbonnementFout;
  return leesIcs(tekst).afspraken;
}

/**
 * Ververst één abonnement. Bij succes: nieuwe afspraken, tijdstip bijgewerkt en
 * de fout weg. Bij een fout blijven tijdstip en tussenopslag staan (`afspraken`
 * is dan null) en staat de fout bij het abonnement.
 */
export async function ververs(abonnement: Abonnement, nu: Date = new Date(), haal?: Haal): Promise<{ abonnement: Abonnement; afspraken: Afspraak[] | null }> {
  const { fout: _oud, ...rest } = abonnement;
  try {
    const afspraken = alsAbonnement(abonnement.id, await haalAbonnement(abonnement.adres, haal ?? haalMet(aanmeldingVan(abonnement))));
    const bewaard = bewaarTussenopslag(abonnement.id, afspraken);
    return { abonnement: { ...rest, ververst: nu.toISOString(), ...(bewaard ? {} : { fout: "opslag" as const }) }, afspraken };
  } catch (fout) {
    const code = typeof fout === "string" && /^(netwerk|inhoud|status:\d+)$/.test(fout) ? (fout as AbonnementFout) : "netwerk";
    return { abonnement: { ...rest, fout: code }, afspraken: null };
  }
}
