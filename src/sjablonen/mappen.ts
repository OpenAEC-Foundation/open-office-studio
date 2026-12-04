/**
 * Sjabloonmappen (#27, alleen de desktopapp): een eigen map en een map van
 * de organisatie, ingesteld bij Instellingen. De sjabloonbestanden uit die
 * mappen (niet uit submappen) staan in de galerij. De desktopkant leest de
 * mappen uit de bewaarde voorkeuren; hier gaat alleen de bron en een
 * bestandsnaam mee. De organisatiemap wordt uitsluitend gelezen.
 */
import type { Soort } from "../editors";
import { ODF_SJABLONEN } from "./odf";
import { SJABLOONFORMAAT } from "./pakket";

export type Mapbron = "eigen" | "organisatie";

/** Een bestand zoals de desktopkant het meldt. */
export interface MapBestand {
  naam: string;
  grootte: number;
  /** Laatst gewijzigd (ms). */
  gewijzigd: number;
}

export interface MapSjabloon {
  bron: Mapbron;
  /** Bestandsnaam in de map, met extensie. */
  bestand: string;
  /** Naam in de galerij: de bestandsnaam zonder extensie. */
  naam: string;
  ext: string;
  soort: Soort;
  datum: number;
}

const SOORT_VAN_EXT: Record<string, Soort> = { dotx: "docx", xltx: "xlsx", potx: "pptx", ...ODF_SJABLONEN };
const MAX_BYTES = 50 * 1024 * 1024;

export const desktop = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** Houdt de bruikbare sjabloonbestanden over, op naam gesorteerd. */
export function alsMapSjablonen(bron: Mapbron, bestanden: MapBestand[]): MapSjabloon[] {
  const lijst: MapSjabloon[] = [];
  for (const b of bestanden) {
    const punt = b.naam.lastIndexOf(".");
    const ext = b.naam.slice(punt + 1).toLowerCase();
    const soort = SOORT_VAN_EXT[ext];
    if (punt < 1 || !soort || b.grootte <= 0 || b.grootte > MAX_BYTES) continue;
    lijst.push({ bron, bestand: b.naam, naam: b.naam.slice(0, punt), ext, soort, datum: b.gewijzigd });
  }
  return lijst.sort((a, b) => a.naam.localeCompare(b.naam, undefined, { numeric: true, sensitivity: "base" }));
}

/** Bestandsnaam voor een sjabloon in de eigen map: zonder tekens die een bestandssysteem weigert. */
export function sjabloonBestandsnaam(naam: string, soort: Soort) {
  const schoon = naam
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.~\s]+|[.\s]+$/g, "")
    .slice(0, 120)
    .trim();
  return `${schoon || "sjabloon"}.${SJABLOONFORMAAT[soort]}`;
}

/** De sjablonen uit een ingestelde map; leeg in de browser, zonder map of als de map niet te lezen is. */
export async function mapSjablonen(bron: Mapbron): Promise<MapSjabloon[]> {
  if (!desktop()) return [];
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    return alsMapSjablonen(bron, await invoke<MapBestand[]>("sjabloonmap_lijst", { bron }));
  } catch (e) {
    console.warn("Sjabloonmap niet gelezen:", e);
    return [];
  }
}

export async function leesMapSjabloon(s: Pick<MapSjabloon, "bron" | "bestand">) {
  const { invoke } = await import("@tauri-apps/api/core");
  return new Uint8Array(await invoke<ArrayBuffer>("sjabloonmap_lees", { bron: s.bron, naam: s.bestand }));
}

/** Bewaart een sjabloon in de eigen map; geeft de gebruikte bestandsnaam (een bestaand bestand blijft staan). */
export async function bewaarInSjabloonmap(naam: string, soort: Soort, bytes: Uint8Array) {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<string>("sjabloonmap_bewaar", bytes, {
    headers: { "x-office-naam": encodeURIComponent(sjabloonBestandsnaam(naam, soort)) },
  });
}
