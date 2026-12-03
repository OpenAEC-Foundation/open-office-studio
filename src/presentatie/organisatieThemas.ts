/**
 * Thema's van de organisatie (#78). In de desktopapp de themabestanden en de
 * thema's van de presentatiesjablonen in de organisatiemap uit de
 * instellingen (de map wordt uitsluitend gelezen). Daarnaast, ook in de
 * browser, de themabestanden die de gebruiker zelf aan de lijst toevoegt;
 * die worden in de browseropslag bewaard.
 */
import {
  desktop,
  leesMapSjabloon,
  type MapBestand,
} from "../sjablonen/mappen";
import {
  leesBestandsThema,
  leesThmx,
  valideerThema,
  type Thema,
} from "./ontwerp";
import { leesThemaBestand, THEMA_BESTAND_MAX } from "./themaBestand";

const THEMA_EXT = ".oos-theme",
  THMX_EXT = ".thmx",
  SJABLOON_EXT = ".potx";
const SJABLOON_MAX = 50 * 1024 * 1024,
  MAX_AANTAL = 30;

/** De bestanden waar een thema uit te halen is, op naam gesorteerd. */
export function themaBestanden(bestanden: MapBestand[]): string[] {
  return bestanden
    .filter((b) => {
      const naam = b.naam.toLowerCase();
      const max = naam.endsWith(THEMA_EXT)
        ? THEMA_BESTAND_MAX
        : naam.endsWith(SJABLOON_EXT) || naam.endsWith(THMX_EXT)
          ? SJABLOON_MAX
          : 0;
      return b.grootte > 0 && b.grootte <= max;
    })
    .map((b) => b.naam)
    .sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }),
    )
    .slice(0, MAX_AANTAL);
}

/** Het thema uit een bestand; een sjabloon geeft zijn thema onder de bestandsnaam. Niets bij een onleesbaar bestand. */
export function themaUitBestand(
  bestand: string,
  bytes: Uint8Array,
): Thema | undefined {
  try {
    const laag = bestand.toLowerCase();
    if (laag.endsWith(THEMA_EXT)) return leesThemaBestand(bytes);
    if (laag.endsWith(THMX_EXT)) return leesThmx(bytes);
    const thema = leesBestandsThema(bytes);
    return (
      thema && { ...thema, naam: bestand.slice(0, -SJABLOON_EXT.length) }
    );
  } catch {
    return undefined;
  }
}

/** De thema's uit de organisatiemap; leeg in de browser, zonder map of als de map niet te lezen is. */
export async function organisatieThemas(): Promise<Thema[]> {
  if (!desktop()) return [];
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const lijst: Thema[] = [];
    for (const bestand of themaBestanden(
      await invoke<MapBestand[]>("sjabloonmap_lijst", { bron: "organisatie" }),
    )) {
      const thema = await leesMapSjabloon({ bron: "organisatie", bestand })
        .then((bytes) => themaUitBestand(bestand, bytes))
        .catch(() => undefined);
      if (thema) lijst.push(thema);
    }
    return lijst;
  } catch (e) {
    console.warn("Organisatiethema's niet gelezen:", e);
    return [];
  }
}

/** Bestandssoorten die als organisatiethema toe te voegen zijn. */
export const THEMA_ACCEPT = `${THEMA_EXT},${THMX_EXT},${SJABLOON_EXT}`;
/** Grootste bestand dat als organisatiethema wordt gelezen. */
export const TOEVOEG_MAX = SJABLOON_MAX;
const OPSLAG = "oos.presentatie.organisatiethemas.v1";

/** De zelf toegevoegde organisatiethema's uit de browseropslag; leeg als die niet te lezen is. */
export function bewaardeOrganisatieThemas(): Thema[] {
  try {
    const waarde: unknown = JSON.parse(localStorage.getItem(OPSLAG) ?? "[]");
    if (!Array.isArray(waarde)) return [];
    return waarde.slice(0, MAX_AANTAL).flatMap((t) => {
      try {
        return [valideerThema(t as Thema)];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}
function schrijf(lijst: Thema[]) {
  localStorage.setItem(OPSLAG, JSON.stringify(lijst));
  return lijst;
}
/**
 * Lees een gekozen themabestand en zet het thema in de bewaarde lijst; een
 * thema met dezelfde naam wordt vervangen. Geeft de nieuwe lijst, of niets
 * als het bestand geen thema bevat. Gooit als de opslag niet schrijfbaar is.
 */
export function voegOrganisatieThemaToe(
  bestand: string,
  bytes: Uint8Array,
): Thema[] | undefined {
  const thema = themaUitBestand(bestand, bytes);
  if (!thema) return undefined;
  const naam = thema.naam.trim().toLowerCase();
  return schrijf(
    [
      ...bewaardeOrganisatieThemas().filter(
        (t) => t.naam.trim().toLowerCase() !== naam,
      ),
      thema,
    ].slice(-MAX_AANTAL),
  );
}
/** Haal een zelf toegevoegd organisatiethema uit de lijst. */
export function verwijderOrganisatieThema(naam: string): Thema[] {
  return schrijf(bewaardeOrganisatieThemas().filter((t) => t.naam !== naam));
}
