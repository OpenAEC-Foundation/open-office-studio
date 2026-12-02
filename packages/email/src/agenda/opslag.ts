/**
 * Lokale agenda: afspraken in de opslag van deze browser of webview. Elke
 * wijziging wordt meteen bewaard (geen apart opslaan, dus niets kwijt na een
 * crash). Een externe bron (CalDAV, JMAP, iCal-abonnement) kan later naast deze
 * lokale agenda komen via dezelfde vorm.
 */
import type { Afspraak } from "./model";

const SLEUTEL = "openaec-agenda-lokaal";
const WEERGAVE = "openaec-agenda-weergave";

export function leesAfspraken(): Afspraak[] {
  try {
    const waarde = JSON.parse(localStorage.getItem(SLEUTEL) ?? "[]");
    return Array.isArray(waarde) ? waarde.filter((a): a is Afspraak => !!a && typeof a.id === "string" && typeof a.begin === "string") : [];
  } catch {
    return [];
  }
}

/** Bewaart de lijst; false als de opslag vol of geblokkeerd is. */
export function bewaarAfspraken(afspraken: Afspraak[]): boolean {
  try {
    localStorage.setItem(SLEUTEL, JSON.stringify(afspraken));
    return true;
  } catch {
    return false;
  }
}

export interface Samenvoeging {
  lijst: Afspraak[];
  nieuw: number;
  bijgewerkt: number;
  ongewijzigd: number;
  verwijderd: number;
}

/**
 * Voegt geïmporteerde afspraken samen op UID: een bekende UID wordt bijgewerkt
 * (een nieuwere uitnodiging vervangt de oude), afgezegde UID's verdwijnen.
 */
export function voegSamen(huidig: Afspraak[], erbij: Afspraak[], afgezegd: string[] = []): Samenvoeging {
  const uit: Samenvoeging = { lijst: [...huidig], nieuw: 0, bijgewerkt: 0, ongewijzigd: 0, verwijderd: 0 };
  for (const a of erbij) {
    const i = uit.lijst.findIndex((b) => b.id === a.id);
    if (i < 0) {
      uit.lijst.push(a);
      uit.nieuw++;
    } else if (JSON.stringify({ ...uit.lijst[i], gewijzigd: "" }) === JSON.stringify({ ...a, gewijzigd: "" })) {
      uit.ongewijzigd++;
    } else {
      uit.lijst[i] = a;
      uit.bijgewerkt++;
    }
  }
  if (afgezegd.length) {
    const weg = new Set(afgezegd);
    const voor = uit.lijst.length;
    uit.lijst = uit.lijst.filter((a) => !weg.has(a.id.split("#")[0]));
    uit.verwijderd = voor - uit.lijst.length;
  }
  return uit;
}

export interface Importvoorbeeld extends Samenvoeging {
  /** De eerste titels van nieuwe en bijgewerkte afspraken. */
  titels: string[];
  /** Hoeveel nieuwe en bijgewerkte afspraken niet bij de titels staan. */
  meer: number;
}

/** Wat een import zou doen (#100): de samenvoeging van alle bestanden, nog zonder iets te bewaren. */
export function importVoorbeeld(huidig: Afspraak[], bestanden: { afspraken: Afspraak[]; afgezegd?: string[] }[], aantalTitels = 5): Importvoorbeeld {
  const uit: Samenvoeging = { lijst: huidig, nieuw: 0, bijgewerkt: 0, ongewijzigd: 0, verwijderd: 0 };
  for (const b of bestanden) {
    const s = voegSamen(uit.lijst, b.afspraken, b.afgezegd);
    uit.lijst = s.lijst;
    uit.nieuw += s.nieuw;
    uit.bijgewerkt += s.bijgewerkt;
    uit.ongewijzigd += s.ongewijzigd;
    uit.verwijderd += s.verwijderd;
  }
  // Nieuw of bijgewerkt: wat in de uitkomst staat en niet al in de agenda stond.
  const anders = uit.lijst.filter((a) => !huidig.includes(a));
  return { ...uit, titels: anders.slice(0, aantalTitels).map((a) => a.titel), meer: Math.max(0, anders.length - aantalTitels) };
}

export type Agendaweergave = "dag" | "werkweek" | "week" | "maand";

export interface AgendaStand {
  weergave: Agendaweergave;
  datum: string;
  /** Standaardtijdzone van de agenda (IANA); ontbreekt als de systeemzone geldt (#101). */
  zone?: string;
}

/** Laatste weergave en datum (#95: onthouden). */
export function leesStand(): AgendaStand | null {
  try {
    const v = JSON.parse(localStorage.getItem(WEERGAVE) ?? "null");
    if (!v || typeof v.datum !== "string" || !["dag", "werkweek", "week", "maand"].includes(v.weergave)) return null;
    return { weergave: v.weergave, datum: v.datum, ...(typeof v.zone === "string" && v.zone ? { zone: v.zone } : {}) };
  } catch {
    return null;
  }
}

export function bewaarStand(stand: AgendaStand) {
  try {
    localStorage.setItem(WEERGAVE, JSON.stringify(stand));
  } catch {
    // Alleen voor deze sessie.
  }
}
