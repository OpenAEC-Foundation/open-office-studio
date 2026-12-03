/**
 * Grootte van een werkmap vóór het openen: boven een ondergrens vraagt de
 * openroute of de gebruiker toch wil openen, boven een bovengrens weigert ze
 * met een duidelijke melding in plaats van vast te lopen of te crashen.
 */
import { unzipSync } from "fflate";

const MB = 1024 * 1024;

/*
 * De grenzen zijn voorzichtig gekozen en niet op een reeks machines gemeten.
 * Ze volgen uit hoe de editor laadt: het bestand staat geheel in het geheugen
 * en ieder werkbladonderdeel wordt uitgepakt en als één tekst ontleed.
 * - Vragen gebeurt ruim onder het punt waar laden merkbaar traag wordt, zodat
 *   de gebruiker de keuze houdt; een onterechte vraag kost één klik.
 * - Weigeren gebeurt pas waar openen vrijwel zeker mislukt: werkbladgegevens
 *   van die omvang passen niet meer in één tekst van de scriptomgeving en een
 *   bestand van die omvang wordt onderweg meermaals in het geheugen gekopieerd.
 */
/** Bestandsgrootte waarboven eerst gevraagd wordt. */
export const VRAAG_BESTAND = 50 * MB;
/** Bestandsgrootte waarboven niet geopend wordt. */
export const WEIGER_BESTAND = 500 * MB;
/** Uitgepakte werkbladgegevens (XLSX) waarboven eerst gevraagd wordt. */
export const VRAAG_BLADEN = 150 * MB;
/** Uitgepakte werkbladgegevens (XLSX) waarboven niet geopend wordt. */
export const WEIGER_BLADEN = 1024 * MB;
/** Ruwe schatting: een gevulde cel beslaat ongeveer zoveel bytes werkblad-XML. */
export const BYTES_PER_CEL = 30;

export interface Werkmapgrootte {
  besluit: "open" | "vraag" | "weiger";
  /** Welke maat de grens overschreed; bepaalt de melding. */
  reden: "bestand" | "bladen" | null;
  /** Geschat aantal cellen; 0 als het niet uit het pakket te bepalen is. */
  cellen: number;
}

/** Schatting van het aantal cellen, afgerond zodat het geen precisie suggereert. */
export function schatCellen(bladbytes: number) {
  const cellen = bladbytes / BYTES_PER_CEL;
  const stap = cellen >= 1e6 ? 1e5 : 1e3;
  return Math.round(cellen / stap) * stap;
}

/** De grenslogica zelf: zuiver, op twee getallen. */
export function beoordeelWerkmap(
  bestandsbytes: number,
  bladbytes: number,
): Werkmapgrootte {
  const cellen = schatCellen(bladbytes);
  if (bladbytes > WEIGER_BLADEN)
    return { besluit: "weiger", reden: "bladen", cellen };
  if (bestandsbytes > WEIGER_BESTAND)
    return { besluit: "weiger", reden: "bestand", cellen };
  if (bladbytes > VRAAG_BLADEN)
    return { besluit: "vraag", reden: "bladen", cellen };
  if (bestandsbytes > VRAAG_BESTAND)
    return { besluit: "vraag", reden: "bestand", cellen };
  return { besluit: "open", reden: null, cellen };
}

/**
 * Som van de uitgepakte grootte van de werkbladonderdelen, gelezen uit de
 * inhoudsopgave van het zip-pakket zonder iets uit te pakken. Geen zip: 0.
 */
export function werkbladBytes(bytes: Uint8Array) {
  let totaal = 0;
  try {
    unzipSync(bytes, {
      filter: (f) => {
        if (/^xl\/worksheets\/[^/]+\.xml$/i.test(f.name))
          totaal += f.originalSize;
        return false;
      },
    });
  } catch {
    return 0;
  }
  return totaal;
}

/** Hele megabytes voor in een melding. */
export const inMb = (bytes: number) => Math.max(1, Math.round(bytes / MB));
