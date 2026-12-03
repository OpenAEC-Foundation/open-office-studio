/**
 * Thema's van de organisatie (#78, alleen de desktopapp): de themabestanden
 * en de thema's van de presentatiesjablonen in de organisatiemap uit de
 * instellingen. De map wordt uitsluitend gelezen.
 */
import {
  desktop,
  leesMapSjabloon,
  type MapBestand,
} from "../sjablonen/mappen";
import { leesBestandsThema, type Thema } from "./ontwerp";
import { leesThemaBestand, THEMA_BESTAND_MAX } from "./themaBestand";

const THEMA_EXT = ".oos-theme",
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
        : naam.endsWith(SJABLOON_EXT)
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
    if (bestand.toLowerCase().endsWith(THEMA_EXT))
      return leesThemaBestand(bytes);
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
