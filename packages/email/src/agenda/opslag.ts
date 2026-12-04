/**
 * Lokale agenda: afspraken in de opslag van deze browser of webview. Elke
 * wijziging wordt meteen bewaard (geen apart opslaan, dus niets kwijt na een
 * crash). Een externe bron (CalDAV, JMAP, iCal-abonnement) kan later naast deze
 * lokale agenda komen via dezelfde vorm.
 */
import type { IcsAntwoord, IcsUitkomst } from "./ics";
import type { Afspraak } from "./model";

const SLEUTEL = "openaec-agenda-lokaal";
const WEERGAVE = "openaec-agenda-weergave";
const KALENDERS = "openaec-agenda-kalenders";

/** Een lokale agenda in het zijpaneel (#99): naam, kleur en of ze getoond wordt. */
export type CaldavOnderdeel = "VEVENT" | "VTODO";

export interface Kalender {
  id: string;
  /** Leeg = de standaardnaam in de taal van de gebruiker. */
  naam: string;
  /** CSS-kleurnaam; ontbreekt bij de standaardkleur. */
  kleur?: string;
  verborgen?: boolean;
  /** Een agenda op een CalDAV-server (#103): het account en het adres van de verzameling. */
  caldav?: { account: string; href: string; onderdelen?: CaldavOnderdeel[] };
}

/** De agenda's, altijd minstens één; afspraken zonder (bekende) agenda horen bij de eerste. */
export function leesKalenders(): Kalender[] {
  let uit: Kalender[] = [];
  try {
    const waarde = JSON.parse(localStorage.getItem(KALENDERS) ?? "[]");
    if (Array.isArray(waarde))
      uit = waarde
        .filter((k) => !!k && typeof k.id === "string" && k.id)
        .map((k) => ({
          id: k.id,
          naam: typeof k.naam === "string" ? k.naam : "",
          // Alleen een kleurnaam; iets anders komt niet in een stijlregel terecht.
          ...(typeof k.kleur === "string" && /^[a-z]+$/.test(k.kleur) ? { kleur: k.kleur } : {}),
          ...(k.verborgen === true ? { verborgen: true } : {}),
          ...(typeof k.caldav?.account === "string" && typeof k.caldav?.href === "string" && /^https:\/\//.test(k.caldav.href) ? { caldav: { account: k.caldav.account, href: k.caldav.href,
            ...(Array.isArray(k.caldav.onderdelen) && k.caldav.onderdelen.some((c: unknown) => c === "VEVENT" || c === "VTODO")
              ? { onderdelen: k.caldav.onderdelen.filter((c: unknown) => c === "VEVENT" || c === "VTODO") }
              : {}),
          } } : {}),
        }));
  } catch {
    // Onleesbaar: verder met de standaardagenda.
  }
  return uit.length ? uit : [{ id: "lokaal", naam: "" }];
}

export function bewaarKalenders(kalenders: Kalender[]): boolean {
  try {
    localStorage.setItem(KALENDERS, JSON.stringify(kalenders));
    return true;
  } catch {
    return false;
  }
}

/** De agenda van een afspraak; een onbekende of ontbrekende verwijzing valt op de eerste. */
export function kalenderVan(afspraak: Pick<Afspraak, "kalender">, kalenders: Kalender[]): Kalender {
  return kalenders.find((k) => k.id === afspraak.kalender) ?? kalenders[0];
}

/** De afspraken van de agenda's die aangevinkt zijn. */
export function zichtbareAfspraken(afspraken: Afspraak[], kalenders: Kalender[]): Afspraak[] {
  return kalenders.some((k) => k.verborgen) ? afspraken.filter((a) => !kalenderVan(a, kalenders).verborgen) : afspraken;
}

/**
 * Haalt een agenda weg; haar afspraken verhuizen naar de eerste die overblijft.
 * De laatste agenda blijft staan: dan komt alles ongewijzigd terug.
 */
export function zonderKalender(afspraken: Afspraak[], kalenders: Kalender[], id: string): { afspraken: Afspraak[]; kalenders: Kalender[]; verhuisd: number } {
  const over = kalenders.filter((k) => k.id !== id);
  if (!over.length || over.length === kalenders.length) return { afspraken, kalenders, verhuisd: 0 };
  const vanDeze = (a: Afspraak) => kalenderVan(a, kalenders).id === id;
  const verhuisd = afspraken.filter(vanDeze).length;
  return { afspraken: verhuisd ? afspraken.map((a) => (vanDeze(a) ? { ...a, kalender: over[0].id } : a)) : afspraken, kalenders: over, verhuisd };
}

/** Zet geïmporteerde afspraken in een agenda; wat al in de lijst staat, blijft in zijn eigen agenda. */
export function inKalender(huidig: Afspraak[], erbij: Afspraak[], id: string): Afspraak[] {
  return erbij.map((a) => {
    const bestaand = huidig.find((b) => b.id === a.id);
    const kalender = bestaand ? bestaand.kalender : id;
    return kalender ? { ...a, kalender } : a;
  });
}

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
 * (een nieuwere uitnodiging vervangt de oude), afgezegde UID's verdwijnen. Een
 * antwoord van een deelnemer zet alleen diens status op de afspraak met die UID.
 */
export function voegSamen(huidig: Afspraak[], erbij: Afspraak[], afgezegd: string[] = [], antwoorden: IcsAntwoord[] = [], bericht: Pick<IcsUitkomst, "methode" | "afzegversies"> = {}): Samenvoeging {
  const uit: Samenvoeging = { lijst: [...huidig], nieuw: 0, bijgewerkt: 0, ongewijzigd: 0, verwijderd: 0 };
  for (const a of erbij) {
    const i = uit.lijst.findIndex((b) => b.id === a.id);
    if (i < 0) {
      uit.lijst.push(a);
      uit.nieuw++;
    } else if (bericht.methode === "REQUEST" && (a.versie ?? 0) < (uit.lijst[i].versie ?? 0)) {
      uit.ongewijzigd++;
    } else if (JSON.stringify({ ...uit.lijst[i], gewijzigd: "" }) === JSON.stringify({ ...a, gewijzigd: "" })) {
      uit.ongewijzigd++;
    } else {
      uit.lijst[i] = a;
      uit.bijgewerkt++;
    }
  }
  for (const w of antwoorden) {
    const i = uit.lijst.findIndex((b) => b.id === w.uid);
    const sleutel = w.adres.toLowerCase();
    if (i < 0) continue;
    const afspraak = uit.lijst[i];
    if ((w.versie ?? 0) !== (afspraak.versie ?? 0) || afspraak.deelnemerstatus?.[sleutel] === w.status) continue;
    if (!afspraak.deelnemers?.some((d) => d.toLowerCase() === sleutel)) continue;
    uit.lijst[i] = { ...uit.lijst[i], deelnemerstatus: { ...uit.lijst[i].deelnemerstatus, [sleutel]: w.status } };
    uit.bijgewerkt++;
  }
  if (afgezegd.length) {
    // Een afzegging van één keer (uid#keer) haalt alleen die keer weg: de reeks slaat haar over en een losgemaakte keer verdwijnt (#98).
    const geldig = afgezegd.filter((id) => {
      const versie = bericht.afzegversies?.get(id);
      if (versie === undefined) return true;
      const reeks = id.split("#")[0];
      return !uit.lijst.some((a) => (a.id === id || a.id === reeks || (id === reeks && a.id.startsWith(reeks + "#"))) && (a.versie ?? 0) > versie);
    });
    const keren = geldig.filter((id) => id.includes("#"));
    const weg = new Set(geldig.filter((id) => !id.includes("#")));
    const voor = uit.lijst.length;
    uit.lijst = uit.lijst.filter((a) => !weg.has(a.id.split("#")[0]) && !keren.includes(a.id));
    uit.verwijderd = voor - uit.lijst.length;
    for (const id of keren) {
      const [uid, keer] = [id.slice(0, id.indexOf("#")), id.slice(id.indexOf("#") + 1)];
      const i = uit.lijst.findIndex((a) => a.id === uid && !!a.herhaling);
      if (i < 0 || uit.lijst[i].uitzonderingen?.includes(keer)) continue;
      uit.lijst[i] = { ...uit.lijst[i], uitzonderingen: [...(uit.lijst[i].uitzonderingen ?? []), keer] };
      uit.verwijderd++;
    }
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
export function importVoorbeeld(huidig: Afspraak[], bestanden: (Pick<IcsUitkomst, "afspraken"> & Partial<IcsUitkomst>)[], aantalTitels = 5): Importvoorbeeld {
  const uit: Samenvoeging = { lijst: huidig, nieuw: 0, bijgewerkt: 0, ongewijzigd: 0, verwijderd: 0 };
  for (const b of bestanden) {
    const s = voegSamen(uit.lijst, b.afspraken, b.afgezegd, b.antwoorden, b);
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
  /** Breedte van het zijpaneel in beeldpunten; ontbreekt bij de standaardbreedte (#99). */
  zijbreedte?: number;
}

export const ZIJBREEDTE = 236;

/** Het zijpaneel blijft bruikbaar smal en laat het raster ruimte. */
const COMPONENTEN = "openaec-agenda-componenten";

/** Onderdelen die de agenda niet toont (VJOURNAL, VFREEBUSY …), per agenda bewaard zodat ze bij exporteren terugkomen (#100). */
export function leesComponenten(): Record<string, string[][]> {
  try {
    const waarde = JSON.parse(localStorage.getItem(COMPONENTEN) ?? "{}");
    return waarde && typeof waarde === "object" && !Array.isArray(waarde) ? waarde : {};
  } catch {
    return {};
  }
}

/** Voegt onderdelen uit een import toe aan een agenda; een onderdeel met dezelfde UID vervangt het oude. */
export function voegComponentenToe(kalender: string, erbij: string[][]): void {
  if (!erbij.length) return;
  const alle = leesComponenten();
  const uid = (c: string[]) => c.find((r) => /^UID[:;]/i.test(r)) ?? c.join("\n");
  const nieuw = new Map((alle[kalender] ?? []).map((c) => [uid(c), c]));
  for (const c of erbij) nieuw.set(uid(c), c);
  alle[kalender] = [...nieuw.values()];
  try {
    localStorage.setItem(COMPONENTEN, JSON.stringify(alle));
  } catch {
    // Vol of geblokkeerd: de afspraken zelf zijn al bewaard.
  }
}

/** De bewaarde onderdelen van de gegeven agenda's, of van alle agenda's zonder lijst. */
export function componentenVoor(kalenders?: string[]): string[][] {
  const alle = leesComponenten();
  return (kalenders ?? Object.keys(alle)).flatMap((k) => alle[k] ?? []);
}

export function begrensZijbreedte(breedte: number): number {
  return Math.round(Math.min(480, Math.max(180, breedte)));
}

/** Laatste weergave en datum (#95: onthouden). */
export function leesStand(): AgendaStand | null {
  try {
    const v = JSON.parse(localStorage.getItem(WEERGAVE) ?? "null");
    if (!v || typeof v.datum !== "string" || !["dag", "werkweek", "week", "maand"].includes(v.weergave)) return null;
    return {
      weergave: v.weergave,
      datum: v.datum,
      ...(typeof v.zone === "string" && v.zone ? { zone: v.zone } : {}),
      ...(typeof v.zijbreedte === "number" && Number.isFinite(v.zijbreedte) ? { zijbreedte: begrensZijbreedte(v.zijbreedte) } : {}),
    };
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
