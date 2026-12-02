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

export type Agendaweergave = "dag" | "werkweek" | "week" | "maand";

export interface AgendaStand {
  weergave: Agendaweergave;
  datum: string;
}

/** Laatste weergave en datum (#95: onthouden). */
export function leesStand(): AgendaStand | null {
  try {
    const v = JSON.parse(localStorage.getItem(WEERGAVE) ?? "null");
    return v && typeof v.datum === "string" && ["dag", "werkweek", "week", "maand"].includes(v.weergave) ? v : null;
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
